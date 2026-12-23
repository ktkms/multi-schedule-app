import { addDays, endOfWeek, startOfWeek } from 'date-fns';
import type { UserAvailabilitySyncPreviewEvent } from '@/lib/schedule-actions';

export type ScheduleBlock = {
  id: string;
  start_time: string;
  end_time: string;
  availability: boolean;
  source: string;
  event_id: string | null;
  updated_at?: string;
};

export type CellState = 'available' | 'unavailable' | 'empty';

export type BlockCell = {
  id?: string;
  availability: boolean;
  source: string;
};

export const deriveScheduleBounds = (blocks: ScheduleBlock[]) => {
  if (blocks.length === 0) return { minStartTime: null, maxEndTime: null };
  return {
    minStartTime: blocks.reduce(
      (min, block) => (block.start_time < min ? block.start_time : min),
      blocks[0].start_time,
    ),
    maxEndTime: blocks.reduce(
      (max, block) => (block.end_time > max ? block.end_time : max),
      blocks[0].end_time,
    ),
  };
};

export const normalizeTime = (value: string): string => {
  const matched = value.match(/^(\d{2}:\d{2})/);
  return matched ? matched[1] : value;
};

export const toLocalDateKey = (date: Date): string =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(
    date.getDate(),
  ).padStart(2, '0')}`;

export const toLocalTimeKey = (date: Date): string =>
  `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;

export const toDisplayTimeRangeKey = (start: Date, end: Date): string => {
  const startTime = toLocalTimeKey(start);
  const endTime = toLocalTimeKey(end);
  const spansNextDay = toLocalDateKey(start) !== toLocalDateKey(end);

  // 24:00終了として表示し、日付またぎの終端を明確にする。
  if (spansNextDay && endTime === '00:00') {
    return `${startTime}-24:00`;
  }

  return `${startTime}-${endTime}`;
};

export const toBlockCellKey = (dateKey: string, timeKey: string) => `${dateKey}_${timeKey}`;

export const parseBlockCellKey = (
  key: string,
): { dateKey: string; startTime: string; endTime: string } | null => {
  const [dateKey, range] = key.split('_');
  const [startTime, endTime] = (range ?? '').split('-');
  if (!dateKey || !startTime || !endTime) return null;
  return { dateKey, startTime: normalizeTime(startTime), endTime: normalizeTime(endTime) };
};

export const toMinutes = (time: string): number => {
  const [h, m] = time.split(':').map(Number);
  return h * 60 + m;
};

export const resolveDatedBlockDateTimeRange = ({
  dateKey,
  startTime,
  endTime,
}: {
  dateKey: string;
  startTime: string;
  endTime: string;
}): { startDateTime: string; endDateTime: string } => {
  const startDate = new Date(`${dateKey}T00:00:00`);
  const endDate = new Date(startDate);
  const normalizedEndTime = endTime === '24:00' ? '00:00' : endTime;

  // 終了時刻が開始時刻より前、または24:00指定なら翌日終了として扱う。
  if (endTime === '24:00' || toMinutes(normalizedEndTime) < toMinutes(startTime)) {
    endDate.setDate(endDate.getDate() + 1);
  }

  const endDateKey = toLocalDateKey(endDate);

  return {
    startDateTime: `${dateKey}T${startTime}:00`,
    endDateTime: `${endDateKey}T${normalizedEndTime}:00`,
  };
};

export const toTimeString = (minutes: number): string =>
  `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;

export const DATED_UPDATE_SUCCESS_MESSAGE = '予定一括管理を更新しました';

export const buildSyncPreviewMatrix = (event: UserAvailabilitySyncPreviewEvent) => {
  const dateKeys = new Set<string>();
  const timeKeys = new Set<string>();
  const map: Record<string, (typeof event.dates)[number]> = {};

  event.dates.forEach((row) => {
    const start = new Date(row.startTime);
    const end = new Date(row.endTime);
    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return;
    const dateKey = toLocalDateKey(start);
    const timeKey = toDisplayTimeRangeKey(start, end);
    dateKeys.add(dateKey);
    timeKeys.add(timeKey);
    map[`${dateKey}_${timeKey}`] = row;
  });

  const sortedDates = Array.from(dateKeys).sort();
  const sortedTimes = Array.from(timeKeys).sort(
    (a, b) => toMinutes(a.split('-')[0]) - toMinutes(b.split('-')[0]),
  );

  return { sortedDates, sortedTimes, map };
};

export const toWeeklyDateBuckets = (dateKeys: string[]): string[][] => {
  if (dateKeys.length === 0) return [];
  const firstWeekStart = startOfWeek(new Date(`${dateKeys[0]}T00:00:00`), { weekStartsOn: 1 });
  const lastWeekEnd = endOfWeek(new Date(`${dateKeys[dateKeys.length - 1]}T00:00:00`), {
    weekStartsOn: 1,
  });

  const buckets: string[][] = [];
  for (
    let cursor = new Date(firstWeekStart);
    cursor.getTime() <= lastWeekEnd.getTime();
    cursor = addDays(cursor, 7)
  ) {
    const week: string[] = [];
    for (let i = 0; i < 7; i += 1) {
      const date = addDays(cursor, i);
      week.push(toLocalDateKey(date));
    }
    buckets.push(week);
  }
  return buckets;
};

export const resolveInitialSyncPreviewWeekPage = (event: UserAvailabilitySyncPreviewEvent): number => {
  const matrix = buildSyncPreviewMatrix(event);
  const dateBuckets = toWeeklyDateBuckets(matrix.sortedDates);
  if (dateBuckets.length === 0) return 0;

  const changedDateKeys = event.dates
    .filter((row) => row.willChange)
    .map((row) => {
      const start = new Date(row.startTime);
      return Number.isNaN(start.getTime()) ? null : toLocalDateKey(start);
    })
    .filter((key): key is string => key !== null)
    .sort();

  const firstChangedDateKey = changedDateKeys[0];
  if (!firstChangedDateKey) return 0;

  const page = dateBuckets.findIndex((week) => week.includes(firstChangedDateKey));
  return page >= 0 ? page : 0;
};

export const reconcileEventAfterApply = ({
  event,
  selectedAvailabilities,
  overwriteProtected,
}: {
  event: UserAvailabilitySyncPreviewEvent;
  selectedAvailabilities: Record<string, boolean>;
  overwriteProtected: boolean;
}): UserAvailabilitySyncPreviewEvent => {
  const dates = event.dates.map((row) => {
    const requested =
      row.eventDateId in selectedAvailabilities
        ? selectedAvailabilities[row.eventDateId]
        : row.desiredAvailability;

    const nextCurrentAvailability =
      row.isProtected && !overwriteProtected ? row.currentAvailability : requested;
    const nextWillChange = nextCurrentAvailability !== row.desiredAvailability;

    return {
      ...row,
      currentAvailability: nextCurrentAvailability,
      willChange: nextWillChange,
    };
  });

  const total = dates.filter((row) => row.willChange).length;

  return {
    ...event,
    dates,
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
  };
};

