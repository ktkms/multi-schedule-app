import 'server-only';
import type { PoolClient } from 'pg';
import { authPool } from '@/lib/auth';
import { createSupabaseAdmin } from '@/lib/supabase';
import {
  isFutureScheduleDate,
  isRangeOverlapping,
  toTokyoWallClockDate,
  toWallClockUtcIso,
} from '@/lib/schedule-utils';
import type {
  EventDateRange,
  SyncPreviewBuildOptions,
  SyncPreviewContext,
  SyncPreviewDateRow,
  UserAvailabilitySyncPreviewEvent,
  UserAvailabilitySyncPreviewResult,
} from './types';
import {
  computeAccountBlockAutoFill,
} from './helpers';
import {
  fetchAvailabilityOverrideRows,
  fetchEventDateRanges,
  fetchScheduleBlocksInRange,
  fetchSyncPreviewAvailabilityRows,
  fetchSyncPreviewOverrideRows,
} from './queries';

const buildSyncPreviewContext = async (
  userId: string,
  options?: SyncPreviewBuildOptions,
): Promise<SyncPreviewContext> => {
  const supabase = createSupabaseAdmin();

  const { data: allLinks, error: linkError } = await supabase
    .from('user_event_links')
    .select('event_id,participant_id')
    .eq('user_id', userId);

  if (linkError || !allLinks) {
    if (options?.strict) throw new Error('イベント紐づきを取得できませんでした');
    console.error('イベント紐付け取得エラー:', linkError);
    return {
      links: [],
      eventsMap: new Map(),
      blocks: [],
      busyIntervals: [],
      eventDatesByEventId: new Map(),
      protectedDateIdsByEventId: new Map(),
      currentAvailabilitiesByParticipantId: new Map(),
    };
  }

  const targetSet =
    options?.targetEventIds && options.targetEventIds.length > 0
      ? new Set(options.targetEventIds)
      : null;
  const links = allLinks
    .filter(
      (
        row,
      ): row is {
        event_id: string;
        participant_id: string;
      } => Boolean(row.event_id) && Boolean(row.participant_id),
    )
    .filter((row) => !targetSet || targetSet.has(row.event_id))
    .filter((row) => (options?.excludeEventId ? row.event_id !== options.excludeEventId : true));

  if (links.length === 0) {
    return {
      links: [],
      eventsMap: new Map(),
      blocks: [],
      busyIntervals: [],
      eventDatesByEventId: new Map(),
      protectedDateIdsByEventId: new Map(),
      currentAvailabilitiesByParticipantId: new Map(),
    };
  }

  const allEventIds = Array.from(new Set(allLinks.map((row) => row.event_id).filter(Boolean)));
  const scopedEventIds = Array.from(new Set(links.map((row) => row.event_id)));
  const scopedParticipantIds = Array.from(new Set(links.map((row) => row.participant_id)));

  const allEventDates = await fetchEventDateRanges(supabase, scopedEventIds, options?.strict);
  const eventDatesByEventId = new Map<string, EventDateRange[]>();
  allEventDates.forEach((row) => {
    if (!row.event_id) return;
    const current = eventDatesByEventId.get(row.event_id) ?? [];
    current.push({
      id: row.id,
      event_id: row.event_id,
      start_time: row.start_time,
      end_time: row.end_time,
    });
    eventDatesByEventId.set(row.event_id, current);
  });

  const blocks =
    allEventDates.length > 0
      ? await fetchScheduleBlocksInRange({
          supabase,
          userId,
          strict: options?.strict,
          minStart: allEventDates
            .map((row) => row.start_time)
            .reduce((min, value) => (value < min ? value : min), allEventDates[0].start_time),
          maxEnd: allEventDates
            .map((row) => row.end_time)
            .reduce((max, value) => (value > max ? value : max), allEventDates[0].end_time),
        })
      : [];

  const { data: finalizedDates, error: finalizedError } =
    allEventIds.length > 0
      ? await supabase
          .from('finalized_dates')
          .select('event_id,event_date_id,event_dates(start_time,end_time)')
          .in('event_id', allEventIds)
      : { data: [], error: null };

  if (options?.strict && finalizedError) throw new Error('確定日程を取得できませんでした');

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

  const { data: eventsData, error: eventsError } = await supabase
    .from('events')
    .select('id,title,public_token,is_finalized,scheduling_mode')
    .in('id', scopedEventIds);
  if (eventsError) {
    if (options?.strict) throw new Error('イベント情報を取得できませんでした');
    console.error('イベント情報取得エラー:', eventsError);
  }
  const eventsMap = new Map(
    (eventsData ?? [])
      .filter((row) => row.scheduling_mode !== 'date_first')
      .map((row) => [row.id, row]),
  );

  const overrides = await fetchSyncPreviewOverrideRows(
    supabase,
    userId,
    scopedEventIds,
    options?.strict,
  );
  const protectedDateIdsByEventId = new Map<string, Set<string>>();
  overrides.forEach((row) => {
    const set = protectedDateIdsByEventId.get(row.event_id) ?? new Set<string>();
    set.add(row.event_date_id);
    protectedDateIdsByEventId.set(row.event_id, set);
  });

  const currentAvailabilities = await fetchSyncPreviewAvailabilityRows(
    supabase,
    scopedParticipantIds,
    options?.strict,
  );
  const currentAvailabilitiesByParticipantId = new Map<string, Map<string, boolean>>();
  currentAvailabilities.forEach((row) => {
    const map = currentAvailabilitiesByParticipantId.get(row.participant_id) ?? new Map();
    map.set(row.event_date_id, row.availability);
    currentAvailabilitiesByParticipantId.set(row.participant_id, map);
  });

  return {
    links,
    eventsMap,
    blocks,
    busyIntervals,
    eventDatesByEventId,
    protectedDateIdsByEventId,
    currentAvailabilitiesByParticipantId,
  };
};

