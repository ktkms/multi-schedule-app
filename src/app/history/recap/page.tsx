'use client';
import { useSession } from 'next-auth/react';
import styles from './special.module.css';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { getEventHistory } from '@/lib/utils';
import { combine, fromHistory, recapPeriod, type Entry } from './model';
import { readRecap } from './read';
import Player from './player';
import { Special } from './special';
import { Preparing } from './stage';

export default function RecapPage() {
  const { data, status } = useSession();
  return (
    <Special>
      {status === 'loading' ? (
        <Preparing />
      ) : (
        <Recap key={data?.user?.id ?? status} signed={status === 'authenticated'} />
      )}
    </Special>
  );
}

function Recap({ signed }: { signed: boolean }) {
  const [result, setResult] = useState<{ entries: Entry[]; year: number } | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const { entries, year } = signed
          ? await readRecap()
          : {
              entries: fromHistory(getEventHistory()),
              year: recapPeriod(new Date()).year,
            };
        if (active) setResult({ entries: combine(entries, year), year });
      } catch {
        if (active) setFailed(true);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, [signed]);
  if (!failed && !result) return <Preparing />;
  if (result?.entries.length) return <Player {...result} />;
  return (
    <div className={styles.empty}>
      <h1 className="text-2xl font-bold">あなたの一年。</h1>
      <strong>{result?.year ?? recapPeriod(new Date()).year}</strong>
      <p role="status">
        {failed
          ? '履歴を取得できませんでした。'
          : signed
            ? '対象年の作成・回答履歴はまだありません。'
            : 'この端末に対象年の作成・回答履歴はありません。'}
      </p>
      <Link className={'btn ' + styles.action} href="/history">
        イベント履歴へ
      </Link>
    </div>
  );
}
