import type { EventHistoryItem } from '@/lib/utils';
export type Entry = {
  id: string;
  title: string;
  date: string;
  made: boolean;
  answered: boolean;
  responses?: number;
};
export type Movie = {
  year: number;
  events: Omit<Entry, 'id'>[];
  made: number;
  answered: number;
  total: number;
  months: number[];
  scenes: {
    kind: 'intro' | 'count' | 'list' | 'chart' | 'memory' | 'roles' | 'responses' | 'end';
    start: number;
    length: number;
    offset: number;
  }[];
  size: number;
  duration: number;
};

export function japanDate(value: Date) {
  return new Date(value.getTime() + 9 * 3600000).toISOString().slice(0, 10);
}

// 年末年始は日本時間の12月から翌年1月まで同じ一年を振り返る。
export function recapPeriod(now: Date) {
  const [year, month] = japanDate(now).split('-').map(Number);
  return { year: month === 1 ? year - 1 : year, featured: month === 12 || month === 1 };
}

export function fromHistory(history: EventHistoryItem[]): Entry[] {
  return history
    .filter(
      (h) =>
        typeof h.id === 'string' &&
        typeof h.title === 'string' &&
        Number.isFinite(Date.parse(h.createdAt)),
    )
    .map((h) => ({
      id: h.id,
      title: h.title,
      date: japanDate(new Date(h.createdAt)),
      made: h.isCreatedByMe,
      answered: !!h.answeredByMe,
    }));
}

export function combine(entries: Entry[], year: number) {
  const map = new Map<string, Entry>();
  for (const e of entries) {
    if (!e.id || !e.date.startsWith(year + '-') || !(e.made || e.answered)) continue;
    const prev = map.get(e.id);
    map.set(e.id, {
      ...e,
      made: e.made || !!prev?.made,
      answered: e.answered || !!prev?.answered,
      responses: e.responses ?? prev?.responses,
    });
  }
  return [...map.values()].sort((a, b) => a.date.localeCompare(b.date));
}

/** 書き出し側には識別子と匿名化前のタイトルを渡さない。 */
export function plan(entries: Entry[], year: number, masked: ReadonlySet<string>): Movie {
  const events = entries.map(({ id, title, ...entry }, i) => ({
    ...entry,
    title: masked.has(id) ? 'イベント ' + String(i + 1).padStart(2, '0') : title,
  }));
  const n = events.length,
    made = events.filter((e) => e.made).length,
    answered = events.filter((e) => e.answered).length;
  const owned = events.filter((e) => e.made);
  const total = owned.every((e) => e.responses != null)
    ? owned.reduce((s, e) => s + (e.responses ?? 0), 0)
    : 0;
  const months = Array<number>(12).fill(0);
  for (const e of events) months[Number(e.date.slice(5, 7)) - 1]++;
  const size = n <= 4 ? 1 : n <= 24 ? 4 : n <= 60 ? 6 : 8;
  const scenes: Movie['scenes'] = [];
  let duration = 0;
  function add(kind: Movie['scenes'][number]['kind'], length: number, offset = 0) {
    scenes.push({ kind, length, start: duration, offset });
    duration += length;
  }
  add('intro', 1.5);
  add('count', 1);
  for (let i = 0; i < n; i += size) add('list', 1, i);
  if (n >= 5) {
    add('chart', 1.5);
    add('memory', 2);
  }
  if (made && answered) add('roles', 2);
  if (total) add('responses', 2);
  add('end', 2.5);
  return { year, events, made, answered, total, months, scenes, size, duration };
}
