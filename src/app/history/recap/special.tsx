import type { ReactNode } from 'react';
import type { Movie } from './model';
import styles from './special.module.css';

export function Special({ children }: { children: ReactNode }) {
  return (
    <div className={styles.stage}>
      <svg
        className={styles.art}
        aria-hidden="true"
        viewBox="0 0 1440 850"
        preserveAspectRatio="xMidYMid slice"
      >
        <path
          d="M-160 670Q320 1020 880 641T1640 112"
          fill="none"
          stroke="#543bd1"
          strokeWidth="260"
        />
        <g fill="none" stroke="#b8afff" strokeOpacity=".45" strokeWidth="1.5">
          <path d="M-70 150C460 438 1040 -212 1530 195" />
          <path d="M-70 125C460 413 1040 -237 1530 170" />
          <path d="M-80 520C320 1070 1190 300 1550 735" />
          <path d="M-80 547C320 1097 1190 327 1550 762" />
        </g>
        <defs>
          <path
            id="year-star"
            d="M0 -46 14 -17 46 -14 22 9 28 42 0 26 -30 42 -23 9 -46 -14 -14 -17Z"
          />
        </defs>
        <use
          href="#year-star"
          transform="translate(198 221) rotate(-17) scale(.88)"
          fill="#ffc1dc"
        />
        <use
          href="#year-star"
          transform="translate(392 198) rotate(18) scale(.33)"
          fill="#dcff72"
        />
        <use
          href="#year-star"
          transform="translate(1265 70) rotate(17) scale(1.3)"
          fill="#b4e7ff"
        />
        <use
          href="#year-star"
          transform="translate(1140 640) rotate(-17) scale(.48)"
          fill="#ffb58b"
        />
        <use href="#year-star" transform="translate(1337 671) rotate(23)" fill="#ffc1dc" />
        <use
          href="#year-star"
          transform="translate(323 705) rotate(-14) scale(1.24)"
          fill="#ffb58b"
        />
        <use href="#year-star" transform="translate(56 650) rotate(10) scale(.44)" fill="#b4e7ff" />
      </svg>
      {children}
    </div>
  );
}

export function Feature({
  movie,
  children,
  editing,
  editor,
}: {
  movie?: Movie;
  children: ReactNode;
  editing?: boolean;
  editor?: ReactNode;
}) {
  const peak = movie ? Math.max(...movie.months) : 0;
  return (
    <div
      className={editing ? 'mx-auto grid w-full max-w-4xl gap-8 md:grid-cols-2' : styles.feature}
    >
      <h1 className={editing ? 'sr-only' : styles.title}>
        あなたの<em>一年。</em>
      </h1>
      <div className={editing ? 'hidden md:block' : 'min-w-0'}>{children}</div>
      {editor}
      {!editing && movie && (
        <section className={styles.record} aria-label={movie.year + '年の記録'}>
          <h2 className="text-base font-bold">関わったイベント</h2>
          <p className="mb-3 text-xl font-bold">
            <strong>{movie.events.length.toLocaleString('ja-JP')}</strong> 件
          </p>
          <p className="flex gap-5 text-sm font-bold">
            <span>作成 {movie.made}件</span>
            <span>回答 {movie.answered}件</span>
          </p>
          <ol className={styles.chart} aria-label="月別イベント数">
            {movie.months.map((v, i) => (
              <li key={i} title={i + 1 + '月 ' + v + '件'} aria-label={i + 1 + '月 ' + v + '件'}>
                <span
                  style={{
                    height: Math.max(3, (70 * v) / peak),
                    backgroundColor: v === peak ? '#dcff72' : v ? '#b4e7ff' : '#a596ee',
                  }}
                />
                {i + 1}
              </li>
            ))}
          </ol>
          <p className="mt-2 text-right text-xs">月別のイベント数</p>
        </section>
      )}
    </div>
  );
}
