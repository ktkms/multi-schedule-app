'use client';

import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useEffect, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { saveDateFirst } from '@/lib/date-first-actions';
import { type DateFirstEvent, formatDayMinute } from '@/lib/date-first-schema';
import {
  candidateDayLabel,
  dayIntervalText,
} from '@/lib/date-first-ui';
import ConfirmationModal from '@/components/common/confirmation-modal';


/** 希望する日付・日時の集合を一括確認し、同じrevisionのまま原子的に確定する。 */
export function DateFirstFinalization({ data }: { data: DateFirstEvent }) {
  const [page, setPage] = useState(0);
  const pageSize = 7;
  const paged = data.days.length > pageSize;
  const visibleDays = data.days.slice(page * pageSize, (page + 1) * pageSize);
  const [openTimes, setOpenTimes] = useState<string[]>([]);
  const compact = data.slots.length > 12;
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);
  const router = useRouter();
  const [days, setDays] = useState(data.days.filter((d) => d.confirmed).map((d) => d.id)),
    [draftTimes, setTimes] = useState(data.slots.filter((s) => s.finalized).map((s) => s.id));
  const [confirm, setConfirm] = useState(false),
    [error, setError] = useState('');
  const [pending, startTransition] = useTransition();
  // 保存前に日付を選び直したときは、編集中の時間を復元する。
  const draft = new Set(draftTimes);
  const times = new Set(
    data.slots
      .filter((slot) => days.includes(slot.dayId) && draft.has(slot.id))
      .map((slot) => slot.id),
  );
  const removed = data.slots.filter((slot) => slot.finalized && !times.has(slot.id));
  const removalDays = new Set(removed.map((slot) => slot.dayId));
  const changedTimes = new Set(
    data.slots.filter((slot) => slot.finalized !== times.has(slot.id)).map((slot) => slot.dayId),
  );
  const changedDays = data.days.filter(
    (day) => day.confirmed !== days.includes(day.id) || changedTimes.has(day.id),
  );
  const hasRemoval = (day: DateFirstEvent['days'][number]) =>
    !days.includes(day.id) || removalDays.has(day.id);
  changedDays.sort((a, b) => Number(hasRemoval(b)) - Number(hasRemoval(a)));
  const changed = changedDays.length > 0;
  const retained = days.length - changedDays.filter((day) => days.includes(day.id)).length;
  return (
    <div className="space-y-3" data-testid="date-first-finalization">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-xl font-bold sm:text-2xl">日程を確定</h2>
        <span className="text-base-content/70 text-sm tabular-nums">
          {days.length} / {data.days.length}日選択
        </span>
      </div>
      {error && (
        <p className="text-error" role="alert">
          {error}
        </p>
      )}
      <fieldset disabled={!ready || pending} className="space-y-2">
        <legend className="sr-only">確定する日付と時間</legend>
        {paged && (
          <div className="flex items-center gap-1">
            <button
              type="button"
              className="btn btn-ghost btn-square"
              aria-label="前の候補日"
              disabled={!page}
              onClick={() => setPage(page - 1)}
            >
              <ChevronLeft size={20} />
            </button>
            <select
              aria-label="表示する候補日"
              className="select min-w-0 flex-1 px-2 text-sm"
              value={page}
              onChange={(e) => setPage(Number(e.target.value))}
            >
              {data.days.map((day, i) => {
                if (i % pageSize) return null;
                const last = data.days[Math.min(i + pageSize, data.days.length) - 1];
                return (
                  <option key={day.id} value={i / pageSize}>
                    {day.date.replaceAll('-', '/')}
                    {last !== day &&
                      '〜' +
                        last.date
                          .slice(last.date.slice(0, 4) === day.date.slice(0, 4) ? 5 : 0)
                          .replaceAll('-', '/')}
                  </option>
                );
              })}
            </select>
            <button
              type="button"
              className="btn btn-ghost btn-square"
              aria-label="次の候補日"
              disabled={(page + 1) * pageSize >= data.days.length}
              onClick={() => setPage(page + 1)}
            >
              <ChevronRight size={20} />
            </button>
          </div>
        )}
        <div className="divide-base-300 divide-y">
          {visibleDays.map((day) => {
            const selected = days.includes(day.id);
            const slots = data.slots.filter((slot) => slot.dayId === day.id);
            const saved = slots.filter((slot) => slot.finalized);
            const chosen = slots.filter((slot) => times.has(slot.id));
            const edited = slots.some((slot) => slot.finalized !== times.has(slot.id));
            const summary = (items: typeof slots) =>
              items.length
                ? dayIntervalText(items.map((slot) => [slot.start, slot.end]))
                : '時間未定';
            return (
              <section key={day.id} className="py-1">
                <div className="flex items-center gap-1">
                  <label className="flex min-h-12 min-w-0 flex-1 cursor-pointer items-center gap-2 py-2">
                    <input
                      data-testid={`finalize-day-${day.id}`}
                      className="checkbox checkbox-primary shrink-0"
                      type="checkbox"
                      checked={selected}
                      onChange={() =>
                        setDays((old) =>
                          selected ? old.filter((id) => id !== day.id) : [...old, day.id],
                        )
                      }
                    />
                    <span className="min-w-0">
                      <span className="block font-semibold">
                        {paged &&
                        visibleDays[0].date.slice(0, 4) ===
                          visibleDays[visibleDays.length - 1].date.slice(0, 4)
                          ? candidateDayLabel(day.date).split('/').slice(1).join('/')
                          : candidateDayLabel(day.date)}
                        {compact && day.confirmed && selected && !edited && (
                          <span className="text-base-content/70 ml-2 inline-block text-xs font-normal">
                            確定済み
                          </span>
                        )}
                      </span>
                      {day.confirmed && (
                        <span className="text-base-content/75 block text-sm">
                          {(!compact || !selected || edited) && '確定済み：'}
                          {summary(saved)}
                        </span>
                      )}
                      {day.confirmed && !selected && (
                        <span className="block text-sm font-semibold">解除予定</span>
                      )}
                      {selected && (!day.confirmed || edited) && (
                        <span className="text-primary block text-sm font-medium">
                          {day.confirmed && '変更後：'}
                          {summary(chosen)}
                        </span>
                      )}
                    </span>
                  </label>
                  {selected && slots.length > 0 && compact && (
                    <button
                      type="button"
                      className="btn btn-ghost text-primary min-h-11 shrink-0 px-2 text-sm"
                      aria-label={
                        candidateDayLabel(day.date) +
                        (openTimes.includes(day.id) ? 'の時間候補を閉じる' : 'の時間を選択・変更')
                      }
                      aria-expanded={openTimes.includes(day.id)}
                      onClick={() =>
                        setOpenTimes((old) =>
                          old.includes(day.id)
                            ? old.filter((id) => id !== day.id)
                            : [...old, day.id],
                        )
                      }
                    >
                      {openTimes.includes(day.id)
                        ? '閉じる'
                        : chosen.length
                          ? '時間変更'
                          : '時間設定'}
                    </button>
                  )}
                </div>
                {selected && slots.length > 0 && (!compact || openTimes.includes(day.id)) && (
                  <fieldset className="mb-3 ml-9">
                    <legend className="sr-only">
                      {candidateDayLabel(day.date)}の時間（任意・複数可）
                    </legend>
                    <div className="grid gap-2 sm:grid-cols-2">
                      {slots.map((slot) => (
                        <label
                          key={slot.id}
                          className="border-base-300 has-checked:border-primary has-checked:bg-primary/10 flex cursor-pointer items-center gap-2 rounded-lg border px-2 py-1.5"
                        >
                          <input
                            data-testid={`finalize-time-${slot.id}`}
                            className="checkbox checkbox-sm checkbox-primary shrink-0"
                            type="checkbox"
                            checked={times.has(slot.id)}
                            onChange={() =>
                              setTimes((old) =>
                                old.includes(slot.id)
                                  ? old.filter((id) => id !== slot.id)
                                  : [...old, slot.id],
                              )
                            }
                          />
                          <span className="text-sm tabular-nums">
                            {formatDayMinute(slot.start)}〜{formatDayMinute(slot.end)}
                            <span className="text-base-content/75 block text-xs">
                              ○{slot.yes}・×{slot.no}・未回答{slot.unanswered}
                            </span>
                          </span>
                        </label>
                      ))}
                    </div>
                  </fieldset>
                )}
              </section>
            );
          })}
        </div>
        <div className="bg-base-100 sticky bottom-0 z-10 flex items-center justify-between gap-2 py-3">
          <a className="btn btn-ghost" href={`/event/${data.event.token}`}>
            戻る
          </a>
          <button
            className="btn btn-primary"
            type="button"
            disabled={!changed}
            data-testid="date-first-finalize-review"
            onClick={() => setConfirm(true)}
          >
            {changed && !days.length ? '解除内容を確認' : '確定内容を確認'}
          </button>
        </div>
      </fieldset>
      <ConfirmationModal
        isOpen={confirm}
        title="確定内容を保存"
        confirmLabel={days.length ? 'この内容で確定' : 'すべて解除'}
        isConfirming={pending}
        onCancel={() => setConfirm(false)}
        onConfirm={() =>
          startTransition(async () => {
            try {
              const result = await saveDateFirst({
                operation: 'finalize',
                token: data.event.token,
                revision: data.event.revision,
                dayIds: days,
                timeIds: [...times],
                acknowledgedIds: removed.map((s) => s.id),
              });
              if (!result.success) {
                setError(result.message);
                setConfirm(false);
                return;
              }
              router.push(`/event/${data.event.token}`);
            } catch {
              setError('結果を確認できませんでした。選択内容は保持しています。');
              setConfirm(false);
            }
          })
        }
      >
        <div
          className="mt-4 max-h-[45dvh] space-y-3 overflow-y-auto pr-1"
          tabIndex={0}
          role="region"
          aria-label="確定・解除する日程"
        >
          {days.length === 0 && <p className="font-semibold">すべての日程を解除</p>}
          {changedDays.map((day) => {
            const selected = days.includes(day.id);
            const slots = data.slots.filter((slot) => slot.dayId === day.id);
            const chosen = slots.filter((slot) => times.has(slot.id));
            const cleared = slots.filter((slot) => slot.finalized && !times.has(slot.id));
            return (
              <section key={day.id} className="space-y-1">
                <h4 className="font-semibold">{candidateDayLabel(day.date)}</h4>
                {!selected && <p className="text-sm font-medium">日付の確定を解除</p>}
                {cleared.length > 0 && (
                  <p className="text-base-content/75 text-sm">
                    <span className={selected ? 'block' : 'sr-only'}>日時の確定を解除</span>
                    {cleared.map((slot) => (
                      <s key={slot.id} className="mr-2 inline-block tabular-nums">
                        {formatDayMinute(slot.start)}〜{formatDayMinute(slot.end)}
                      </s>
                    ))}
                  </p>
                )}
                {selected && (
                  <p className="text-primary text-sm font-medium">
                    {day.confirmed ? '変更後' : '新規確定'}　
                    {chosen.length
                      ? dayIntervalText(chosen.map((slot) => [slot.start, slot.end]))
                      : '時間未定'}
                  </p>
                )}
              </section>
            );
          })}
          {retained > 0 && <p className="text-base-content/70 text-sm">変更なし　{retained}日</p>}
        </div>
      </ConfirmationModal>
    </div>
  );
}
