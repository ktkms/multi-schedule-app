'use client';

import { Circle, Triangle, X } from 'lucide-react';
import {
  type DateFirstAnswer,
  type DateFirstEvent,
} from '@/lib/date-first-schema';
import type { DayInterval } from '@/lib/date-first-ui';

export type Status = 'yes' | 'maybe' | 'no' | null;
export const choices = {
  yes: {
    icon: Circle,
    symbol: '○',
    label: '予定の時間帯すべてに参加可能',
    legend: '全時間参加',
  },
  maybe: {
    icon: Triangle,
    symbol: '△',
    label: '条件付きで参加可能',
    legend: '条件付き',
  },
  no: { icon: X, symbol: '×', label: '参加不可', legend: '参加不可' },
};
export function choiceStyle(selected: boolean) {
  return `grid min-h-11 shrink-0 cursor-pointer place-items-center rounded-lg ${selected ? 'bg-primary text-primary-content' : 'text-base-content/65 hover:bg-base-300'}`;
}
export function AnswerMark({ status }: { status: Status }) {
  const Icon = status && choices[status].icon;
  return (
    <span
      className="inline-flex min-h-6 items-center text-sm"
      role="img"
      aria-label={symbol(status)}
    >
      {Icon ? <Icon size={18} aria-hidden="true" /> : '未回答'}
    </span>
  );
}
export type DraftDay = {
  status: Status;
  comment: string;
  intervals: DayInterval[];
  statusDirty: boolean;
  commentDirty: boolean;
  intervalsDirty: boolean;
};
/** 競合で回答状態が変わった場合も入力は下書きに残し、現在の状態で保存できる項目だけを送る。 */
export function changedDays(days: Record<string, DraftDay>) {
  return Object.entries(days)
    .filter(
      ([, d]) =>
        d.statusDirty ||
        (d.commentDirty && d.status !== null) ||
        (d.intervalsDirty && d.status === 'maybe'),
    )
    .map(([id, d]) => ({
      id,
      ...(d.statusDirty ? { status: d.status } : {}),
      ...(d.commentDirty && d.status !== null ? { comment: d.comment } : {}),
      ...(d.status === 'maybe' && d.intervalsDirty ? { intervals: d.intervals } : {}),
    }));
}
export const symbol = (value: Status) => (value ? choices[value].symbol : '未回答');
export const sameIntervals = (a: DayInterval[], b: DayInterval[]) =>
  a.length === b.length && a.every(([lo, hi], i) => lo === b[i][0] && hi === b[i][1]);
export const initialDays = (
  data: DateFirstEvent,
  answer: DateFirstAnswer | null,
): Record<string, DraftDay> =>
  Object.fromEntries(
    data.days.map((day) => {
      const saved = answer?.days.find((row) => row.id === day.id);
      return [
        day.id,
        {
          status: saved?.status ?? null,
          comment: saved?.comment ?? '',
          intervals: saved?.intervals ?? [],
          statusDirty: false,
          commentDirty: false,
          intervalsDirty: false,
        },
      ];
    }),
  );

