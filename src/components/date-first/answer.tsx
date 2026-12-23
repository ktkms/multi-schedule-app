'use client';
import { markHistoryAnswered } from '@/lib/utils';

import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useTransition,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import {
  Circle,
  MessageSquarePlus,
  MessageSquareText,
  Triangle,
  X,
  Clock3,
  ArrowRight,
} from 'lucide-react';
import { useRouter } from 'next/navigation';
import { z } from 'zod';
import { getDateFirstAnswer, saveDateFirst } from '@/lib/date-first-actions';
import {
  type DateFirstAnswer,
  type DateFirstEvent,
  type DateFirstSyncPreview,
  formatDayMinute,
} from '@/lib/date-first-schema';
import {
  candidateDayLabel,
  coversDayInterval,
  dayIntervalText,
  type DayInterval,
} from '@/lib/date-first-ui';
import ConfirmationModal from '@/components/common/confirmation-modal';
import TermsCheckbox from '@/components/terms/terms-checkbox';
import DateFirstTimeGrid from './time-grid';

type Status = 'yes' | 'maybe' | 'no' | null;
const choices = {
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
function choiceStyle(selected: boolean) {
  return `grid min-h-11 shrink-0 cursor-pointer place-items-center rounded-lg ${selected ? 'bg-primary text-primary-content' : 'text-base-content/65 hover:bg-base-300'}`;
}
function AnswerMark({ status }: { status: Status }) {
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
type DraftDay = {
  status: Status;
  comment: string;
  intervals: DayInterval[];
  statusDirty: boolean;
  commentDirty: boolean;
  intervalsDirty: boolean;
};
/** 競合で回答状態が変わった場合も入力は下書きに残し、現在の状態で保存できる項目だけを送る。 */
function changedDays(days: Record<string, DraftDay>) {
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
const symbol = (value: Status) => (value ? choices[value].symbol : '未回答');
const sameIntervals = (a: DayInterval[], b: DayInterval[]) =>
  a.length === b.length && a.every(([lo, hi], i) => lo === b[i][0] && hi === b[i][1]);
const initialDays = (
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

/** 日付・時間の変更項目だけを送信し、共同編集の競合でも未送信入力を保持する。 */
export default function DateFirstAnswerEditor({
  data,
  initialAnswer,
  kind,
  scheduleDraft,
}: {
  data: DateFirstEvent;
  initialAnswer: DateFirstAnswer | null;
  kind: 'days' | 'times';
  scheduleDraft?: Pick<DateFirstSyncPreview, 'days' | 'times'>;
}) {
  const router = useRouter();
  const [ready, setReady] = useState(false);
  const [scheduleDismissed, setScheduleDismissed] = useState(false);
  useEffect(() => setReady(true), []);
  const [baseline, setBaseline] = useState(initialAnswer),
    [name, setName] = useState(initialAnswer?.name ?? '');
  const [days, setDays] = useState(() => initialDays(data, initialAnswer));
  const [times, setTimes] = useState<Record<string, boolean | null>>({});
  const [timeEditor, setTimeEditor] = useState<{
    dayIds: string[];
    intervals: DayInterval[] | null;
    edited: boolean;
  } | null>(null);
  const [comments, setComments] = useState<Set<string>>(new Set());
  const [selectedDay, setSelectedDay] = useState(data.days.find((d) => d.target)?.id ?? '');
  const [error, setError] = useState(''),
    [accepted, setAccepted] = useState(false),
    [confirm, setConfirm] = useState(false);
  const [showValidation, setShowValidation] = useState(false);
  const [showUnanswered, setShowUnanswered] = useState(false);
  const [latest, setLatest] = useState<DateFirstAnswer | null>(null),
    [leaving, setLeaving] = useState<string | null>(null);
  const [showProposals, setShowProposals] = useState(false),
    [dragDays, setDragDays] = useState<Record<string, DraftDay> | null>(null);
  const dragging = dragDays !== null;
  const [pending, startTransition] = useTransition();
  const rowMotion = useRef(new Map<string, { height: number; animation: Animation | null }>());
  const request = useRef<string | null>(null),
    saved = useRef(false),
    commentFocus = useRef<string | null>(null),
    container = useRef<HTMLDivElement>(null),
    nameInput = useRef<HTMLInputElement>(null),
    termsControl = useRef<HTMLDivElement>(null),
    noSlots = useRef<HTMLParagraphElement>(null);
  const gesture = useRef<null | {
    pointerId: number;
    id: string;
    status: Exclude<Status, null>;
    x: number;
    y: number;
    moved: boolean;
    dayIds: Set<string>;
    original: Record<string, DraftDay>;
    next: Record<string, DraftDay>;
  }>(null);
  useEffect(() => {
    const rows = rowMotion.current;
    return () => {
      for (const row of rows.values()) row.animation?.cancel();
    };
  }, []);
  useLayoutEffect(() => {
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    for (const element of container.current?.querySelectorAll<HTMLElement>('[data-answer-day]') ??
      []) {
      const id = element.dataset.answerDay!;
      const previous = rowMotion.current.get(id);
      if (dragging && !reduced) {
        previous?.animation?.pause();
        continue;
      }
      const animated =
        previous?.animation?.playState === 'running' || previous?.animation?.playState === 'paused';
      const from = animated ? element.getBoundingClientRect().height : previous?.height;
      previous?.animation?.cancel();
      const height = element.getBoundingClientRect().height;
      const animation =
        !reduced &&
        from !== undefined &&
        Math.abs(from - height) > 1 &&
        typeof element.animate === 'function'
          ? element.animate(
              [
                { height: `${from}px`, clipPath: 'inset(0 -0.75rem)' },
                { height: `${height}px`, clipPath: 'inset(0 -0.75rem)' },
              ],
              { duration: 160, easing: 'ease-out' },
            )
          : null;
      rowMotion.current.set(id, { height, animation });
    }
  }, [days, comments, dragging]);
  const dayChanges = changedDays(days);
  const timeChanges = Object.entries(times).map(([id, availability]) => ({ id, availability }));
  const timeEditorDirty =
    timeEditor !== null &&
    timeEditor.intervals !== null &&
    timeEditor.dayIds.some((id) => !sameIntervals(days[id].intervals, timeEditor.intervals!));
  const dirty =
    dayChanges.length > 0 ||
    timeChanges.length > 0 ||
    name !== (baseline?.name ?? '') ||
    timeEditorDirty;
  const maybeDays = data.days.filter(
    (day) => (dragDays?.[day.id] ?? days[day.id]).status === 'maybe',
  );
  const commonIntervals = (dayIds: string[]) => {
    const first = days[dayIds[0]]?.intervals ?? [];
    return dayIds.every((id) => sameIntervals(days[id].intervals, first)) ? first : null;
  };
  const applyTimeEditor = () => {
    if (!timeEditor || timeEditor.intervals === null || timeEditor.dayIds.length === 0) return;
    const intervals = timeEditor.intervals;
    setDays((old) => {
      const next = { ...old };
      for (const id of timeEditor.dayIds) {
        if (next[id].status === 'maybe' && !sameIntervals(next[id].intervals, intervals))
          next[id] = { ...next[id], intervals, intervalsDirty: true };
      }
      return next;
    });
    setTimeEditor(null);
  };
  useEffect(() => {
    if (!dirty) return;
    const unload = (event: BeforeUnloadEvent) => {
      if (!saved.current) {
        event.preventDefault();
        event.returnValue = '';
      }
    };
    const click = (event: MouseEvent) => {
      if (
        saved.current ||
        event.defaultPrevented ||
        event.button !== 0 ||
        event.ctrlKey ||
        event.metaKey ||
        event.shiftKey ||
        event.altKey
      )
        return;
      const anchor =
        event.target instanceof Element ? event.target.closest<HTMLAnchorElement>('a[href]') : null;
      if (!anchor || anchor.target === '_blank' || anchor.hasAttribute('download')) return;
      const url = new URL(anchor.href);
      if (url.origin !== location.origin || url.href === location.href) return;
      event.preventDefault();
      event.stopPropagation();
      setLeaving(url.href);
    };
    window.addEventListener('beforeunload', unload);
    document.addEventListener('click', click, true);
    return () => {
      window.removeEventListener('beforeunload', unload);
      document.removeEventListener('click', click, true);
    };
  }, [dirty]);
  useEffect(() => {
    const move = (event: PointerEvent) => {
      const active = gesture.current;
      if (!active || event.pointerId !== active.pointerId) return;
      const target = document
        .elementFromPoint?.(event.clientX, event.clientY)
        ?.closest<HTMLElement>('[data-day-status]');
      if (Math.hypot(event.clientX - active.x, event.clientY - active.y) > 6) active.moved = true;
      if (!target || !container.current?.contains(target)) return;
      const id = target.dataset.dayStatus;
      if (!id || !active.next[id]) return;
      if (id !== active.id) active.moved = true;
      if (!active.moved) return;
      active.dayIds.add(id);
      active.next = {
        ...active.next,
        [id]: { ...active.next[id], status: active.status, statusDirty: true },
      };
      setDays(active.next);
      event.preventDefault();
    };
    const finish = (cancelled: boolean, event?: PointerEvent) => {
      const active = gesture.current;
      if (!active || (event && event.pointerId !== active.pointerId)) return;
      let next = active.next;
      if (cancelled) next = active.original;
      else if (!active.moved && active.original[active.id].status === active.status)
        next = { ...next, [active.id]: { ...next[active.id], status: null, statusDirty: true } };
      setDays(next);
      if (!cancelled && active.moved && active.status === 'maybe' && active.dayIds.size > 1) {
        const dayIds = [...active.dayIds];
        const first = next[dayIds[0]].intervals;
        const intervals = dayIds.every((id) => sameIntervals(next[id].intervals, first))
          ? first
          : null;
        setTimeEditor({ dayIds, intervals, edited: false });
      }
      gesture.current = null;
      setDragDays(null);
    };
    const up = (event: PointerEvent) => finish(false, event),
      cancel = (event: PointerEvent) => finish(true, event),
      blur = () => finish(true);
    window.addEventListener('pointermove', move, { passive: false });
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', cancel);
    window.addEventListener('blur', blur);
    return () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', cancel);
      window.removeEventListener('blur', blur);
    };
  }, []);
  const startGesture = (
    event: ReactPointerEvent<HTMLButtonElement>,
    id: string,
    status: Exclude<Status, null>,
  ) => {
    if (event.button !== 0 || pending) return;
    event.preventDefault();
    event.currentTarget.focus();
    const next = { ...days, [id]: { ...days[id], status, statusDirty: true } };
    gesture.current = {
      pointerId: event.pointerId,
      id,
      status,
      x: event.clientX,
      y: event.clientY,
      moved: false,
      dayIds: new Set([id]),
      original: days,
      next,
    };
    setDragDays(days);
    setDays(next);
    event.currentTarget.setPointerCapture?.(event.pointerId);
  };
  const changeDay = (id: string, update: Partial<DraftDay>) =>
    setDays((old) => ({ ...old, [id]: { ...old[id], ...update } }));
  const savedTimes = useMemo(
    () => new Map(baseline?.times.map((row) => [row.id, row.availability])),
    [baseline],
  );
  const slotsByDay = useMemo(() => {
    const groups = new Map<string, DateFirstEvent['slots']>();
    for (const slot of data.slots) {
      const group = groups.get(slot.dayId);
      if (group) group.push(slot);
      else groups.set(slot.dayId, [slot]);
    }
    return groups;
  }, [data.slots]);
  const timeValue = (id: string) =>
    Object.hasOwn(times, id) ? times[id] : (savedTimes.get(id) ?? null);
  const invalidName = !name.trim() || Array.from(name.trim()).length > 100;
  const unansweredDays = data.days.filter((day) => {
    if (kind === 'days') return days[day.id].status === null;
    const slots = slotsByDay.get(day.id) ?? [];
    return day.target && slots.length > 0 && slots.every((slot) => timeValue(slot.id) === null);
  });
  const proposals = data.slots.filter(
    (slot) =>
      !savedTimes.has(slot.id) &&
      !Object.hasOwn(times, slot.id) &&
      days[slot.dayId]?.status === 'maybe' &&
      coversDayInterval(days[slot.dayId].intervals, slot.start, slot.end),
  );
  const dayCandidates =
    !scheduleDismissed && kind === 'days'
      ? (scheduleDraft?.days ?? []).filter((row) => {
          const current = days[row.id];
          return (
            current &&
            !current.statusDirty &&
            !current.intervalsDirty &&
            !current.commentDirty &&
            row.status !== null &&
            (current.status !== row.status || !sameIntervals(current.intervals, row.intervals))
          );
        })
      : [];
  const timeCandidates =
    !scheduleDismissed && kind === 'times'
      ? (scheduleDraft?.times ?? []).filter(
          (row) =>
            row.availability !== null &&
            !Object.hasOwn(times, row.id) &&
            timeValue(row.id) !== row.availability,
        )
      : [];
  const applySchedule = () => {
    setScheduleDismissed(true);
    if (dayCandidates.length) {
      setDays((old) => {
        const next = { ...old };
        for (const row of dayCandidates) {
          next[row.id] = {
            ...old[row.id],
            status: row.status,
            intervals: row.intervals,
            statusDirty: true,
            intervalsDirty: true,
          };
        }
        return next;
      });
    }
    if (timeCandidates.length) {
      setTimes((old) => ({
        ...Object.fromEntries(timeCandidates.map((row) => [row.id, row.availability])),
        ...old,
      }));
    }
  };
  const save = () =>
    startTransition(async () => {
      setError('');
      request.current ??= crypto.randomUUID();
      const target = baseline
        ? {
            participantId: baseline.id,
            revision: kind === 'days' ? baseline.dayRevision : baseline.timeRevision,
            ...(name.trim() !== baseline.name ? { name, expectedName: baseline.name } : {}),
          }
        : { requestId: request.current, name };
      try {
        const result = await saveDateFirst(
          kind === 'days'
            ? { operation: 'saveDays', token: data.event.token, ...target, changes: dayChanges }
            : { operation: 'saveTimes', token: data.event.token, ...target, changes: timeChanges },
        );
        if (!result.success) {
          setError(result.message);
          setConfirm(false);
          if (result.code === 'stale_revision' || result.code === 'stale_name') {
            if (baseline) setLatest(await getDateFirstAnswer(data.event.token, baseline.id));
          }
          return;
        }
        const value = z.object({ id: z.uuid() }).parse(result.value);
        if (!baseline) markHistoryAnswered(data.event.token);
        saved.current = true;
        router.push(
          `/event/${data.event.token}/input/complete?participant_id=${value.id}&kind=${kind}`,
        );
      } catch {
        setError(
          '保存結果を確認できませんでした。入力を保持しています。同じ内容で再試行してください。',
        );
        setConfirm(false);
      }
    });
  return (
    <div className="mx-auto max-w-xl space-y-5" data-testid="date-first-answer">
      <header className="space-y-2">
        <h2 className="section-heading">{kind === 'days' ? '日付を回答' : '時間を回答'}</h2>
        {baseline && <p className="break-words">「{baseline.name}」さんの回答を編集</p>}
      </header>
      {error && (
        <p role="alert" className="text-error">
          {error}
        </p>
      )}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          setShowValidation(true);
          if (invalidName) {
            nameInput.current?.focus();
            return;
          }
          if (kind === 'times' && data.slots.length === 0) {
            noSlots.current?.focus();
            return;
          }
          if (!accepted) {
            termsControl.current?.querySelector('input')?.focus();
            return;
          }
          if (unansweredDays.length > 0) setShowUnanswered(true);
          else setConfirm(true);
        }}
        className="space-y-6"
        noValidate
      >
        <fieldset disabled={!ready || pending} className="space-y-5">
          <label className="block space-y-2">
            <span className="text-sm font-medium">お名前</span>
            <input
              data-testid="date-first-answer-name"
              ref={nameInput}
              className="input border-base-300 h-11 w-full rounded-xl shadow-none"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
              aria-invalid={showValidation && invalidName}
              aria-describedby={showValidation && invalidName ? 'date-first-name-error' : undefined}
            />
            {showValidation && invalidName && (
              <span id="date-first-name-error" className="text-error block text-sm" role="alert">
                {!name.trim()
                  ? 'お名前を入力してください。'
                  : 'お名前は100文字以内で入力してください。'}
              </span>
            )}
          </label>
          {kind === 'days' && data.event.baseRanges.length > 0 && (
            <p className="text-sm">
              <span className="flex flex-wrap items-center gap-2 font-medium">
                <Clock3 className="text-primary" size={17} aria-hidden="true" />
                予定する時間帯
                <span className="font-semibold tabular-nums">
                  {dayIntervalText(data.event.baseRanges)}
                </span>
              </span>
              <span className="text-base-content/75 mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px]">
                {Object.values(choices).map(({ icon: Icon, legend }) => (
                  <span key={legend} className="inline-flex items-center gap-1">
                    <Icon size={15} strokeWidth={2.5} aria-hidden="true" />
                    {legend}
                  </span>
                ))}
              </span>
            </p>
          )}
          {kind === 'days' ? (
            <div ref={container} className="divide-base-300 border-base-300 divide-y border-y">
              {data.days.map((day) => {
                const draft = days[day.id];
                const displayStatus = (dragDays?.[day.id] ?? draft).status;
                return (
                  <section
                    key={day.id}
                    className="space-y-3 py-3"
                    data-answer-day={day.id}
                    data-testid={`day-answer-${day.id}`}
                  >
                    <div className="flex items-center gap-2">
                      <span className="min-w-0 flex-1 tabular-nums leading-tight">
                        <span className="text-base-content/65 block text-xs">
                          {day.date.slice(0, 4)}年
                        </span>
                        <span className="text-base font-semibold">
                          {candidateDayLabel(day.date).split('/').slice(1).join('/')}
                        </span>
                      </span>
                      <div className="bg-base-200 flex rounded-xl p-1">
                        {(['yes', 'maybe', 'no'] as const).map((status) => {
                          const { icon: Icon, label } = choices[status];
                          return (
                            <button
                              key={status}
                              type="button"
                              data-day-status={day.id}
                              data-testid={`day-${day.id}-${status}`}
                              className={`${choiceStyle(draft.status === status)} w-10 touch-none min-[370px]:w-12 sm:w-14`}
                              aria-label={`${candidateDayLabel(day.date)} ${symbol(status)} ${label}`}
                              title={label}
                              aria-pressed={draft.status === status}
                              onPointerDown={(e) => startGesture(e, day.id, status)}
                              onClick={(e) => {
                                if (e.detail !== 0) return;
                                const next = draft.status === status ? null : status;
                                changeDay(day.id, { status: next, statusDirty: true });
                              }}
                            >
                              <Icon
                                size={20}
                                strokeWidth={draft.status === status ? 2.6 : 2}
                                aria-hidden="true"
                              />
                            </button>
                          );
                        })}
                      </div>
                      <button
                        type="button"
                        className={`btn btn-ghost min-h-11 w-10 shrink-0 rounded-xl px-0 sm:w-11 ${draft.comment || comments.has(day.id) ? 'text-primary bg-primary/10' : 'text-base-content/60'}`}
                        aria-label={`${candidateDayLabel(day.date)}のコメント${draft.comment ? '（入力済み）' : ''}`}
                        aria-expanded={comments.has(day.id)}
                        title={
                          comments.has(day.id)
                            ? 'コメント欄を閉じる'
                            : draft.comment
                              ? 'コメントを編集'
                              : 'コメントを追加'
                        }
                        disabled={displayStatus === null}
                        onClick={() => {
                          if (dragging || draft.status === null) return;
                          if (!comments.has(day.id)) commentFocus.current = day.id;
                          setComments((old) => {
                            const next = new Set(old);
                            if (next.has(day.id)) next.delete(day.id);
                            else next.add(day.id);
                            return next;
                          });
                        }}
                      >
                        {draft.comment ? (
                          <MessageSquareText size={20} aria-hidden="true" />
                        ) : (
                          <MessageSquarePlus size={20} aria-hidden="true" />
                        )}
                      </button>
                    </div>
                    {displayStatus === 'maybe' && (
                      <DateFirstTimeGrid
                        id={day.id}
                        value={draft.intervals}
                        baseRanges={data.event.baseRanges}
                        readOnly={dragging}
                        onChange={(intervals) =>
                          changeDay(day.id, { intervals, intervalsDirty: true })
                        }
                      />
                    )}
                    {comments.has(day.id) && displayStatus !== null && (
                      <label className="block max-w-sm">
                        <span className="sr-only">{candidateDayLabel(day.date)}のコメント</span>
                        <textarea
                          ref={(element) => {
                            if (element && commentFocus.current === day.id) {
                              element.focus();
                              commentFocus.current = null;
                            }
                          }}
                          className="textarea h-11 w-full resize-none overflow-y-auto"
                          placeholder="例：19時以降なら参加可"
                          readOnly={dragging}
                          value={draft.comment}
                          onChange={(e) =>
                            changeDay(day.id, { comment: e.target.value, commentDirty: true })
                          }
                          rows={1}
                        />
                      </label>
                    )}
                  </section>
                );
              })}
            </div>
          ) : (
            <div className="space-y-4">
              <label className="block space-y-2">
                <span>回答する日付</span>
                <select
                  className="select w-full"
                  value={selectedDay}
                  onChange={(e) => setSelectedDay(e.target.value)}
                >
                  {data.days
                    .filter((d) => d.target)
                    .map((day) => (
                      <option key={day.id} value={day.id}>
                        {candidateDayLabel(day.date)}
                      </option>
                    ))}
                </select>
              </label>
              {selectedDay && (
                <p className="text-sm">
                  日付回答：{symbol(days[selectedDay]?.status ?? null)}
                  {days[selectedDay]?.status === 'maybe' && days[selectedDay].intervals.length > 0
                    ? `（${dayIntervalText(days[selectedDay].intervals)}）`
                    : ''}
                </p>
              )}
              {proposals.length > 0 && (
                <button
                  type="button"
                  className="btn btn-ghost"
                  onClick={() => setShowProposals(true)}
                >
                  △の時間から提案を確認
                </button>
              )}
              {(slotsByDay.get(selectedDay) ?? []).map((slot) => {
                const time = `${formatDayMinute(slot.start)}〜${formatDayMinute(slot.end)}`;
                const current = timeValue(slot.id);
                return (
                  <div key={slot.id} className="flex items-center justify-between gap-3">
                    <span className="tabular-nums">{time}</span>
                    <div className="bg-base-200 flex rounded-xl p-1">
                      {(['yes', 'no'] as const).map((status) => {
                        const value = status === 'yes';
                        const selected = current === value;
                        const { icon: Icon, symbol } = choices[status];
                        const label = value ? '参加可能' : '参加不可';
                        return (
                          <button
                            key={status}
                            type="button"
                            data-testid={`time-${slot.id}-${value}`}
                            className={`${choiceStyle(selected)} w-12 sm:w-14`}
                            aria-label={`${time} ${symbol} ${label}`}
                            title={label}
                            aria-pressed={selected}
                            onClick={() =>
                              setTimes((old) => ({ ...old, [slot.id]: selected ? null : value }))
                            }
                          >
                            <Icon size={20} strokeWidth={selected ? 2.6 : 2} aria-hidden="true" />
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
              {data.slots.length === 0 && (
                <p ref={noSlots} tabIndex={-1}>
                  時間候補はまだありません。イベント画面で候補を設定してください。
                </p>
              )}
            </div>
          )}
          <div ref={termsControl}>
            <TermsCheckbox isChecked={accepted} onChange={setAccepted} />
          </div>
          {showValidation && !accepted && (
            <p className="text-error text-sm" role="alert">
              利用規約への同意が必要です。
            </p>
          )}
          <div className="flex items-center justify-between gap-4">
            <button
              type="button"
              className="btn btn-ghost min-h-11 rounded-xl"
              disabled={dragging}
              onClick={() =>
                dirty
                  ? setLeaving(`/event/${data.event.token}`)
                  : router.push(`/event/${data.event.token}`)
              }
            >
              戻る
            </button>
            <button
              type="submit"
              data-testid="date-first-answer-review"
              className="btn btn-primary min-h-12 flex-1 rounded-xl shadow-none sm:max-w-56"
              disabled={dragging}
            >
              {pending ? '保存中…' : '回答を確認'}
              <ArrowRight size={18} aria-hidden="true" />
            </button>
          </div>
        </fieldset>
      </form>
      <ConfirmationModal
        isOpen={showUnanswered}
        title="未回答の日があります"
        description={`${unansweredDays.length}日が未回答です。このまま回答を確認しますか？`}
        confirmLabel="このまま確認"
        cancelLabel="入力に戻る"
        onCancel={() => setShowUnanswered(false)}
        onConfirm={() => {
          setShowUnanswered(false);
          setConfirm(true);
        }}
      >
        <ul className="max-h-40 space-y-1 overflow-y-auto text-sm">
          {unansweredDays.map((day) => (
            <li key={day.id}>{candidateDayLabel(day.date)}</li>
          ))}
        </ul>
      </ConfirmationModal>
      <ConfirmationModal
        isOpen={ready && dayCandidates.length + timeCandidates.length > 0}
        title="予定を取り込みますか？"
        description="候補期間に登録済みの予定があります。取り込んだ内容は保存前に確認・修正できます。"
        confirmLabel="取り込む"
        cancelLabel="取り込まずに続ける"
        onConfirm={applySchedule}
        onCancel={() => setScheduleDismissed(true)}
      />
      <ConfirmationModal
        isOpen={timeEditor !== null}
        title="△の日の参加可能時間"
        description="同じ時間を設定する日付を選んでください。"
        widthClassName="max-w-3xl motion-safe:duration-150 motion-reduce:transition-none"
        onCancel={() => setTimeEditor(null)}
        confirmAction={
          <button
            type="button"
            className="btn btn-primary"
            disabled={
              !timeEditor || timeEditor.dayIds.length === 0 || timeEditor.intervals === null
            }
            onClick={applyTimeEditor}
          >
            選択した日へ設定
          </button>
        }
      >
        {timeEditor && (
          <div className="space-y-4" data-testid="date-first-maybe-times">
            <fieldset className="space-y-2">
              <legend className="mb-2 text-sm font-medium">対象の日付</legend>
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  className="checkbox checkbox-sm"
                  checked={timeEditor.dayIds.length === maybeDays.length}
                  onChange={(event) => {
                    const dayIds = event.target.checked ? maybeDays.map((day) => day.id) : [];
                    setTimeEditor({
                      ...timeEditor,
                      dayIds,
                      intervals: timeEditor.edited ? timeEditor.intervals : commonIntervals(dayIds),
                    });
                  }}
                />
                △の全日付
              </label>
              <div className="max-h-40 space-y-2 overflow-y-auto">
                {maybeDays.map((day) => (
                  <label key={day.id} className="flex items-center gap-2 text-sm">
                    <input
                      type="checkbox"
                      className="checkbox checkbox-sm"
                      checked={timeEditor.dayIds.includes(day.id)}
                      onChange={(event) => {
                        const dayIds = event.target.checked
                          ? [...timeEditor.dayIds, day.id]
                          : timeEditor.dayIds.filter((id) => id !== day.id);
                        setTimeEditor({
                          ...timeEditor,
                          dayIds,
                          intervals: timeEditor.edited
                            ? timeEditor.intervals
                            : commonIntervals(dayIds),
                        });
                      }}
                    />
                    <span>
                      {candidateDayLabel(day.date)}
                      {days[day.id].intervals.length > 0 && (
                        <span className="text-base-content/65 ml-2">
                          {dayIntervalText(days[day.id].intervals)}
                        </span>
                      )}
                    </span>
                  </label>
                ))}
              </div>
            </fieldset>
            {timeEditor.intervals === null && (
              <p className="text-sm">日付ごとに時間が異なります。設定する時間を選んでください。</p>
            )}
            <DateFirstTimeGrid
              key={timeEditor.dayIds.join(',')}
              id="maybe-time-editor"
              value={timeEditor.intervals ?? []}
              baseRanges={data.event.baseRanges}
              disabled={timeEditor.dayIds.length === 0}
              onChange={(intervals) =>
                setTimeEditor((old) => old && { ...old, intervals, edited: true })
              }
            />
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              disabled={timeEditor.dayIds.length === 0}
              onClick={() => setTimeEditor({ ...timeEditor, intervals: [], edited: true })}
            >
              時間を指定しない
            </button>
          </div>
        )}
      </ConfirmationModal>
      <ConfirmationModal
        isOpen={confirm}
        title="回答を保存する"
        confirmLabel="この内容で保存"
        cancelLabel="入力に戻る"
        widthClassName="max-w-xl"
        isConfirming={pending}
        onCancel={() => setConfirm(false)}
        onConfirm={save}
      >
        <div className="space-y-4">
          <p className="break-words font-medium">{name.trim()}さん</p>
          <div className="max-h-[50dvh] space-y-4 overflow-y-auto pr-1">
            {kind === 'days' ? (
              dayChanges.length === 0 ? (
                <p>{baseline ? '日付の回答は変更しません。' : '日付はすべて未回答です。'}</p>
              ) : (
                <ul className="space-y-4">
                  {dayChanges.map((change) => {
                    const day = data.days.find((d) => d.id === change.id)!;
                    const draft = days[change.id];
                    const previous = baseline?.days.find((d) => d.id === change.id);
                    const removed: string[] = [];
                    if (
                      previous?.comment &&
                      (draft.status === null || (draft.commentDirty && !draft.comment))
                    )
                      removed.push('コメント');
                    if (
                      previous?.intervals.length &&
                      (draft.status !== 'maybe' ||
                        (draft.intervalsDirty && draft.intervals.length === 0))
                    )
                      removed.push('時間指定');
                    return (
                      <li key={change.id} className="space-y-1">
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                          <p className="font-medium">{candidateDayLabel(day.date)}</p>
                          <AnswerMark status={draft.status} />
                        </div>
                        {draft.status === 'maybe' && draft.intervals.length > 0 && (
                          <p className="text-sm tabular-nums">{dayIntervalText(draft.intervals)}</p>
                        )}
                        {draft.status !== null && draft.comment && (
                          <p className="text-base-content/75 whitespace-pre-wrap break-words text-sm">
                            {draft.comment}
                          </p>
                        )}
                        {removed.length > 0 && (
                          <p className="text-base-content/65 text-sm">{removed.join('・')}を削除</p>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )
            ) : timeChanges.length === 0 ? (
              <p>時間の回答は変更しません。</p>
            ) : (
              data.days.map((day) => {
                const slots = (slotsByDay.get(day.id) ?? []).filter((slot) =>
                  Object.hasOwn(times, slot.id),
                );
                if (slots.length === 0) return null;
                return (
                  <section key={day.id} className="space-y-2">
                    <h4 className="font-medium">{candidateDayLabel(day.date)}</h4>
                    <ul className="space-y-1">
                      {slots.map((slot) => (
                        <li key={slot.id} className="flex items-center gap-3 text-sm">
                          <span className="min-w-36 tabular-nums">
                            {formatDayMinute(slot.start)}〜{formatDayMinute(slot.end)}
                          </span>
                          <AnswerMark
                            status={times[slot.id] === null ? null : times[slot.id] ? 'yes' : 'no'}
                          />
                        </li>
                      ))}
                    </ul>
                  </section>
                );
              })
            )}
          </div>
        </div>
      </ConfirmationModal>
      <ConfirmationModal
        isOpen={latest !== null}
        title="他の変更が保存されています"
        confirmLabel="最新内容を踏まえて編集を続ける"
        onCancel={() => setLatest(null)}
        onConfirm={() => {
          if (!latest) return;
          if (name === baseline?.name) setName(latest.name);
          setDays((old) =>
            Object.fromEntries(
              Object.entries(old).map(([id, draft]) => {
                const current = latest.days.find((d) => d.id === id);
                return [
                  id,
                  {
                    ...draft,
                    status: draft.statusDirty ? draft.status : (current?.status ?? null),
                    comment: draft.commentDirty ? draft.comment : (current?.comment ?? ''),
                    intervals: draft.intervalsDirty ? draft.intervals : (current?.intervals ?? []),
                  },
                ];
              }),
            ),
          );
          setBaseline(latest);
          setLatest(null);
          setError('入力は保持しています。差分を確認して、もう一度保存してください。');
        }}
      >
        {latest && (
          <div className="mt-4 space-y-3">
            <p>保存済みの名前：{latest.name}</p>
            <p>以下の最新回答を確認してください。入力中の変更は保持します。</p>
            {kind === 'days'
              ? dayChanges.map((change) => {
                  const current = latest.days.find((d) => d.id === change.id);
                  return (
                    <div key={change.id}>
                      <p>
                        {candidateDayLabel(data.days.find((d) => d.id === change.id)!.date)}
                        ：保存済み {symbol(current?.status ?? null)} → 入力中{' '}
                        {symbol(days[change.id].status)}
                      </p>
                      {current?.comment && (
                        <p className="whitespace-pre-wrap break-words">
                          保存済みコメント：{current.comment}
                        </p>
                      )}
                      {current?.intervals.length ? (
                        <p>{dayIntervalText(current.intervals)}</p>
                      ) : null}
                    </div>
                  );
                })
              : timeChanges.map((change) => {
                  const value = latest.times.find((t) => t.id === change.id)?.availability ?? null;
                  const slot = data.slots.find((s) => s.id === change.id)!;
                  return (
                    <p key={change.id}>
                      {formatDayMinute(slot.start)}〜{formatDayMinute(slot.end)}：保存済み{' '}
                      {value === null ? '未回答' : value ? '○' : '×'} → 入力中{' '}
                      {change.availability === null ? '未回答' : change.availability ? '○' : '×'}
                    </p>
                  );
                })}
          </div>
        )}
      </ConfirmationModal>
      <ConfirmationModal
        isOpen={showProposals}
        title="△の時間からの提案"
        description="参加可能な時間内に全体が収まる候補だけを○にします。保存済み回答は変更しません。"
        confirmLabel="提案を入力に採用"
        onCancel={() => setShowProposals(false)}
        onConfirm={() => {
          setTimes((old) => ({
            ...old,
            ...Object.fromEntries(proposals.map((slot) => [slot.id, true])),
          }));
          setShowProposals(false);
        }}
      >
        <ul className="mt-4 space-y-2">
          {proposals.map((slot) => (
            <li key={slot.id}>
              {candidateDayLabel(data.days.find((d) => d.id === slot.dayId)!.date)}{' '}
              {formatDayMinute(slot.start)}〜{formatDayMinute(slot.end)} ○
            </li>
          ))}
        </ul>
      </ConfirmationModal>
      <ConfirmationModal
        isOpen={leaving !== null}
        title="入力を破棄して移動しますか？"
        description="まだ保存していない変更があります。"
        confirmLabel="破棄して移動"
        onCancel={() => setLeaving(null)}
        onConfirm={() => {
          if (leaving) {
            saved.current = true;
            window.location.assign(leaving);
          }
        }}
      />
    </div>
  );
}
