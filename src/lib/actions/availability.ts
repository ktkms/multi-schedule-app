import 'server-only';
import { randomUUID } from 'crypto';
import { revalidatePath } from 'next/cache';
import { createSupabaseAdmin } from '../supabase';
import { fetchAllPaginatedWithOrder } from '../supabase-pagination';
import { getAuthSession } from '@/lib/auth';
import { syncUserAvailabilities, upsertUserEventLink } from '@/lib/schedule-actions';
import type { SubmitAvailabilityActionResult, SubmitAvailabilityWarningCode } from './types';
import { getEventInfoFromUrl } from './event-read';

/**
 * 参加者の回答を保存するアクション
 */
export async function submitAvailability(
  formData: FormData,
): Promise<SubmitAvailabilityActionResult> {
  try {
    const eventId = formData.get('eventId') as string;
    const publicToken = formData.get('publicToken') as string;
    const participantName = formData.get('participant_name') as string;
    const comment = (formData.get('comment') as string) || null;
    const syncScope = (formData.get('sync_scope') as string) === 'all' ? 'all' : 'current';
    const shouldDeferSync = (formData.get('sync_defer') as string) === 'true';
    const overrideDateIdsRaw = formData.get('override_date_ids') as string | null;
    let overrideDateIds: string[] = [];
    if (overrideDateIdsRaw) {
      try {
        overrideDateIds = JSON.parse(overrideDateIdsRaw) as string[];
      } catch (error) {
        console.error('上書き対象の解析に失敗しました:', error);
        overrideDateIds = [];
      }
    }

    if (!eventId || !publicToken || !participantName) {
      return { success: false, message: '必須項目が未入力です' };
    }

    // 編集モードの場合、既存の参加者IDが提供される
    const participantId = formData.get('participantId') as string | null;

    const availabilityEntries = [] as Array<{
      event_date_id: string;
      availability: boolean;
    }>;

    for (const [key, value] of formData.entries()) {
      if (key.startsWith('availability_')) {
        const dateId = key.replace('availability_', '');
        availabilityEntries.push({
          event_date_id: dateId,
          availability: value === 'on',
        });
      }
    }

    if (availabilityEntries.length === 0) {
      return {
        success: false,
        message: '少なくとも1つの回答を入力してください',
      };
    }

    const session = await getAuthSession();
    const userId = session?.user?.id ?? null;
    const supabase = createSupabaseAdmin();
    const { data: bundleData, error: bundleError } = await supabase.rpc(
      'submit_availability_bundle',
      {
        p_event_id: eventId,
        p_public_token: publicToken,
        p_participant_id: participantId,
        p_participant_name: participantName,
        p_comment: comment,
        p_availabilities: availabilityEntries,
        p_user_id: userId,
        p_override_date_ids: overrideDateIds,
      },
    );

    if (bundleError) {
      console.error('回答送信RPCエラー:', bundleError);
      if (bundleError.message.includes('イベントが見つかりません')) {
        return { success: false, message: 'イベントが見つかりません' };
      }
      if (bundleError.message.includes('参加者情報の更新に失敗')) {
        return { success: false, message: '参加者情報の更新に失敗しました' };
      }
      return {
        success: false,
        message: '回答の保存に失敗しました。時間をおいて再度お試しください。',
      };
    }

    const bundleResult = Array.isArray(bundleData) ? bundleData[0] : bundleData;
    if (!bundleResult?.success) {
      return {
        success: false,
        message:
          typeof bundleResult?.message === 'string'
            ? bundleResult.message
            : '回答の保存に失敗しました。時間をおいて再度お試しください。',
      };
    }

    const persistedParticipantId =
      typeof bundleResult.participant_id === 'string' ? bundleResult.participant_id : null;
    const eventTitle =
      typeof bundleResult.event_title === 'string' ? bundleResult.event_title : null;

    if (userId && syncScope === 'all' && !shouldDeferSync) {
      await syncUserAvailabilities({
        userId,
        scope: 'all',
        currentEventId: eventId,
      });
    }

    try {
      revalidatePath(`/event/${publicToken}`);
    } catch (e) {
      if (process.env.NODE_ENV !== 'test') {
        console.error('revalidatePath error:', e);
      }
    }

    type NonCriticalTaskResult = {
      task: 'event_history';
      success: boolean;
      message?: string;
      detail?: unknown;
    };

    const nonCriticalTasks: Array<Promise<NonCriticalTaskResult>> = [];
    if (userId && eventTitle) {
      nonCriticalTasks.push(
        (async () => {
          try {
            const { error } = await supabase.rpc('upsert_event_access_history', {
              p_user_id: userId,
              p_event_public_token: publicToken,
              p_event_title: eventTitle,
              p_is_created_by_me: false,
              p_accessed_at: new Date().toISOString(),
            });
            if (error) {
              return {
                task: 'event_history',
                success: false,
                message: 'イベント履歴同期に失敗しました',
                detail: error,
              } satisfies NonCriticalTaskResult;
            }
            return { task: 'event_history', success: true } satisfies NonCriticalTaskResult;
          } catch (error) {
            return {
              task: 'event_history',
              success: false,
              message: 'イベント履歴同期で例外が発生しました',
              detail: error,
            } satisfies NonCriticalTaskResult;
          }
        })(),
      );
    }

    const warningCodes: SubmitAvailabilityWarningCode[] = [];
    if (nonCriticalTasks.length > 0) {
      const results = await Promise.all(nonCriticalTasks);
      const failedTasks = results.filter((result) => !result.success);
      failedTasks.forEach((result) => {
        console.error('回答送信後の非必須更新に失敗しました:', {
          task: result.task,
          message: result.message,
          detail: result.detail,
        });
      });
      if (failedTasks.length > 0) {
        warningCodes.push('POST_SYNC_PARTIAL_FAILURE');
      }
    }

    return {
      success: true,
      message: '回答を送信しました。ありがとうございます！',
      ...(persistedParticipantId ? { participantId: persistedParticipantId } : {}),
      ...(warningCodes.length > 0 ? { warningCodes } : {}),
    };
  } catch (err) {
    console.error('Error in submitAvailability:', err);
    return {
      success: false,
      message: err instanceof Error ? err.message : '予期せぬエラーが発生しました',
    };
  }
}


