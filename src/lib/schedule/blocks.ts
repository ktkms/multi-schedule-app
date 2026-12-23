import 'server-only';
import { getAuthSession } from '@/lib/auth';
import { createSupabaseAdmin } from '@/lib/supabase';
import { toComparableDate, toWallClockUtcIso } from '@/lib/schedule-utils';
import type { UserScheduleBlockRow, UserScheduleBounds } from './types';
import { normalizeManualBlockRange, resolveWeekRange, splitToHourlyRanges, SUPABASE_PAGE_SIZE } from './helpers';

/**
 * ログインユーザーの予定期間境界を取得する
 * @returns {Promise<UserScheduleBounds>} 最古の開始日時と最新の終了日時
 */
export async function fetchUserScheduleBounds(): Promise<UserScheduleBounds> {
  const session = await getAuthSession();
  const userId = session?.user?.id;
  if (!userId) return { minStartTime: null, maxEndTime: null };

  const supabase = createSupabaseAdmin();
  const [firstResult, lastResult] = await Promise.all([
    supabase
      .from('user_schedule_blocks')
      .select('start_time')
      .eq('user_id', userId)
      .order('start_time', { ascending: true })
      .limit(1)
      .maybeSingle(),
    supabase
      .from('user_schedule_blocks')
      .select('end_time')
      .eq('user_id', userId)
      .order('end_time', { ascending: false })
      .limit(1)
      .maybeSingle(),
  ]);

  if (firstResult.error || lastResult.error) {
    console.error('予定期間取得エラー:', firstResult.error ?? lastResult.error);
    return { minStartTime: null, maxEndTime: null };
  }

  return {
    minStartTime: firstResult.data?.start_time ?? null,
    maxEndTime: lastResult.data?.end_time ?? null,
  };
}

/**
 * ログインユーザーの指定週に重なる予定を取得する
 * @param {string} weekStartDate 月曜日のYYYY-MM-DD
 * @returns {Promise<UserScheduleBlockRow[]>} 指定週の予定
 */
export async function fetchUserScheduleBlocks(
  userId: string | null,
  weekStartDate: string,
  strict = false,
): Promise<UserScheduleBlockRow[]> {
  if (!userId) {
    return [];
  }
  const weekRange = resolveWeekRange(weekStartDate);
  if (!weekRange) {
    console.error('予定ブロック取得エラー: 週開始日の形式が不正です');
    return [];
  }

  const supabase = createSupabaseAdmin();
  const rows: UserScheduleBlockRow[] = [];

  for (let page = 0; ; page += 1) {
    const from = page * SUPABASE_PAGE_SIZE;
    const to = from + SUPABASE_PAGE_SIZE - 1;
    const { data, error } = await supabase
      .from('user_schedule_blocks')
      .select('id,start_time,end_time,availability,source,event_id,updated_at')
      .eq('user_id', userId)
      .lt('start_time', weekRange.rangeEnd)
      .gt('end_time', weekRange.rangeStart)
      .order('start_time', { ascending: true })
      .order('end_time', { ascending: true })
      .order('id', { ascending: true })
      .range(from, to);

    if (error) {
      if (strict) throw new Error('予定を取得できませんでした');
      console.error('予定ブロック取得エラー:', error);
      return [];
    }

    rows.push(...((data ?? []) as UserScheduleBlockRow[]));
    if (!data || data.length < SUPABASE_PAGE_SIZE) return rows;
  }
}

export async function upsertUserScheduleBlock({
  startTime,
  endTime,
  availability,
  replaceBlockId,
}: {
  startTime: string;
  endTime: string;
  availability: boolean;
  replaceBlockId?: string;
}): Promise<{ success: boolean; message?: string }> {
  const session = await getAuthSession();
  const userId = session?.user?.id;
  if (!userId) {
    return { success: false, message: 'ログインが必要です' };
  }

  const normalizedRange = normalizeManualBlockRange({ startTime, endTime });
  const startDate = toComparableDate(normalizedRange.startTime);
  const endDate = toComparableDate(normalizedRange.endTime);
  if (
    !normalizedRange.startTime ||
    !normalizedRange.endTime ||
    Number.isNaN(startDate.getTime()) ||
    Number.isNaN(endDate.getTime()) ||
    startDate >= endDate
  ) {
    return { success: false, message: '時間帯の指定が正しくありません' };
  }

  const supabase = createSupabaseAdmin();
  if (replaceBlockId) {
    const { error: deleteError } = await supabase
      .from('user_schedule_blocks')
      .delete()
      .eq('id', replaceBlockId)
      .eq('user_id', userId);
    if (deleteError) {
      console.error('予定ブロック置換削除エラー:', deleteError);
      return { success: false, message: '予定ブロックの更新に失敗しました' };
    }
  }

  const ranges = splitToHourlyRanges(normalizedRange.startTime, normalizedRange.endTime);
  if (ranges.length === 0) {
    return { success: false, message: '時間帯の指定が正しくありません' };
  }

  const payload = ranges.map((range) => ({
    user_id: userId,
    start_time: toWallClockUtcIso(range.start),
    end_time: toWallClockUtcIso(range.end),
    availability,
    source: 'manual',
    event_id: null,
    updated_at: new Date().toISOString(),
  }));

  const { error } = await supabase
    .from('user_schedule_blocks')
    .upsert(payload, { onConflict: 'user_id,start_time,end_time' });

  if (error) {
    console.error('予定ブロック更新エラー:', error);
    return { success: false, message: '予定ブロックの更新に失敗しました' };
  }

  return { success: true };
}

