/**
 * Supabase PostgREST クエリのページネーション取得ユーティリティ
 */

export interface SupabaseQueryResult<T> {
  data: T[] | null;
  error: unknown;
}

/** PostgREST ビルダーとテストモックの双方に構造的適合するクエリインターフェース。 */
export interface SupabaseQueryInterface<TQuery = unknown> {
  order(column: string, options?: { ascending?: boolean }): SupabaseQueryInterface<TQuery>;
  range(
    from: number,
    to: number,
  ): PromiseLike<{ data: unknown; error: unknown }> | { data: unknown; error: unknown };
}

/**
 * Supabaseのクエリを使って、ページネーション処理を行いながら全てのデータを取得する。
 */
export async function fetchAllPaginated<T>(
  query: SupabaseQueryInterface,
  pageSize = 1000,
): Promise<T[]> {
  return fetchAllPaginatedWithOrder<T>(query, 'created_at', { ascending: false }, pageSize);
}

/**
 * 指定したフィールドで並べ替えたデータをページネーション処理しながら全て取得する。
 * 同値の行は一意なidの昇順で並べ、ページ境界での重複取得・取得漏れを防ぐ。
 * 取得中の追加・削除・並べ替え対象の更新に対するスナップショットは保証しない。
 */
export async function fetchAllPaginatedWithOrder<T>(
  query: SupabaseQueryInterface,
  orderField: string,
  options: { ascending: boolean } = { ascending: true },
  pageSize = 1000,
): Promise<T[]> {
  // orderはクエリを変更してソート条件を追記するため、ページごとに繰り返さない。
  let orderedQuery = query.order(orderField, options);
  if (orderField !== 'id') {
    orderedQuery = orderedQuery.order('id', { ascending: true });
  }

  let allData: T[] = [];
  let page = 0;
  let hasMoreData = true;

  while (hasMoreData) {
    const result = (await orderedQuery.range(
      page * pageSize,
      (page + 1) * pageSize - 1,
    )) as SupabaseQueryResult<T>;

    const { data, error } = result;

    if (error) {
      console.error('データ取得エラー:', error);
      throw error;
    }

    if (!data || data.length === 0) {
      hasMoreData = false;
    } else {
      allData = [...allData, ...data];

      if (data.length < pageSize) {
        hasMoreData = false;
      } else {
        page++;
      }
    }
  }

  return allData;
}
