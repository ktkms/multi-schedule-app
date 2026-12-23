import {
  computeAutoFillAvailability,
  isRangeOverlapping,
  toComparableDate,
  toWallClockUtcIso,
  type ScheduleBlock,
} from '@/lib/schedule-utils';
import type { EventDateRange } from './types';

export const SUPABASE_PAGE_SIZE = 1000;

export const toLocalDateTimeString = (date: Date): string =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(
    date.getDate(),
  ).padStart(2, '0')}T${String(date.getHours()).padStart(2, '0')}:${String(
    date.getMinutes(),
  ).padStart(2, '0')}:${String(date.getSeconds()).padStart(2, '0')}`;

export const normalizeManualBlockRange = ({
  startTime,
  endTime,
}: {
  startTime: string;
  endTime: string;
}): { startTime: string; endTime: string } => {
  const startDate = toComparableDate(startTime);
  const endDate = toComparableDate(endTime);
  if (Number.isNaN(startDate.getTime()) || Number.isNaN(endDate.getTime())) {
    return { startTime, endTime };
  }

  const isSameDay =
    startDate.getFullYear() === endDate.getFullYear() &&
    startDate.getMonth() === endDate.getMonth() &&
    startDate.getDate() === endDate.getDate();
  const isMidnightEnd =
    endDate.getHours() === 0 &&
    endDate.getMinutes() === 0 &&
    endDate.getSeconds() === 0 &&
    endDate.getMilliseconds() === 0;

  // 同日 00:00 終了は「その日の終わり（翌日00:00）」として補正する。
  if (isSameDay && isMidnightEnd && endDate <= startDate) {
    const adjustedEnd = new Date(endDate);
    adjustedEnd.setDate(adjustedEnd.getDate() + 1);
    return {
      startTime: toLocalDateTimeString(startDate),
      endTime: toLocalDateTimeString(adjustedEnd),
    };
  }

  return { startTime, endTime };
};

export const computeAccountBlockAutoFill = ({
  start,
  end,
  blocks,
}: {
  start: string;
  end: string;
  blocks: ScheduleBlock[];
}): boolean | null => {
  const targetRange = {
    start: toComparableDate(start),
    end: toComparableDate(end),
  };
  const overlappingBlocks = blocks.filter((block) =>
    isRangeOverlapping(targetRange, {
      start: toComparableDate(block.start_time),
      end: toComparableDate(block.end_time),
    }),
  );

  if (overlappingBlocks.length > 0) {
    return computeAutoFillAvailability({
      start,
      end,
      blocks: overlappingBlocks,
    });
  }

  return null;
};


export const toLocalDateKey = (date: Date): string =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(
    date.getDate(),
  ).padStart(2, '0')}`;

export const resolveWeekRange = (
  weekStartDate: string,
): { rangeStart: string; rangeEnd: string } | null => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(weekStartDate)) return null;
  const weekStart = new Date(`${weekStartDate}T00:00:00`);
  if (Number.isNaN(weekStart.getTime())) return null;
  const weekEnd = new Date(weekStart);
  weekEnd.setDate(weekEnd.getDate() + 7);
  return {
    rangeStart: toWallClockUtcIso(`${weekStartDate}T00:00:00`),
    rangeEnd: toWallClockUtcIso(`${toLocalDateKey(weekEnd)}T00:00:00`),
  };
};


export const splitToHourlyRanges = (start: string, end: string): Array<{ start: string; end: string }> => {
  const startDate = toComparableDate(start);
  const endDate = toComparableDate(end);
  if (
    Number.isNaN(startDate.getTime()) ||
    Number.isNaN(endDate.getTime()) ||
    startDate >= endDate
  ) {
    return [];
  }

  const result: Array<{ start: string; end: string }> = [];
  let cursor = new Date(
    Date.UTC(
      startDate.getFullYear(),
      startDate.getMonth(),
      startDate.getDate(),
      startDate.getHours(),
      startDate.getMinutes(),
      startDate.getSeconds(),
      startDate.getMilliseconds(),
    ),
  );
  const endAt = new Date(
    Date.UTC(
      endDate.getFullYear(),
      endDate.getMonth(),
      endDate.getDate(),
      endDate.getHours(),
      endDate.getMinutes(),
      endDate.getSeconds(),
      endDate.getMilliseconds(),
    ),
  );

  while (cursor < endAt) {
    const next = new Date(cursor.getTime() + 60 * 60 * 1000);
    const chunkEnd = next < endAt ? next : endAt;
    result.push({
      start: new Date(cursor).toISOString(),
      end: new Date(chunkEnd).toISOString(),
    });
    cursor = chunkEnd;
  }

  return result;
};


/** 回答の可・不可を予定枠へ変換し、同じ枠の重複を統合する。矛盾する回答は保存しない。 */
export function buildAnswerScheduleBlocks(eventDates: EventDateRange[], selectedDateIds: string[]) {
  const selected = new Set(selectedDateIds);
  const blocks = new Map<string, ScheduleBlock>();
  for (const date of eventDates) {
    for (const range of splitToHourlyRanges(date.start_time, date.end_time)) {
      const start_time = toWallClockUtcIso(range.start);
      const end_time = toWallClockUtcIso(range.end);
      const availability = selected.has(date.id);
      const key = `${start_time}/${end_time}`;
      const previous = blocks.get(key);
      if (previous && previous.availability !== availability) return null;
      blocks.set(key, { start_time, end_time, availability });
    }
  }
  return [...blocks.values()];
}

