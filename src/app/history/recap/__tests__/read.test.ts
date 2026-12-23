import { getAuthSession } from '@/lib/auth';
import { createSupabaseAdmin } from '@/lib/supabase';
import { readRecap } from '../read';
import { combine, recapPeriod } from '../model';
jest.mock('@/lib/auth', () => ({ getAuthSession: jest.fn() }));
jest.mock('@/lib/supabase', () => ({ createSupabaseAdmin: jest.fn() }));

test('認証がない場合はDBを読まない', async () => {
  (getAuthSession as jest.Mock).mockResolvedValue(null);
  await expect(readRecap()).rejects.toThrow();
  expect(createSupabaseAdmin).not.toHaveBeenCalled();
});
test('本人の記録だけをページ単位で読み、30件以降の作成履歴と回答も集計できる', async () => {
  (getAuthSession as jest.Mock).mockResolvedValue({ user: { id: 'me' } });
  const { year } = recapPeriod(new Date());
  const row = (id: number) => ({
    events: {
      id: String(id),
      title: 'イベント',
      created_at: year + '-02-14T23:00:00Z',
      participants: [{ count: 7 }],
    },
  });
  function query(rows: ReturnType<typeof row>[]) {
    const chain = () => jest.fn().mockReturnThis();
    return {
      select: chain(),
      eq: chain(),
      not: chain(),
      gte: chain(),
      lt: chain(),
      order: chain(),
      range: jest.fn(async (a: number, b: number) => ({ data: rows.slice(a, b + 1) })),
    };
  }
  const created = query(Array.from({ length: 201 }, (_, i) => row(i))),
    answered = query([row(200), row(201)]);
  (createSupabaseAdmin as jest.Mock).mockReturnValue({
    from: (t: string) => (t === 'event_access_histories' ? created : answered),
  });
  const result = await readRecap();
  for (const q of [created, answered]) expect(q.eq).toHaveBeenCalledWith('user_id', 'me');
  expect(created.eq).toHaveBeenCalledWith('is_created_by_me', true);
  expect(answered.not).toHaveBeenCalledWith('participant_id', 'is', null);
  expect(created.range).toHaveBeenCalledTimes(2);
  const events = combine(result.entries, year);
  expect(events).toHaveLength(202);
  expect(events[200]).toMatchObject({
    made: true,
    answered: true,
    responses: 7,
    date: year + '-02-15',
  });
});
