'use client';

import { useEffect, useState, useTransition } from 'react';
import { saveDateFirst } from '@/lib/date-first-actions';
import { type DateFirstEvent, formatDayMinute } from '@/lib/date-first-schema';
import {
  candidateDayLabel,
  dayIntervalText,
  parseDayMinute,
  type DayInterval,
} from '@/lib/date-first-ui';
import ConfirmationModal from '@/components/common/confirmation-modal';
import DateFirstDatePicker from './date-picker';
import DateFirstTimeInput from './time-input';


/** 候補の構造変更を回答保存から分け、解除される確定日時を同じ確認で提示する。 */
export function DateFirstConfiguration({ data }: { data: DateFirstEvent }) {
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);
  const [days, setDays] = useState<string[]>([]),
    [targets, setTargets] = useState(data.days.filter((d) => d.target).map((d) => d.id));
  const [dayId, setDayId] = useState(data.days.find((d) => d.target)?.id ?? data.days[0]?.id ?? '');
  const [start, setStart] = useState('10:00'),
    [end, setEnd] = useState('22:00'),
    [unit, setUnit] = useState(60);
  const [retire, setRetire] = useState<string[]>([]),
    [error, setError] = useState('');
  const [confirmation, setConfirmation] = useState<'days' | 'targets' | 'slots' | null>(null);
  const [retireOnly, setRetireOnly] = useState(false);
  const [pending, startTransition] = useTransition();
  const confirmed = data.days.some((d) => d.confirmed),
    day = data.days.find((d) => d.id === dayId);
  const lo = parseDayMinute(start),
    hi = parseDayMinute(end);
  const ranges: DayInterval[] = [];
  if (lo !== null && hi !== null && lo < hi) {
    if (unit === 0) ranges.push([lo, hi]);
    else
      for (let value = lo; value < hi; value += unit)
        ranges.push([value, Math.min(hi, value + unit)]);
  }
  const removed = data.slots.filter((s) => retire.includes(s.id)),
    unfinalized = removed.filter((s) => s.finalized);
  const previewRanges = retireOnly ? [] : ranges;
  const save = () =>
    startTransition(async () => {
      const base = { token: data.event.token, revision: data.event.revision };
      const command =
        confirmation === 'days'
          ? { operation: 'addDays' as const, ...base, days }
          : confirmation === 'targets'
            ? { operation: 'setTargets' as const, ...base, dayIds: targets }
            : {
                operation: 'configure' as const,
                ...base,
                dayId,
                ranges: previewRanges,
                retireIds: retire,
                acknowledgedIds: unfinalized.map((s) => s.id),
              };
      try {
        const result = await saveDateFirst(command);
        if (!result.success) {
          setError(result.message);
          setConfirmation(null);
          return;
        }
        window.location.reload();
      } catch {
        setError(
          '結果を取得できませんでした。入力を保持しています。保存結果を確認してから再試行してください。',
        );
        setConfirmation(null);
      }
    });
  return (
    <div className="mt-5 space-y-8" data-testid="date-first-configuration">
      {error && (
        <p className="text-error" role="alert">
          {error}
        </p>
      )}
      <fieldset disabled={!ready || pending} className="space-y-4">
        <legend className="mb-3 font-semibold">候補日を追加</legend>
        <DateFirstDatePicker
          value={days}
          onChange={setDays}
          existing={data.days.map((d) => d.date)}
        />
        <button
          type="button"
          className="btn btn-primary"
          disabled={days.length === 0}
          onClick={() => setConfirmation('days')}
        >
          追加する日付を確認
        </button>
      </fieldset>
      {!confirmed && (
        <fieldset disabled={!ready || pending} className="space-y-3">
          <legend className="mb-3 font-semibold">時間を調整する対象日</legend>
          <div className="flex flex-wrap gap-x-5 gap-y-3">
            {data.days.map((day) => (
              <label key={day.id} className="flex items-center gap-2">
                <input
                  type="checkbox"
                  className="checkbox checkbox-sm"
                  checked={targets.includes(day.id)}
                  onChange={(e) =>
                    setTargets((old) =>
                      e.target.checked ? [...old, day.id] : old.filter((id) => id !== day.id),
                    )
                  }
                />
                {candidateDayLabel(day.date)}
              </label>
            ))}
          </div>
          <button
            type="button"
            className="btn btn-ghost"
            onClick={() => setConfirmation('targets')}
          >
            対象日の変更を確認
          </button>
        </fieldset>
      )}
      <fieldset disabled={!ready || pending} className="space-y-4">
        <legend className="mb-3 font-semibold">時間候補を設定</legend>
        {confirmed && (
          <p className="text-base-content/65 text-sm">時間候補は確定済みの日付に設定します。</p>
        )}
        <label className="block space-y-2">
          <span>日付</span>
          <select
            className="select w-full"
            value={dayId}
            onChange={(e) => {
              setDayId(e.target.value);
              setRetire([]);
            }}
          >
            {data.days
              .filter((d) => !confirmed || d.confirmed)
              .map((day) => (
                <option key={day.id} value={day.id}>
                  {candidateDayLabel(day.date)}
                </option>
              ))}
          </select>
        </label>
        <div className="grid gap-3 sm:grid-cols-2">
          <DateFirstTimeInput
            label="開始"
            value={start}
            onChange={setStart}
            inputTestId="date-first-slot-start"
          />
          <DateFirstTimeInput
            label="終了"
            value={end}
            onChange={setEnd}
            inputTestId="date-first-slot-end"
          />
        </div>
        <p className="text-base-content/65 text-sm">
          翌朝までの候補は、終了の日付を「翌日」にして指定できます（翌6:00まで）。
        </p>
        <label className="block space-y-2">
          <span>候補の区切り</span>
          <select
            className="select w-full"
            value={unit}
            onChange={(e) => setUnit(Number(e.target.value))}
          >
            <option value={60}>1時間ごと</option>
            <option value={30}>30分ごと</option>
            <option value={15}>15分ごと</option>
            <option value={0}>範囲全体を1候補にする</option>
          </select>
        </label>
        {data.slots.some((s) => s.dayId === dayId) && (
          <div className="space-y-2">
            <p className="text-sm">外す候補（回答は保持します）</p>
            {data.slots
              .filter((s) => s.dayId === dayId)
              .map((slot) => (
                <label key={slot.id} className="flex items-center gap-3">
                  <input
                    className="checkbox checkbox-sm"
                    type="checkbox"
                    checked={retire.includes(slot.id)}
                    onChange={(e) =>
                      setRetire((old) =>
                        e.target.checked ? [...old, slot.id] : old.filter((id) => id !== slot.id),
                      )
                    }
                  />
                  <span>
                    {formatDayMinute(slot.start)}〜{formatDayMinute(slot.end)}
                    {slot.finalized ? '（確定済み）' : ''}
                  </span>
                </label>
              ))}
          </div>
        )}
        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            data-testid="date-first-configure-review"
            className="btn btn-primary"
            disabled={ranges.length === 0}
            onClick={() => {
              setRetireOnly(false);
              setConfirmation('slots');
            }}
          >
            時間候補の追加・変更を確認
          </button>
          {retire.length > 0 && (
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() => {
                setRetireOnly(true);
                setConfirmation('slots');
              }}
            >
              選んだ候補を外す
            </button>
          )}
        </div>
      </fieldset>
      <ConfirmationModal
        isOpen={confirmation !== null}
        title={
          confirmation === 'days'
            ? '候補日を追加'
            : confirmation === 'targets'
              ? '時間調整の対象を変更'
              : '時間候補を変更'
        }
        confirmLabel="この内容で保存"
        isConfirming={pending}
        onCancel={() => setConfirmation(null)}
        onConfirm={save}
      >
        <div className="mt-4 space-y-3">
          {confirmation === 'days' ? (
            days.map((day) => <p key={day}>{candidateDayLabel(day)}</p>)
          ) : confirmation === 'targets' ? (
            <>
              <p>対象外の日の時間回答は保持し、集計から外します。</p>
              {targets.length ? (
                targets.map((id) => (
                  <p key={id}>{candidateDayLabel(data.days.find((d) => d.id === id)!.date)}</p>
                ))
              ) : (
                <p>対象日をすべて外します。</p>
              )}
            </>
          ) : (
            <>
              <p>{day ? candidateDayLabel(day.date) : ''}</p>
              {!confirmed && !day?.target && previewRanges.length > 0 && (
                <p>この日を時間調整の対象に加えます。</p>
              )}
              {previewRanges.length > 0 && (
                <p className="break-words">追加・復帰：{dayIntervalText(previewRanges)}</p>
              )}
              {removed.length > 0 && (
                <p>候補から外す：{dayIntervalText(removed.map((s) => [s.start, s.end]))}</p>
              )}
              {unfinalized.length > 0 && (
                <p className="text-warning">
                  日時確定を解除：{dayIntervalText(unfinalized.map((s) => [s.start, s.end]))}
                  （日付の確定は維持）
                </p>
              )}
            </>
          )}
        </div>
      </ConfirmationModal>
    </div>
  );
}

