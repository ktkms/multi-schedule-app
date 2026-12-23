'use client';

import { useEffect, useState } from 'react';
import { MessageSquare } from 'lucide-react';
import { getDateFirstDayDetails, getDateFirstComparison } from '@/lib/date-first-actions';
import type { DateFirstEvent, DayDetails } from '@/lib/date-first-schema';
import { candidateDayLabel, dayIntervalText } from '@/lib/date-first-ui';

export function DayResults({
  token,
  dayId,
  excluded,
  participants,
  hasAnswers,
}: {
  token: string;
  dayId: string;
  excluded: Set<string>;
  participants: DateFirstEvent['participants'];
  hasAnswers: boolean;
}) {
  const [fetchedDetails, setDetails] = useState<DayDetails | null>(null),
    [error, setError] = useState(false),
    [retry, setRetry] = useState(0);
  const [comments, setComments] = useState<Set<string>>(new Set());
  useEffect(() => {
    if (participants.length === 0) return;
    let active = true;
    getDateFirstDayDetails(token, dayId)
      .then((value) => {
        if (active) setDetails(value);
      })
      .catch(() => {
        if (active) setError(true);
      });
    return () => {
      active = false;
    };
  }, [token, dayId, retry, participants.length]);
  const details =
    fetchedDetails ??
    (hasAnswers
      ? null
      : participants.map((participant) => ({
          ...participant,
          status: null,
          comment: null,
          intervals: [],
        })));
  const failure = error && (
    <div>
      <p role="alert">回答の詳細を取得できませんでした。</p>
      <button
        type="button"
        className="btn btn-ghost btn-sm"
        onClick={() => {
          setError(false);
          setRetry(retry + 1);
        }}
      >
        再試行
      </button>
    </div>
  );
  if (!details && error)
    return (
      <div className="py-3">
        <ul className="space-y-3" aria-label="参加者">
          {participants.map((participant) => (
            <li key={participant.id} className="ml-15 break-words font-medium">
              {participant.name}
            </li>
          ))}
        </ul>
        {failure}
      </div>
    );
  if (!details)
    return (
      <div className="py-3" aria-busy={!error}>
        {!error && (
          <span role="status" className="sr-only">
            回答を読み込み中
          </span>
        )}
        <ul className="space-y-3">
          {participants.map((participant) => (
            <li key={participant.id} className="flex min-h-6 items-start gap-3">
              <span className="w-12 shrink-0 text-center" aria-hidden="true">
                <span className="skeleton inline-block h-4 w-4 rounded-sm align-middle" />
              </span>
              <div className="min-w-0 flex-1">
                <span className="break-words font-medium">{participant.name}</span>
              </div>
            </li>
          ))}
        </ul>
      </div>
    );
  if (details.length === 0) return <p className="py-3 text-sm">まだ回答はありません。</p>;
  return (
    <>
      <ul className="space-y-3 py-3">
        {details
          .filter((row) => !excluded.has(row.id))
          .map((row) => (
            <li key={row.id}>
              <div className="flex items-start gap-3">
                <span
                  className={`w-12 shrink-0 pt-0.5 text-center text-sm font-semibold ${row.status === 'yes' ? 'text-success' : row.status === 'maybe' ? 'text-warning' : row.status === 'no' ? 'text-error' : 'text-base-content/60'}`}
                >
                  {row.status === 'yes'
                    ? '○'
                    : row.status === 'maybe'
                      ? '△'
                      : row.status === 'no'
                        ? '×'
                        : '未回答'}
                </span>
                <div className="min-w-0 flex-1">
                  <span className="break-words font-medium">{row.name}</span>
                  {row.status === 'maybe' && row.intervals.length > 0 && (
                    <p className="mt-1 break-words text-sm tabular-nums">
                      {dayIntervalText(row.intervals)}
                    </p>
                  )}
                </div>
                {row.comment && (
                  <button
                    type="button"
                    className="btn btn-ghost btn-square shrink-0"
                    aria-label={`${row.name}さんのコメント`}
                    aria-expanded={comments.has(row.id)}
                    onClick={() =>
                      setComments((old) => {
                        const next = new Set(old);
                        if (next.has(row.id)) next.delete(row.id);
                        else next.add(row.id);
                        return next;
                      })
                    }
                  >
                    <span className="relative inline-flex" aria-hidden="true">
                      <MessageSquare size={20} />
                      <span className="bg-primary absolute -right-0.5 -top-0.5 size-1.5 rounded-full" />
                    </span>
                  </button>
                )}
              </div>
              {comments.has(row.id) && (
                <p className="ml-15 border-primary/30 mt-2 whitespace-pre-wrap break-words border-l-2 pl-3 text-sm">
                  {row.comment}
                </p>
              )}
            </li>
          ))}
      </ul>
      {failure}
    </>
  );
}

export type ComparisonAnswers = Awaited<ReturnType<typeof getDateFirstComparison>>;

/** 日付は○だけを共有し、詳細時間では候補日の翌日分も壁時計時刻に戻す。 */
export function buildShareData(data: DateFirstEvent, answers: ComparisonAnswers, kind: 'days' | 'times') {
  const availabilities = answers.flatMap((answer) => {
    const rows =
      kind === 'days'
        ? answer.days.filter((row) => row.status === 'yes')
        : answer.times.filter((row) => row.availability);
    return rows.map((row) => ({
      participant_id: answer.id,
      event_date_id: row.id,
      availability: true,
    }));
  });
  if (kind === 'days')
    return {
      availabilities,
      daySchedule: {
        days: data.days.map((day) => ({ id: day.id, label: candidateDayLabel(day.date) })),
        timeLabel: dayIntervalText(data.event.baseRanges),
      },
    };
  const midnight = new Map(data.days.map((day) => [day.id, Date.parse(day.date + 'T00:00:00Z')]));
  const eventDates = data.slots.map((slot) => {
    const start = midnight.get(slot.dayId)!;
    const at = (minute: number) => new Date(start + minute * 60000).toISOString().slice(0, 19);
    return { id: slot.id, start_time: at(slot.start), end_time: at(slot.end) };
  });
  return { availabilities, eventDates };
}

