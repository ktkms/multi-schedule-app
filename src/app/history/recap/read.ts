'use server';
import { getAuthSession } from '@/lib/auth';
import { createSupabaseAdmin } from '@/lib/supabase';
import { recapPeriod, japanDate, type Entry } from './model';

/** 履歴画面の表示件数にかかわらず、本人の対象年の記録だけを取得する。 */
export async function readRecap() {
  const user = (await getAuthSession())?.user?.id;
  if (!user) throw new Error('ログインが必要です');
  const { year } = recapPeriod(new Date());
  const db = createSupabaseAdmin();
  async function read(made: boolean, user: string) {
    const entries: Entry[] = [];
    const step = 200;
    for (let offset = 0; ; offset += step) {
      const query = made
        ? db
            .from('event_access_histories')
            .select('events!inner(id,title,created_at,participants(count))')
            .eq('is_created_by_me', true)
        : db
            .from('user_event_links')
            .select('events!inner(id,title,created_at)')
            .not('participant_id', 'is', null);
      const { data, error } = await query
        .eq('user_id', user)
        .gte('events.created_at', year + '-01-01T00:00:00+09:00')
        .lt('events.created_at', year + 1 + '-01-01T00:00:00+09:00')
        .order('id')
        .range(offset, offset + step - 1);
      if (error) throw new Error('振り返りを取得できませんでした');
      for (const { events: e } of data) {
        const counts = 'participants' in e ? e.participants : undefined;
        entries.push({
          id: e.id,
          title: e.title,
          date: japanDate(new Date(e.created_at)),
          made,
          answered: !made,
          responses: Array.isArray(counts) ? counts[0]?.count : undefined,
        });
      }
      if (data.length < step) return entries;
    }
  }
  const [created, answered] = await Promise.all([read(true, user), read(false, user)]);
  return { year, entries: created.concat(answered) };
}