export const buildUserAvailabilitySyncPreview = async (
  userId: string,
  options?: SyncPreviewBuildOptions,
): Promise<UserAvailabilitySyncPreviewEvent[]> => {
  const context = await buildSyncPreviewContext(userId, options);
  if (options?.proposedBlocks) {
    const proposed = options.proposedBlocks;
    const keys = new Set(
      proposed.map(
        (row) => `${toWallClockUtcIso(row.start_time)}/${toWallClockUtcIso(row.end_time)}`,
      ),
    );
    context.blocks = [
      ...context.blocks.filter(
        (row) =>
          !keys.has(`${toWallClockUtcIso(row.start_time)}/${toWallClockUtcIso(row.end_time)}`),
      ),
      ...proposed,
    ];
  }
  if (context.links.length === 0) return [];

  const previewEvents: UserAvailabilitySyncPreviewEvent[] = [];
  const now = toTokyoWallClockDate();

  for (const link of context.links) {
    const eventInfo = context.eventsMap.get(link.event_id);
    if (!eventInfo) continue;
    const eventDates = (context.eventDatesByEventId.get(link.event_id) ?? []).filter((date) =>
      isFutureScheduleDate(date, now),
    );
    if (eventDates.length === 0) continue;
    const protectedSet = context.protectedDateIdsByEventId.get(link.event_id) ?? new Set<string>();
    const currentMap =
      context.currentAvailabilitiesByParticipantId.get(link.participant_id) ??
      new Map<string, boolean>();

    const dates: SyncPreviewDateRow[] = eventDates.map((date) => {
      const currentAvailability = currentMap.get(date.id) ?? false;

      let desiredAvailability = currentAvailability;
      const hasBusyOverlap = context.busyIntervals.some((busy) => {
        if (busy.event_id === link.event_id) return false;
        return isRangeOverlapping(
          { start: new Date(date.start_time), end: new Date(date.end_time) },
          { start: new Date(busy.start_time), end: new Date(busy.end_time) },
        );
      });

      if (hasBusyOverlap) {
        desiredAvailability = false;
      } else {
        const auto = computeAccountBlockAutoFill({
          start: date.start_time,
          end: date.end_time,
          blocks: context.blocks,
        });
        if (auto !== null) {
          desiredAvailability = auto;
        }
      }

      const willChange = currentAvailability !== desiredAvailability;
      const isProtected = protectedSet.has(date.id);

      return {
        eventDateId: date.id,
        startTime: date.start_time,
        endTime: date.end_time,
        currentAvailability,
        desiredAvailability,
        willChange,
        isProtected,
      };
    });

    const total = dates.filter((row) => row.willChange).length;
    if (total === 0) continue;

    previewEvents.push({
      eventId: link.event_id,
      publicToken: eventInfo.public_token,
      title: eventInfo.title,
      isFinalized: eventInfo.is_finalized,
      changes: {
        total,
        availableToUnavailable: dates.filter(
          (row) => row.willChange && row.currentAvailability && !row.desiredAvailability,
        ).length,
        unavailableToAvailable: dates.filter(
          (row) => row.willChange && !row.currentAvailability && row.desiredAvailability,
        ).length,
        protected: dates.filter((row) => row.willChange && row.isProtected).length,
      },
      dates,
    });
  }

  return previewEvents.sort((a, b) => a.title.localeCompare(b.title, 'ja'));
};


