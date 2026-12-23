import 'server-only';
import { createSupabaseAdmin } from '@/lib/supabase';
import type { ScheduleBlock } from '@/lib/schedule-utils';
import type { EventDateRange } from './types';
import { SUPABASE_PAGE_SIZE } from './helpers';

export const fetchEventDateRanges = async (
  supabase: ReturnType<typeof createSupabaseAdmin>,
  eventIds: string[],
  strict = false,
): Promise<EventDateRange[]> => {
  const rows: EventDateRange[] = [];
  if (eventIds.length === 0) return rows;

  for (let from = 0; ; from += SUPABASE_PAGE_SIZE) {
    const to = from + SUPABASE_PAGE_SIZE - 1;
    const { data, error } = await supabase
      .from('event_dates')
      .select('id,event_id,start_time,end_time')
      .in('event_id', eventIds)
      .order('start_time', { ascending: true })
      .range(from, to);

    if (error) {
      if (strict) throw new Error('同期に必要なデータを取得できませんでした');
      console.error('イベント日程取得エラー:', error);
      return rows;
    }

    rows.push(
      ...((data ?? []).map((row) => ({
        id: row.id,
        event_id: row.event_id,
        start_time: row.start_time,
        end_time: row.end_time,
      })) as EventDateRange[]),
    );

    if (!data || data.length < SUPABASE_PAGE_SIZE) return rows;
  }
};

export const fetchSyncPreviewOverrideRows = async (
  supabase: ReturnType<typeof createSupabaseAdmin>,
  userId: string,
  eventIds: string[],
  strict = false,
): Promise<Array<{ event_id: string; event_date_id: string }>> => {
  const rows: Array<{ event_id: string; event_date_id: string }> = [];
  if (eventIds.length === 0) return rows;

  for (let from = 0; ; from += SUPABASE_PAGE_SIZE) {
    const to = from + SUPABASE_PAGE_SIZE - 1;
    const { data, error } = await supabase
      .from('user_event_availability_overrides')
      .select('event_id,event_date_id')
      .eq('user_id', userId)
      .in('event_id', eventIds)
      .order('event_id', { ascending: true })
      .order('event_date_id', { ascending: true })
      .range(from, to);

    if (error) {
      if (strict) throw new Error('同期に必要なデータを取得できませんでした');
      console.error('上書き情報取得エラー:', error);
      return rows;
    }

    rows.push(...((data ?? []) as typeof rows));

    if (!data || data.length < SUPABASE_PAGE_SIZE) return rows;
  }
};

export const fetchSyncPreviewAvailabilityRows = async (
  supabase: ReturnType<typeof createSupabaseAdmin>,
  participantIds: string[],
  strict = false,
): Promise<Array<{ participant_id: string; event_date_id: string; availability: boolean }>> => {
  const rows: Array<{ participant_id: string; event_date_id: string; availability: boolean }> = [];
  if (participantIds.length === 0) return rows;

  for (let from = 0; ; from += SUPABASE_PAGE_SIZE) {
    const to = from + SUPABASE_PAGE_SIZE - 1;
    const { data, error } = await supabase
      .from('availabilities')
      .select('participant_id,event_date_id,availability')
      .in('participant_id', participantIds)
      .order('participant_id', { ascending: true })
      .order('event_date_id', { ascending: true })
      .range(from, to);

    if (error) {
      if (strict) throw new Error('同期に必要なデータを取得できませんでした');
      console.error('現在回答取得エラー:', error);
      return rows;
    }

    rows.push(...((data ?? []) as typeof rows));

    if (!data || data.length < SUPABASE_PAGE_SIZE) return rows;
  }
};

export const fetchAvailabilityOverrideRows = async (
  supabase: ReturnType<typeof createSupabaseAdmin>,
  userId: string,
  eventIds: string[],
): Promise<Array<{ event_id: string; event_date_id: string; availability: boolean }>> => {
  const rows: Array<{ event_id: string; event_date_id: string; availability: boolean }> = [];
  if (eventIds.length === 0) return rows;

  for (let from = 0; ; from += SUPABASE_PAGE_SIZE) {
    const to = from + SUPABASE_PAGE_SIZE - 1;
    const { data, error } = await supabase
      .from('user_event_availability_overrides')
      .select('event_id,event_date_id,availability')
      .eq('user_id', userId)
      .in('event_id', eventIds)
      .order('event_id', { ascending: true })
      .order('event_date_id', { ascending: true })
      .range(from, to);

    if (error) {
      console.error('上書き情報取得エラー:', error);
      return rows;
    }

    rows.push(...((data ?? []) as typeof rows));

    if (!data || data.length < SUPABASE_PAGE_SIZE) return rows;
  }
};

export const fetchScheduleBlocksInRange = async ({
  supabase,
  userId,
  minStart,
  maxEnd,
  strict = false,
}: {
  supabase: ReturnType<typeof createSupabaseAdmin>;
  userId: string;
  minStart: string;
  maxEnd: string;
  strict?: boolean;
}): Promise<ScheduleBlock[]> => {
  const rows: ScheduleBlock[] = [];

  for (let from = 0; ; from += SUPABASE_PAGE_SIZE) {
    const to = from + SUPABASE_PAGE_SIZE - 1;
    const { data, error } = await supabase
      .from('user_schedule_blocks')
      .select('start_time,end_time,availability')
      .eq('user_id', userId)
      .lt('start_time', maxEnd)
      .gt('end_time', minStart)
      .order('start_time', { ascending: true })
      .range(from, to);

    if (error) {
      if (strict) throw new Error('予定ブロックを取得できませんでした');
      console.error('予定ブロック取得エラー:', error);
      return rows;
    }

    rows.push(...((data ?? []) as ScheduleBlock[]));

    if (!data || data.length < SUPABASE_PAGE_SIZE) return rows;
  }
};