/**
 * 日付ブロックの変更を一括保存する
 * クライアントからは1回のServer Action呼び出しで反映し、待ち時間を短縮する。
 */
export async function saveUserScheduleBlockChanges(
  userId: string | null,
  {
    upserts,
    deleteIds,
  }: {
    upserts: Array<{
      startTime: string;
      endTime: string;
      availability: boolean;
      replaceBlockId?: string;
    }>;
    deleteIds: string[];
  },
): Promise<{ success: boolean; message?: string; updatedCount: number }> {
  if (!userId) {
    return { success: false, message: 'ログインが必要です', updatedCount: 0 };
  }

  const supabase = createSupabaseAdmin();
  const deleteTargetIds = new Set(deleteIds);
  const payload: Array<{
    user_id: string;
    start_time: string;
    end_time: string;
    availability: boolean;
    source: string;
    event_id: string | null;
    updated_at: string;
  }> = [];

  for (const row of upserts) {
    if (row.replaceBlockId) {
      deleteTargetIds.add(row.replaceBlockId);
    }

    const normalizedRange = normalizeManualBlockRange({
      startTime: row.startTime,
      endTime: row.endTime,
    });
    const startDate = toComparableDate(normalizedRange.startTime);
    const endDate = toComparableDate(normalizedRange.endTime);
    if (
      !normalizedRange.startTime ||
      !normalizedRange.endTime ||
      Number.isNaN(startDate.getTime()) ||
      Number.isNaN(endDate.getTime()) ||
      startDate >= endDate
    ) {
      return {
        success: false,
        message: '時間帯の指定が正しくありません',
        updatedCount: 0,
      };
    }

    const ranges = splitToHourlyRanges(normalizedRange.startTime, normalizedRange.endTime);
    if (ranges.length === 0) {
      return {
        success: false,
        message: '時間帯の指定が正しくありません',
        updatedCount: 0,
      };
    }

    payload.push(
      ...ranges.map((range) => ({
        user_id: userId,
        start_time: toWallClockUtcIso(range.start),
        end_time: toWallClockUtcIso(range.end),
        availability: row.availability,
        source: 'manual',
        event_id: null,
        updated_at: new Date().toISOString(),
      })),
    );
  }

  const deleteIdList = Array.from(deleteTargetIds);
  if (deleteIdList.length > 0) {
    const { error: deleteError } = await supabase
      .from('user_schedule_blocks')
      .delete()
      .eq('user_id', userId)
      .in('id', deleteIdList);
    if (deleteError) {
      console.error('予定ブロック一括削除エラー:', deleteError);
      return {
        success: false,
        message: '予定ブロックの更新に失敗しました',
        updatedCount: 0,
      };
    }
  }

  if (payload.length > 0) {
    const { error: upsertError } = await supabase
      .from('user_schedule_blocks')
      .upsert(payload, { onConflict: 'user_id,start_time,end_time' });
    if (upsertError) {
      console.error('予定ブロック一括更新エラー:', upsertError);
      return {
        success: false,
        message: '予定ブロックの更新に失敗しました',
        updatedCount: 0,
      };
    }
  }

  return { success: true, updatedCount: payload.length };
}

export async function removeUserScheduleBlock(blockId: string): Promise<{ success: boolean }> {
  const session = await getAuthSession();
  const userId = session?.user?.id;
  if (!userId) {
    return { success: false };
  }

  const supabase = createSupabaseAdmin();
  const { error } = await supabase
    .from('user_schedule_blocks')
    .delete()
    .eq('id', blockId)
    .eq('user_id', userId);

  if (error) {
    console.error('予定ブロック削除エラー:', error);
    return { success: false };
  }

  return { success: true };
}