/**
 * イベント間で回答をコピー
 */
export async function copyAvailabilityBetweenEvents(
  sourceEventUrl: string,
  targetEventId: string,
  participantName: string,
  matchType: 'exact' | 'time' | 'day' | 'both' = 'both',
) {
  try {
    if (!sourceEventUrl || !targetEventId || !participantName) {
      return { success: false, message: '必須パラメータが不足しています' };
    }

    const sourceResult = await getEventInfoFromUrl(sourceEventUrl);
    if (!sourceResult.success || !sourceResult.event) {
      return sourceResult;
    }

    const supabase = createSupabaseAdmin();

    const { data: targetEvent, error: targetEventError } = await supabase
      .from('events')
      .select('id, public_token')
      .eq('id', targetEventId)
      .single();

    if (targetEventError || !targetEvent) {
      console.error('Target event retrieval error:', targetEventError);
      return { success: false, message: 'コピー先のイベントが見つかりません' };
    }

    const targetDatesQuery = supabase
      .from('event_dates')
      .select('id, start_time, end_time')
      .eq('event_id', targetEventId);
    const targetDates = await fetchAllPaginatedWithOrder<{
      id: string;
      start_time: string;
      end_time: string;
    }>(targetDatesQuery, 'start_time');

    if (targetDates.length === 0) {
      return { success: false, message: 'コピー先の日程情報が取得できません' };
    }

    const { data: sourceParticipant, error: participantError } = await supabase
      .from('participants')
      .select('id')
      .eq('event_id', sourceResult.event.id)
      .eq('name', participantName)
      .maybeSingle();

    if (participantError) {
      console.error('Source participant retrieval error:', participantError);
      return { success: false, message: '参加者情報の取得に失敗しました' };
    }

    if (!sourceParticipant) {
      return {
        success: false,
        message: `コピー元のイベントに「${participantName}」という名前の参加者が見つかりません`,
      };
    }

    const sourceAvailabilitiesQuery = supabase
      .from('availabilities')
      .select('event_date_id, availability, event_date:event_dates(start_time, end_time)')
      .eq('participant_id', sourceParticipant.id);
    const sourceAvailabilities = await fetchAllPaginatedWithOrder<{
      event_date_id: string;
      availability: boolean;
      event_date: { start_time: string; end_time: string } | null;
    }>(sourceAvailabilitiesQuery, 'created_at');

    if (sourceAvailabilities.length === 0) {
      return {
        success: false,
        message: 'コピー元の回答データが見つかりません',
      };
    }

    interface AvailabilityMatch {
      event_id: string;
      event_date_id: string;
      availability: boolean;
      _sourceTimeKey?: string;
      _targetTimeKey?: string;
      _sourceDay?: number;
      _targetDay?: number;
    }

    const availabilityMatches: AvailabilityMatch[] = [];

    targetDates.forEach((targetDate) => {
      const targetStart = new Date(targetDate.start_time);
      const targetEnd = new Date(targetDate.end_time);
      const targetTimeKey = `${targetStart.getHours().toString().padStart(2, '0')}:${targetStart
        .getMinutes()
        .toString()
        .padStart(2, '0')}-${targetEnd.getHours().toString().padStart(2, '0')}:${targetEnd
        .getMinutes()
        .toString()
        .padStart(2, '0')}`;
      const targetDay = targetStart.getDay();

      let matchFound = false;

      for (const sourceAvail of sourceAvailabilities) {
        if (!sourceAvail.event_date) continue;

        const eventDate = Array.isArray(sourceAvail.event_date)
          ? sourceAvail.event_date[0]
          : sourceAvail.event_date;

        if (!eventDate || !eventDate.start_time || !eventDate.end_time) continue;

        const sourceStart = new Date(eventDate.start_time);
        const sourceEnd = new Date(eventDate.end_time);
        const sourceTimeKey = `${sourceStart.getHours().toString().padStart(2, '0')}:${sourceStart
          .getMinutes()
          .toString()
          .padStart(2, '0')}-${sourceEnd.getHours().toString().padStart(2, '0')}:${sourceEnd
          .getMinutes()
          .toString()
          .padStart(2, '0')}`;
        const sourceDay = sourceStart.getDay();

        let isMatch = false;

        switch (matchType) {
          case 'exact':
            isMatch =
              sourceStart.toISOString() === targetStart.toISOString() &&
              sourceEnd.toISOString() === targetEnd.toISOString();
            break;
          case 'time':
            isMatch = sourceTimeKey === targetTimeKey;
            break;
          case 'day':
            isMatch = sourceDay === targetDay;
            break;
          case 'both':
          default:
            isMatch = sourceTimeKey === targetTimeKey && sourceDay === targetDay;
            break;
        }

        if (isMatch) {
          availabilityMatches.push({
            event_id: targetEventId,
            event_date_id: targetDate.id,
            availability: sourceAvail.availability,
            _sourceTimeKey: sourceTimeKey,
            _targetTimeKey: targetTimeKey,
            _sourceDay: sourceDay,
            _targetDay: targetDay,
          });
          matchFound = true;
          break;
        }
      }

      if (!matchFound) {
        availabilityMatches.push({
          event_id: targetEventId,
          event_date_id: targetDate.id,
          availability: false,
        });
      }
    });

    let targetParticipantId: string;

    const { data: existingParticipant } = await supabase
      .from('participants')
      .select('id')
      .eq('event_id', targetEventId)
      .eq('name', participantName)
      .maybeSingle();

    if (existingParticipant) {
      targetParticipantId = existingParticipant.id;

      await supabase.from('availabilities').delete().eq('participant_id', targetParticipantId);
    } else {
      const responseToken = randomUUID();
      const { data: newParticipant, error: newPartError } = await supabase
        .from('participants')
        .insert({
          event_id: targetEventId,
          name: participantName,
          response_token: responseToken,
        })
        .select('id')
        .single();

      if (newPartError || !newParticipant) {
        console.error('Participant creation error:', newPartError);
        return { success: false, message: '参加者の作成に失敗しました' };
      }

      targetParticipantId = newParticipant.id;
    }

    const finalAvailabilities = availabilityMatches.map((item) => ({
      ...item,
      participant_id: targetParticipantId,
    }));

    const { error: insertError } = await supabase
      .from('availabilities')
      .insert(
        finalAvailabilities.map(
          ({ _sourceTimeKey, _targetTimeKey, _sourceDay, _targetDay, ...rest }) => rest,
        ),
      );

    if (insertError) {
      console.error('Availability insertion error:', insertError);
      return { success: false, message: '回答のコピーに失敗しました' };
    }

    const session = await getAuthSession();
    if (session?.user?.id) {
      await upsertUserEventLink({
        userId: session.user.id,
        eventId: targetEventId,
        participantId: targetParticipantId,
      });
    }

    try {
      revalidatePath(`/event/${targetEvent.public_token}`);
    } catch (e) {
      if (process.env.NODE_ENV !== 'test') {
        console.error('revalidatePath error:', e);
      }
    }

    return {
      success: true,
      message: `${participantName}さんの回答をコピーしました`,
      matches: availabilityMatches.filter((m) => m.availability).length,
      total: availabilityMatches.length,
      participantId: targetParticipantId,
    };
  } catch (err) {
    console.error('Error in copyAvailabilityBetweenEvents:', err);
    return {
      success: false,
      message: err instanceof Error ? err.message : '予期せぬエラーが発生しました',
    };
  }
}

