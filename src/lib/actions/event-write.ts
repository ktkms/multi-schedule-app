import 'server-only';
import { randomUUID } from 'crypto';
import { revalidatePath } from 'next/cache';
import { createSupabaseAdmin } from '../supabase';
import { generatePublicToken } from '../token';
import { getAuthSession } from '@/lib/auth';
import { syncUserAvailabilities, upsertUserEventLink } from '@/lib/schedule-actions';
import type { CreateEventActionResult } from './types';
import { normalizeWallClockDateTimeRange, parseDateTimeParts } from './datetime-range';

/**
 * 新しいイベントを作成して候補日程を登録する
 * create_event_with_dates RPC を利用してトランザクション処理を行う
 */
export async function createEvent(formData: FormData): Promise<CreateEventActionResult> {
  const title = formData.get('title') as string;
  const description = formData.get('description') as string | null;

  // 日付と時間を別々に取得
  const startDates = formData.getAll('startDates') as string[];
  const startTimes = formData.getAll('startTimes') as string[];
  const endDates = formData.getAll('endDates') as string[];
  const endTimes = formData.getAll('endTimes') as string[];

  const useFullDateTime =
    startDates.length === 0 &&
    endDates.length === 0 &&
    startTimes.length === endTimes.length &&
    startTimes.every((t) => t.includes('T')) &&
    endTimes.every((t) => t.includes('T'));

  // Validation
  if (!title) {
    return { success: false, message: 'タイトルを入力してください' };
  }

  if (useFullDateTime) {
    if (!startTimes.length) {
      return { success: false, message: '候補日程の情報が正しくありません' };
    }
  } else {
    if (
      !startDates.length ||
      !startTimes.length ||
      !endDates.length ||
      !endTimes.length ||
      startDates.length !== startTimes.length ||
      startTimes.length !== endTimes.length
    ) {
      return { success: false, message: '候補日程の情報が正しくありません' };
    }
  }

  try {
    // Supabase 管理クライアント
    const supabaseAdmin = createSupabaseAdmin();

    // トークン生成
    const publicToken = generatePublicToken();
    const adminToken = randomUUID();

    // RPC に渡す日程データ配列
    const timeslots = [] as Array<{ start_time: string; end_time: string }>;

    if (useFullDateTime) {
      for (let i = 0; i < startTimes.length; i++) {
        timeslots.push({
          start_time: startTimes[i],
          end_time: endTimes[i],
        });
      }
    } else {
      for (let i = 0; i < startDates.length; i++) {
        const normalizedRange = normalizeWallClockDateTimeRange({
          startDatePart: startDates[i],
          startTimePart: startTimes[i],
          endDatePart: endDates[i],
          endTimePart: endTimes[i],
        });
        if (!normalizedRange) {
          return { success: false, message: '候補日程の情報が正しくありません' };
        }

        timeslots.push({
          start_time: normalizedRange.startTime,
          end_time: normalizedRange.endTime,
        });
      }
    }

    if (timeslots.length === 0) {
      return { success: false, message: '候補日程が生成できません' };
    }

    // RPCを用いてイベントと候補日程を登録
    const { data: created, error: createError } = await supabaseAdmin.rpc(
      'create_event_with_dates',
      {
        p_title: title,
        // descriptionがnullの場合は空文字を渡す
        p_description: description ?? '',
        p_public_token: publicToken,
        p_admin_token: adminToken,
        p_event_dates: timeslots,
      },
    );

    if (createError || !created?.length) {
      console.error('イベント作成エラー:', createError);
      return {
        success: false,
        message: 'DBエラー: イベント作成に失敗しました。もう一度お試しください。',
      };
    }

    const event = created[0];
    const createdEventId = event?.event_id;

    // ログイン済みの場合はサーバー側で履歴を同期する
    const session = await getAuthSession();
    if (session?.user?.id) {
      const { error: historyError } = await supabaseAdmin.rpc('upsert_event_access_history', {
        p_user_id: session.user.id,
        p_event_public_token: publicToken,
        p_event_title: title,
        p_is_created_by_me: true,
        p_accessed_at: new Date().toISOString(),
      });

      if (historyError) {
        console.error('イベント履歴の更新に失敗しました:', historyError);
      }

      if (createdEventId) {
        await upsertUserEventLink({
          userId: session.user.id,
          eventId: createdEventId,
          participantId: null,
        });
      }
    }

    // イベント作成が成功した場合、イベントページにリダイレクト
    // 管理ページURLは利用しなくなったため公開用URLのみを返す
    return {
      success: true,
      publicToken: event.public_token,
      adminToken: event.admin_token,
      redirectUrl: `/event/${event.public_token}`,
    };
  } catch (error) {
    console.error('イベント作成処理エラー:', error);
    return {
      success: false,
      message: error instanceof Error ? error.message : '予期せぬエラーが発生しました',
    };
  }
}


