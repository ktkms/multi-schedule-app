import { combine, plan, japanDate, fromHistory, type Entry } from '../model';
const e: Entry = {
  id: 'private-token',
  date: '2026-01-04',
  title: '秘密の会議',
  made: true,
  answered: false,
  responses: 5,
};
test('同一イベントの作成・回答・再回答は総数で一度だけ数え', () => {
  const reply = { ...e, made: false, answered: true, responses: undefined };
  const items = combine([e, reply, reply, { ...e, id: 'past', date: '2025-12-31' }], 2026);
  const movie = plan(items, 2026, new Set());
  expect(movie.events).toHaveLength(1);
  expect(movie).toMatchObject({ made: 1, answered: 1, total: 5 });
  expect(movie.events[0]).toMatchObject({ date: e.date, title: e.title });

  expect(JSON.stringify(movie)).not.toContain(e.id);
  expect(items[0].title).toBe(e.title);
});
test('閲覧のみを除外し、日本時間の年を判定する', () => {
  const createdAt = '2025-12-31T15:00:00Z';
  expect(japanDate(new Date(createdAt))).toBe('2026-01-01');
  const h = { createdAt, title: '閲覧', id: '1', isCreatedByMe: false };
  expect(combine(fromHistory([h, { ...h, id: '2', answeredByMe: true }]), 2026)).toHaveLength(1);
});
test.each([1, 3, 5, 30, 180, 201])('%i件の回答がすべて表示され、幹事の実績は出ない', (n) => {
  const events = Array.from({ length: n }, (_, i) => ({
    ...e,
    id: String(i),
    answered: true,
    made: false,
  }));
  const m = plan(events, 2026, new Set());
  expect(
    m.scenes
      .filter((s) => s.kind === 'list')
      .flatMap((s) => m.events.slice(s.offset, s.offset + m.size)),
  ).toEqual(m.events);
  expect(m.scenes.some((s) => s.kind === 'responses' || s.kind === 'roles')).toBe(false);
  expect(m.events).toHaveLength(n);
});

test('除外したイベントは月別件数・作成数・回答数・ハイライト・動画の尺に含めない', () => {
  const kept = Array.from({ length: 4 }, (_, i) => ({
    ...e,
    id: String(i),
    title: '公開' + i,
    date: '2026-02-05',
    made: false,
    answered: true,
    responses: undefined,
  }));
  const entries = [e, ...kept];
  const movie = plan(entries, 2026, new Set([e.id]));
  expect(movie).toEqual(plan(kept, 2026, new Set()));
  expect(movie).toMatchObject({ made: 0, answered: 4, total: 0 });
  expect(movie.months.slice(0, 2)).toEqual([0, 4]);
  expect(JSON.stringify(movie)).not.toContain(e.title);
  expect(plan(entries, 2026, new Set()).events[0].title).toBe(e.title);
});