export async function syncUserAvailabilities({
  userId,
  scope,
  currentEventId,
}: {
  userId: string;
  scope: 'current' | 'all';
  currentEventId?: string;
}): Promise<void> {
  const supabase = createSupabaseAdmin();

  const { data: allLinks, error: linkError } = await supabase
    .from('user_event_links')
    .select('event_id, participant_id,event:events!inner(scheduling_mode)')
    .eq('user_id', userId);

  if (linkError) {
    console.error('イベント紐付け取得エラー:', linkError);
    return;
  }

  const links = (allLinks ?? []).filter(
    (link): link is typeof link & { participant_id: string } => {
      if (!link.participant_id) return false;
      if (link.event?.scheduling_mode === 'date_first') return false;
      if (scope === 'current') {
        return currentEventId ? link.event_id === currentEventId : false;
      }
      if (currentEventId) {
        return link.event_id !== currentEventId;
      }
      return true;
    },
  );

  if (links.length === 0) return;

  const allEventIds = (allLinks ?? []).map((link) => link.event_id);
  const targetEventIds = Array.from(new Set(links.map((link) => link.event_id)));
  const participantIds = Array.from(new Set(links.map((link) => link.participant_id)));

  const eventDatesRows = await fetchEventDateRanges(supabase, targetEventIds);
  const blocks =
    eventDatesRows.length > 0
      ? await fetchScheduleBlocksInRange({
          supabase,
          userId,
          minStart: eventDatesRows
            .map((row) => row.start_time)
            .reduce((min, value) => (value < min ? value : min), eventDatesRows[0].start_time),
          maxEnd: eventDatesRows
            .map((row) => row.end_time)
            .reduce((max, value) => (value > max ? value : max), eventDatesRows[0].end_time),
        })
      : [];

  const { data: finalizedDates } =
    allEventIds.length > 0
      ? await supabase
          .from('finalized_dates')
          .select('event_id,event_date_id,event_dates(start_time,end_time)')
          .in('event_id', allEventIds)
      : { data: [] };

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

  const eventDatesByEventId = new Map<string, EventDateRange[]>();
  eventDatesRows.forEach((row) => {
    if (!row.event_id) return;
    const current = eventDatesByEventId.get(row.event_id) ?? [];
    current.push({
      id: row.id,
      event_id: row.event_id,
      start_time: row.start_time,
      end_time: row.end_time,
    });
    eventDatesByEventId.set(row.event_id, current);
  });

  const overridesRows = await fetchAvailabilityOverrideRows(supabase, userId, targetEventIds);
  const overrideMapByEventId = new Map<string, Map<string, boolean>>();
  overridesRows.forEach((row) => {
    const map = overrideMapByEventId.get(row.event_id) ?? new Map<string, boolean>();
    map.set(row.event_date_id, row.availability);
    overrideMapByEventId.set(row.event_id, map);
  });

  const currentAvailabilitiesRows = await fetchSyncPreviewAvailabilityRows(
    supabase,
    participantIds,
  );
  const currentAvailabilitiesByParticipantId = new Map<string, Set<string>>();
  currentAvailabilitiesRows.forEach((row) => {
    if (!row.availability) return;
    const set = currentAvailabilitiesByParticipantId.get(row.participant_id) ?? new Set<string>();
    set.add(row.event_date_id);
    currentAvailabilitiesByParticipantId.set(row.participant_id, set);
  });

  for (const link of links) {
    const eventDates = eventDatesByEventId.get(link.event_id) ?? [];
    if (eventDates.length === 0) continue;

    const overrideMap = overrideMapByEventId.get(link.event_id) ?? new Map<string, boolean>();
    const selectedSet = new Set(
      currentAvailabilitiesByParticipantId.get(link.participant_id) ?? [],
    );

    eventDates.forEach((date) => {
      const override = overrideMap.get(date.id);
      if (override !== undefined) {
        if (override) {
          selectedSet.add(date.id);
        } else {
          selectedSet.delete(date.id);
        }
        return;
      }

      const hasBusyOverlap = busyIntervals.some((busy) => {
        if (busy.event_id === link.event_id) return false;
        return isRangeOverlapping(
          { start: new Date(date.start_time), end: new Date(date.end_time) },
          { start: new Date(busy.start_time), end: new Date(busy.end_time) },
        );
      });
      if (hasBusyOverlap) {
        selectedSet.delete(date.id);
        return;
      }

      const auto = computeAccountBlockAutoFill({
        start: date.start_time,
        end: date.end_time,
        blocks,
      });

      if (auto === true) {
        selectedSet.add(date.id);
      } else if (auto === false) {
        selectedSet.delete(date.id);
      }
    });

    const payload = Array.from(selectedSet).map((dateId) => ({
      event_date_id: dateId,
      availability: true,
    }));

    const { error: syncError } = await supabase.rpc('update_participant_availability', {
      p_participant_id: link.participant_id,
      p_event_id: link.event_id,
      p_availabilities: payload,
    });

    if (syncError) {
      console.error('回答同期エラー:', syncError);
    }
  }
}