/**
 * イベント日程確定アクション
 */
export async function finalizeEvent(eventId: string, dateIds: string[]) {
  try {
    if (!eventId || !dateIds) {
      return { success: false, message: '必須パラメータが不足しています' };
    }

    const supabase = createSupabaseAdmin();

    const { data: event, error: eventError } = await supabase
      .from('events')
      .select('id, public_token')
      .eq('id', eventId)
      .single();

    if (eventError || !event) {
      console.error('Event retrieval error:', eventError);
      return { success: false, message: 'イベントが見つかりません' };
    }

    if (dateIds.length > 0) {
      const { data: dateCheck, error: dateCheckError } = await supabase
        .from('event_dates')
        .select('id')
        .eq('event_id', eventId)
        .in('id', dateIds);

      if (dateCheckError || !dateCheck || dateCheck.length !== dateIds.length) {
        console.error('Invalid date selection:', dateCheckError);
        return { success: false, message: '選択された日程が見つかりません' };
      }
    }

    const { error: finalizeError } = await supabase.rpc('finalize_event_safe', {
      p_event_id: eventId,
      p_date_ids: dateIds,
    });

    if (finalizeError) {
      console.error('Event finalization error:', finalizeError);
      return { success: false, message: 'イベント確定処理に失敗しました' };
    }

    try {
      revalidatePath(`/event/${event.public_token}`);
    } catch (e) {
      if (process.env.NODE_ENV !== 'test') {
        console.error('revalidatePath error:', e);
      }
    }

    try {
      const { data: linkedUsers } = await supabase
        .from('user_event_links')
        .select('user_id')
        .eq('event_id', eventId);

      const uniqueUserIds = Array.from(
        new Set((linkedUsers ?? []).map((row) => row.user_id).filter(Boolean)),
      );

      for (const userId of uniqueUserIds) {
        await syncUserAvailabilities({
          userId,
          scope: 'all',
          currentEventId: eventId,
        });
      }
    } catch (syncError) {
      console.error('確定イベントの同期エラー:', syncError);
    }

    const message = dateIds.length === 0 ? 'イベント確定を解除しました' : undefined;
    return { success: true, message };
  } catch (err) {
    console.error('Error in finalizeEvent:', err);
    return {
      success: false,
      message: err instanceof Error ? err.message : '予期せぬエラーが発生しました',
    };
  }
}


/**
 * イベント日程追加アクション
 */
export async function addEventDates(formData: FormData) {
  try {
    const eventId = formData.get('eventId') as string;
    const starts = formData.getAll('start') as string[];
    const ends = formData.getAll('end') as string[];

    if (!eventId || !starts.length || !ends.length || starts.length !== ends.length) {
      return {
        success: false,
        message: '日程追加に必要な情報が不足しています',
      };
    }

    const supabase = createSupabaseAdmin();

    const dateEntries = starts
      .map((start, i) => {
        const startParts = parseDateTimeParts(start);
        const endParts = parseDateTimeParts(ends[i]);
        if (!startParts || !endParts) return null;

        const normalizedRange = normalizeWallClockDateTimeRange({
          startDatePart: startParts.datePart,
          startTimePart: startParts.timePart,
          endDatePart: endParts.datePart,
          endTimePart: endParts.timePart,
        });
        if (!normalizedRange) return null;

        return {
          start_time: normalizedRange.startTime,
          end_time: normalizedRange.endTime,
        };
      })
      .filter(
        (
          row,
        ): row is {
          start_time: string;
          end_time: string;
        } => row !== null,
      );

    if (dateEntries.length !== starts.length) {
      return {
        success: false,
        message: '日程の形式が正しくありません',
      };
    }

    const { error: addError } = await supabase.rpc('add_event_dates_safe', {
      p_event_id: eventId,
      p_event_dates: dateEntries,
    });

    if (addError) {
      console.error('Event dates addition error:', addError);
      if (addError.message && addError.message.includes('既存の日程と重複しています')) {
        return { success: false, message: '既存の日程と重複しています' };
      }
      return { success: false, message: '日程の追加に失敗しました' };
    }

    return { success: true };
  } catch (err) {
    console.error('addEventDates error:', err);
    return {
      success: false,
      message: err instanceof Error ? err.message : '予期せぬエラーが発生しました',
    };
  }
}

