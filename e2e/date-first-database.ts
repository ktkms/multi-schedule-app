/** DBに直接接続するテストは、ローカルの使い捨てDBを指定したときだけ実行する。 */
export function dateFirstTestDatabaseUrl() {
  const url = URL.parse(process.env.SUPABASE_DB_URL ?? '');
  if (
    !url ||
    !['postgres:', 'postgresql:'].includes(url.protocol) ||
    !['localhost', '127.0.0.1'].includes(url.hostname) ||
    url.pathname !== '/daysynth_date_first_review' ||
    url.search
  )
    return null;
  return url.href;
}
