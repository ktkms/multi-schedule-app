import 'server-only';
import { getAuthSession } from '@/lib/auth';
import { createSupabaseAdmin } from '@/lib/supabase';
import {
  computeAutoFillAvailability,
  isRangeOverlapping,
  toComparableDate,
  type ScheduleBlock,
} from '@/lib/schedule-utils';
import type { EventDateRange, ScheduleContext } from './types';
import {
  buildAnswerScheduleBlocks,
  computeAccountBlockAutoFill,
} from './helpers';
import {
  fetchEventDateRanges,
  fetchSyncPreviewAvailabilityRows,
} from './queries';
import { buildUserAvailabilitySyncPreview } from './sync';

/**
 * 回答画面に表示するユーザー予定のコンテキストを取得する。
 * @param {string} eventId 対象イベントID
 * @param {EventDateRange[]} eventDates 対象イベントの日程一覧
 * @param {string | null | undefined} resolvedUserId 呼び出し元で解決済みのユーザーID
 * @returns {Promise<ScheduleContext>} 回答画面用の予定コンテキスト
 */
export async function getUserScheduleContext(
  eventId: string,
  eventDates: EventDateRange[],
  resolvedUserId?: string | null,
): Promise<ScheduleContext> {
  const toDateKey = (value: string): string => {
    const date = toComparableDate(value);
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  };
  const toTimeSlotKey = (start: string, end: string): string => {
    const startDate = toComparableDate(start);
    const endDate = toComparableDate(end);
    const toHm = (date: Date) =>
      `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
    return `${toHm(startDate)}-${toHm(endDate)}`;
  };

  const userId = resolvedUserId === undefined ? (await getAuthSession())?.user?.id : resolvedUserId;
  if (!userId) {
    return {
      isAuthenticated: false,
      hasSyncTargetEvents: false,
      lockedDateIds: [],
      autoFillAvailabilities: {},
      dailyAutoFillDateIds: [],
      overrideDateIds: [],
      coveredDateIds: [],
      uncoveredDateKeys: [],
      uncoveredDayCount: 0,
      requireWeeklyStep: false,
      hasAccountSeedData: false,
    };
  }

  if (eventDates.length === 0) {
    return {
      isAuthenticated: true,
      hasSyncTargetEvents: false,
      lockedDateIds: [],
      autoFillAvailabilities: {},
      dailyAutoFillDateIds: [],
      overrideDateIds: [],
      coveredDateIds: [],
      uncoveredDateKeys: [],
      uncoveredDayCount: 0,
      requireWeeklyStep: false,
      hasAccountSeedData: false,
    };
  }

  const supabase = createSupabaseAdmin();

  const startTimes = eventDates.map((d) => d.start_time);
  const endTimes = eventDates.map((d) => d.end_time);
  const minStart = startTimes.reduce((min, value) => (value < min ? value : min), startTimes[0]);
  const maxEnd = endTimes.reduce((max, value) => (value > max ? value : max), endTimes[0]);

  const blocksPromise = supabase
    .from('user_schedule_blocks')
    .select('start_time,end_time,availability,source')
    .eq('user_id', userId)
    .lt('start_time', maxEnd)
    .gt('end_time', minStart);

  const relatedEventsPromise = (async () => {
    const { data: linkEvents } = await supabase
      .from('user_event_links')
      .select('event_id,participant_id')
      .eq('user_id', userId);
    const linkedEventIds = (linkEvents ?? []).map((row) => row.event_id).filter(Boolean);
    const { data: finalizedDates } =
      linkedEventIds.length > 0
        ? await supabase
            .from('finalized_dates')
            .select('event_id,event_date_id,event_dates(start_time,end_time)')
            .in('event_id', linkedEventIds)
        : { data: [] };

    return { linkEvents, finalizedDates };
  })();

  const overridesPromise = supabase
    .from('user_event_availability_overrides')
    .select('event_date_id')
    .eq('user_id', userId)
    .eq('event_id', eventId);

  const [
    { data: blocks, error: blocksError },
    { linkEvents, finalizedDates },
    { data: overrides },
  ] = await Promise.all([blocksPromise, relatedEventsPromise, overridesPromise]);

  if (blocksError) {
    console.error('予定ブロック取得エラー:', blocksError);
  }

  const hasSyncTargetEvents = (linkEvents ?? []).some(
    (row) => row.event_id !== eventId && Boolean(row.participant_id),
  );

  const busyIntervals = (finalizedDates ?? [])
    .map((row) => {
      const eventDate = Array.isArray(row.event_dates) ? row.event_dates[0] : row.event_dates;
      if (!eventDate?.start_time || !eventDate?.end_time) return null;
      return {
        event_id: row.event_id,
        start_time: eventDate.start_time,
        end_time: eventDate.end_time,
      };
    })
    .filter((row): row is { event_id: string; start_time: string; end_time: string } =>
      Boolean(row),
    );

  const overrideDateIds = (overrides ?? []).map((row) => row.event_date_id);

  const lockedDateIds = eventDates
    .filter((date) =>
      busyIntervals.some((busy) => {
        if (busy.event_id === eventId) return false;
        return isRangeOverlapping(
          { start: new Date(date.start_time), end: new Date(date.end_time) },
          { start: new Date(busy.start_time), end: new Date(busy.end_time) },
        );
      }),
    )
    .map((date) => date.id);

  const lockedSet = new Set(lockedDateIds);
  const autoFillAvailabilities: Record<string, boolean> = {};
  const dailyCoveredSet = new Set<string>(lockedDateIds);
  const dailyAutoFillSet = new Set<string>();

  eventDates.forEach((date) => {
    const blockOnlyResult = computeAutoFillAvailability({
      start: date.start_time,
      end: date.end_time,
      blocks: (blocks ?? []) as ScheduleBlock[],
    });
    if (blockOnlyResult !== null) {
      dailyCoveredSet.add(date.id);
    }

    if (lockedSet.has(date.id)) return;
    const result = computeAccountBlockAutoFill({
      start: date.start_time,
      end: date.end_time,
      blocks: (blocks ?? []) as ScheduleBlock[],
    });
    if (result !== null) {
      autoFillAvailabilities[date.id] = result;
      if (blockOnlyResult !== null) {
        dailyAutoFillSet.add(date.id);
      }
    }
  });

  const coveredSet = new Set<string>([...lockedDateIds, ...Object.keys(autoFillAvailabilities)]);
  const coveredDateIds = eventDates
    .filter((date) => coveredSet.has(date.id))
    .map((date) => date.id);

  // Step2必須/省略判定は、週テンプレではなく「各日予定（blocks）で判定可能な枠」ベースで算出する。

  const uncoveredDateKeys = Array.from(
    new Set(
      eventDates
        .filter((date) => !dailyCoveredSet.has(date.id))
        .map((date) => toDateKey(date.start_time)),
    ),
  ).sort();
  const uncoveredDayCount = uncoveredDateKeys.length;
  const uncoveredCellCount = eventDates.filter((date) => !dailyCoveredSet.has(date.id)).length;
  const uniqueTimeSlotCount = new Set(
    eventDates.map((date) => toTimeSlotKey(date.start_time, date.end_time)),
  ).size;
  const weeklyCellCount = 7 * uniqueTimeSlotCount;
  const requireWeeklyStep = uncoveredCellCount > weeklyCellCount;
  const hasAccountSeedData = Boolean(blocks && blocks.length > 0) || lockedDateIds.length > 0;

  return {
    isAuthenticated: true,
    hasSyncTargetEvents,
    lockedDateIds,
    autoFillAvailabilities,
    dailyAutoFillDateIds: Array.from(dailyAutoFillSet),
    overrideDateIds,
    coveredDateIds,
    uncoveredDateKeys,
    uncoveredDayCount,
    requireWeeklyStep,
    hasAccountSeedData,
  };
}

export async function upsertUserEventLink({
  userId,
  eventId,
  participantId,
}: {
  userId: string;
  eventId: string;
  participantId?: string | null;
}): Promise<{ success: boolean; code?: string; message?: string }> {
  const supabase = createSupabaseAdmin();
  const { error } = await supabase.from('user_event_links').upsert(
    {
      user_id: userId,
      event_id: eventId,
      participant_id: participantId ?? null,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'user_id,event_id' },
  );

  if (error) {
    console.error('ユーザーイベント紐付けの更新に失敗しました:', error);
    return { success: false, code: error.code, message: error.message };
  }
  return { success: true };
}


export async function upsertUserScheduleBlocks({
  userId,
  eventId,
  eventDates,
  selectedDateIds,
}: {
  userId: string;
  eventId: string;
  eventDates: EventDateRange[];
  selectedDateIds: string[];
}): Promise<{ success: boolean; message?: string }> {
  if (eventDates.length === 0) return { success: true };
  const blocks = buildAnswerScheduleBlocks(eventDates, selectedDateIds);
  if (!blocks)
    return {
      success: false,
      message: '重なる候補日時の回答が矛盾しています。保存する候補を選び直してください',
    };
  const payload = blocks.map((block) => ({
    user_id: userId,
    ...block,
    source: 'event',
    event_id: eventId,
    updated_at: new Date().toISOString(),
  }));

  const supabase = createSupabaseAdmin();
  const { error } = await supabase
    .from('user_schedule_blocks')
    .upsert(payload, { onConflict: 'user_id,start_time,end_time' });

  if (error) {
    console.error('予定ブロックの更新に失敗しました:', error);
    return { success: false, message: '予定ブロックの更新に失敗しました' };
  }

  return { success: true };
}

export async function saveAvailabilityOverrides({
  userId,
  eventId,
  overrideDateIds,
  selectedDateIds,
}: {
  userId: string;
  eventId: string;
  overrideDateIds: string[];
  selectedDateIds: string[];
}): Promise<void> {
  const supabase = createSupabaseAdmin();

  if (overrideDateIds.length === 0) {
    const { error: clearError } = await supabase
      .from('user_event_availability_overrides')
      .delete()
      .eq('user_id', userId)
      .eq('event_id', eventId);
    if (clearError) {
      console.error('上書き情報の削除に失敗しました:', clearError);
    }
    return;
  }

  const selectedSet = new Set(selectedDateIds);
  const payload = overrideDateIds.map((dateId) => ({
    user_id: userId,
    event_id: eventId,
    event_date_id: dateId,
    availability: selectedSet.has(dateId),
    reason: 'conflict_override',
    updated_at: new Date().toISOString(),
  }));

  const { error: upsertError } = await supabase
    .from('user_event_availability_overrides')
    .upsert(payload, { onConflict: 'user_id,event_id,event_date_id' });

  if (upsertError) {
    console.error('上書き情報の保存に失敗しました:', upsertError);
    return;
  }

  const { data: existingRows, error: existingError } = await supabase
    .from('user_event_availability_overrides')
    .select('event_date_id')
    .eq('user_id', userId)
    .eq('event_id', eventId);

  if (existingError) {
    console.error('上書き情報の取得に失敗しました:', existingError);
    return;
  }

  const overrideIdSet = new Set(overrideDateIds);
  const staleDateIds = (existingRows ?? [])
    .map((row) => row.event_date_id)
    .filter((dateId) => !overrideIdSet.has(dateId));

  if (staleDateIds.length === 0) return;

  const { error: deleteError } = await supabase
    .from('user_event_availability_overrides')
    .delete()
    .eq('user_id', userId)
    .eq('event_id', eventId)
    .in('event_date_id', staleDateIds);

  if (deleteError) {
    console.error('不要な上書き情報の削除に失敗しました:', deleteError);
  }
}


/**
 * 回答済み内容を自分の予定として保存し、他イベントの反映候補数を返す
 *
 * @param {string} eventId - 回答元イベントID
 * @param {string} participantId - 保存対象の参加者ID
 * @returns {Promise<{ success: boolean; message: string; previewCount: number }>} 保存結果と反映候補数
 */
export async function saveParticipantAnswerAsUserSchedule({
  eventId,
  participantId,
}: {
  eventId: string;
  participantId: string;
}): Promise<{ success: boolean; message: string; previewCount: number }> {
  const session = await getAuthSession();
  const userId = session?.user?.id;
  if (!userId) {
    return { success: false, message: 'ログインが必要です', previewCount: 0 };
  }
  if (!eventId || !participantId) {
    return { success: false, message: '回答情報が不足しています', previewCount: 0 };
  }

  const supabase = createSupabaseAdmin();
  const { data: existingLink, error: existingLinkError } = await supabase
    .from('user_event_links')
    .select('participant_id')
    .eq('user_id', userId)
    .eq('event_id', eventId)
    .maybeSingle();

  if (existingLinkError) {
    console.error('予定保存前の紐づけ確認エラー:', existingLinkError);
    return { success: false, message: '回答情報の確認に失敗しました', previewCount: 0 };
  }
  if (existingLink?.participant_id && existingLink.participant_id !== participantId) {
    return {
      success: false,
      message: 'この回答は現在のアカウントに紐づいていないため保存できません',
      previewCount: 0,
    };
  }

  const { data: participant, error: participantError } = await supabase
    .from('participants')
    .select('id,event_id')
    .eq('id', participantId)
    .eq('event_id', eventId)
    .maybeSingle();

  if (participantError || !participant) {
    console.error('予定保存対象の参加者取得エラー:', participantError);
    return { success: false, message: '回答情報の取得に失敗しました', previewCount: 0 };
  }

  const eventDates = await fetchEventDateRanges(supabase, [eventId]);

  if (eventDates.length === 0) {
    return { success: false, message: 'イベント日程の取得に失敗しました', previewCount: 0 };
  }

  const availabilities = await fetchSyncPreviewAvailabilityRows(supabase, [participantId]);

  const selectedDateIds = (availabilities ?? [])
    .filter((row) => row.availability)
    .map((row) => row.event_date_id);

  const linkResult = await upsertUserEventLink({ userId, eventId, participantId });
  if (!linkResult.success) {
    return { success: false, message: 'イベント紐づけの保存に失敗しました', previewCount: 0 };
  }

  const scheduleResult = await upsertUserScheduleBlocks({
    userId,
    eventId,
    eventDates,
    selectedDateIds,
  });
  if (!scheduleResult.success) {
    return {
      success: false,
      message: scheduleResult.message ?? '自分の予定への保存に失敗しました',
      previewCount: 0,
    };
  }

  const preview = await buildUserAvailabilitySyncPreview(userId, {
    excludeEventId: eventId,
  });

  return {
    success: true,
    message: '自分の予定として保存しました',
    previewCount: preview.length,
  };
}

