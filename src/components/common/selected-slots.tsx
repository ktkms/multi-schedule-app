import { format } from 'date-fns';
import { ja } from 'date-fns/locale';
import type { TimeSlot } from '@/lib/utils';

/** 選択した枠を日付ごとに並べ、件数が多い場合も送信操作を画面の近くに保つ。 */
export default function SelectedSlots({ slots }: { slots: TimeSlot[] }) {
  if (!slots.length) return null;
  const sorted = [...slots].sort(
    (a, b) => a.date.getTime() - b.date.getTime() || a.startTime.localeCompare(b.startTime),
  );

  const groups = new Map<string, string[]>();
  for (const { date, startTime, endTime } of sorted) {
    const label = format(date, 'yyyy/MM/dd（EEE）', { locale: ja });
    if (!groups.has(label)) groups.set(label, []);
    groups.get(label)!.push(`${startTime}〜${endTime}`);
  }
  const list = (
    <dl
      aria-label="選択した日時"
      tabIndex={slots.length > 1 ? 0 : undefined}
      className="mt-2 max-h-[min(40dvh,20rem)] space-y-2 overflow-y-auto pr-1 tabular-nums"
    >
      {Array.from(groups, ([label, ranges]) => (
        <div key={label}>
          <dt className="font-medium">{label}</dt>
          <dd className="flex flex-wrap gap-x-4 gap-y-1">
            {ranges.map((range) => (
              <span className="whitespace-nowrap" key={range}>
                {range}
              </span>
            ))}
          </dd>
        </div>
      ))}
    </dl>
  );
  if (slots.length === 1) return list;
  const first = sorted[0].date;
  const last = sorted[sorted.length - 1].date;
  return (
    <details>
      <summary className="text-primary min-h-11 cursor-pointer py-2 text-sm font-medium">
        {groups.size}日分の詳細
        <span className="text-base-content/70 ml-2 inline-block text-xs font-normal tabular-nums">
          {format(first, 'yyyy/M/d')}
          {groups.size > 1 &&
            '〜' + format(last, first.getFullYear() === last.getFullYear() ? 'M/d' : 'yyyy/M/d')}
        </span>
      </summary>
      {list}
    </details>
  );
}