export async function fetchUserAvailabilitySyncPreview(
  userId: string | null,
  options?: SyncPreviewBuildOptions,
): Promise<UserAvailabilitySyncPreviewEvent[]> {
  const result = await fetchUserAvailabilitySyncPreviewResult(userId, options);
  if (!result.success) {
    throw new Error(result.message);
  }
  return result.events;
}

export async function fetchUserAvailabilitySyncPreviewResult(
  userId: string | null,
  options?: SyncPreviewBuildOptions,
): Promise<UserAvailabilitySyncPreviewResult> {
  if (!userId) {
    return {
      success: false,
      reason: 'unauthenticated',
      message: 'ログイン状態を確認できませんでした。ページを再読み込みしてから再度お試しください。',
      events: [],
    };
  }
  return {
    success: true,
    events: await buildUserAvailabilitySyncPreview(userId, options),
  };
}

/** MCPでは本人の紐づきを先にロックし、再計算中の回答変更や紐づけ変更と競合させない。 */
export async function applyUserAvailabilitySyncForEvent(
  userId: string | null,
  input: Parameters<typeof applyAvailabilitySyncForUserInternal>[1],
) {
  if (!input.strict || !userId) return applyAvailabilitySyncForUserInternal(userId, input);
  const db = await authPool.connect();
  try {
    await db.query('BEGIN');
    const owned = await db.query<{ participant_id: string | null }>(
      'SELECT participant_id FROM public.user_event_links WHERE user_id = $1 AND event_id = $2 FOR UPDATE',
      [userId, input.eventId],
    );
    if (!owned.rows[0]?.participant_id) throw new Error('本人の回答の紐づきを確認できません');
    const result = await applyAvailabilitySyncForUserInternal(userId, input, db);
    await db.query('COMMIT');
    return result;
  } catch (error) {
    await db.query('ROLLBACK');
    throw error;
  } finally {
    db.release();
  }
}

async function applyAvailabilitySyncForUserInternal(
  userId: string | null,
  {
    eventId,
    selectedAvailabilities,
    overwriteProtected,
    allowFinalized,
    strict = false,
  }: {
    eventId: string;
    selectedAvailabilities?: Record<string, boolean>;
    overwriteProtected: boolean;
    allowFinalized: boolean;
    strict?: boolean;
  },
  transactionDb?: PoolClient,
): Promise<{ success: boolean; message: string; updatedCount: number }> {
  if (!userId) {
    return { success: false, message: 'ログインが必要です', updatedCount: 0 };
  }

  const previewEvents = await buildUserAvailabilitySyncPreview(userId, {
    targetEventIds: [eventId],
    strict,
  });
  const target = previewEvents.find((row) => row.eventId === eventId);
  if (!target) {
    return { success: true, message: 'このイベントに反映すべき変更はありません', updatedCount: 0 };
  }
  if (target.isFinalized && !allowFinalized) {
    return {
      success: false,
      message: '確定済みイベントです。更新する場合は許可を有効にしてください',
      updatedCount: 0,
    };
  }

  const selectedDates = target.dates
    .filter((row) => {
      const requested =
        selectedAvailabilities && row.eventDateId in selectedAvailabilities
          ? selectedAvailabilities[row.eventDateId]
          : row.desiredAvailability;

      if (row.isProtected && !overwriteProtected) {
        return row.currentAvailability;
      }
      return requested;
    })
    .map((row) => row.eventDateId);

  const supabase = createSupabaseAdmin();
  const { data: link, error: linkError } = await supabase
    .from('user_event_links')
    .select('participant_id')
    .eq('user_id', userId)
    .eq('event_id', eventId)
    .maybeSingle();

  if (linkError || !link?.participant_id) {
    return { success: false, message: '参加者情報の取得に失敗しました', updatedCount: 0 };
  }

  const previewDateIds = new Set(target.dates.map((row) => row.eventDateId));
  const existingAvailabilities = await fetchSyncPreviewAvailabilityRows(
    supabase,
    [link.participant_id],
    strict,
  );

  const preservedSelectedDates = (existingAvailabilities ?? [])
    .filter((row) => row.availability && !previewDateIds.has(row.event_date_id))
    .map((row) => row.event_date_id);

  const payloadDateIds = Array.from(new Set([...preservedSelectedDates, ...selectedDates]));
  const payload = payloadDateIds.map((eventDateId) => ({
    event_date_id: eventDateId,
    availability: true,
  }));

  let syncError: unknown = null;
  if (strict) {
    if (!transactionDb) throw new Error('同期用のトランザクションがありません');
    await transactionDb.query(
      'SELECT public.update_participant_availability($1::uuid,$2::uuid,$3::jsonb)',
      [link.participant_id, eventId, JSON.stringify(payload)],
    );
  } else {
    const result = await supabase.rpc('update_participant_availability', {
      p_participant_id: link.participant_id,
      p_event_id: eventId,
      p_availabilities: payload,
    });
    syncError = result.error;
  }

  if (syncError) {
    console.error('イベント単位同期エラー:', syncError);
    return { success: false, message: 'イベント更新に失敗しました', updatedCount: 0 };
  }

  const updatedCount = target.dates.filter((row) => {
    const requested =
      selectedAvailabilities && row.eventDateId in selectedAvailabilities
        ? selectedAvailabilities[row.eventDateId]
        : row.desiredAvailability;
    if (row.isProtected && !overwriteProtected) return false;
    return requested !== row.currentAvailability;
  }).length;

  return { success: true, message: 'イベントを更新しました', updatedCount };
}

