import Link from 'next/link';
import type { Metadata } from 'next';
import { ArrowRight } from 'lucide-react';
import Breadcrumbs from '@/components/layout/Breadcrumbs';
import { BRAND_OG_IMAGE } from '@/lib/og-metadata';
import siteConfig from '@/lib/site-config';
import {
  PRODUCT_UPDATES,
  RECENT_UPDATES_VISIBLE_COUNT,
  formatUpdateDate,
  getUpdateCategoryLabel,
  type UpdateItem,
} from '@/lib/updates';

export const metadata: Metadata = {
  title: `更新履歴 | ${siteConfig.name.full}`,
  description: `${siteConfig.name.full}の新機能や主な改善の更新履歴を新しい順にまとめています。`,
  openGraph: {
    title: `更新履歴 | ${siteConfig.name.full}`,
    description: `${siteConfig.name.full}の新機能や主な改善の更新履歴を新しい順にまとめています。`,
    url: new URL('/updates', siteConfig.url).href,
    images: [BRAND_OG_IMAGE],
  },
};

function UpdateEntry({
  item,
  isLatest = false,
}: {
  readonly item: UpdateItem;
  readonly isLatest?: boolean;
}) {
  return (
    <li
      id={item.id}
      className="border-base-300 grid scroll-mt-24 gap-3 border-b py-7 first:pt-5 last:border-b-0 md:grid-cols-[12rem_1fr] md:gap-8"
    >
      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5 md:flex-col md:items-start md:pt-0.5">
        <time
          dateTime={item.date}
          className={
            isLatest
              ? 'text-base-content text-sm font-semibold'
              : 'text-base-content/70 text-sm font-medium'
          }
        >
          {formatUpdateDate(item.date)}
        </time>
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span
            className={
              item.category === 'feature'
                ? 'border-primary/35 bg-primary/10 text-primary rounded border px-2 py-0.5 font-medium'
                : 'border-base-300 bg-base-200/70 text-base-content/80 rounded border px-2 py-0.5 font-medium'
            }
          >
            {getUpdateCategoryLabel(item.category)}
          </span>
          <span className="text-base-content/60">{item.audiences.join(' / ')}</span>
        </div>
      </div>

      <div className="max-w-2xl">
        <h2
          className={
            isLatest
              ? 'text-base-content text-xl font-semibold leading-snug sm:text-2xl'
              : 'text-base-content text-lg font-semibold leading-snug'
          }
        >
          {item.title}
        </h2>
        <p className="text-base-content/75 mt-2 text-sm leading-7">{item.summary}</p>

        {item.highlights && item.highlights.length > 0 && (
          <ul className="text-base-content/80 mt-3 list-disc space-y-1 pl-5 text-sm leading-6">
            {item.highlights.map((highlight) => (
              <li key={highlight}>{highlight}</li>
            ))}
          </ul>
        )}

        {item.image && (
          <figure className="mt-4">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={item.image.src}
              alt={item.image.alt}
              className="border-base-300 w-full rounded-lg border"
              loading="lazy"
            />
          </figure>
        )}

        {(item.action || item.secondaryAction) && (
          <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2">
            {item.action && (
              <Link
                href={item.action.href}
                className="text-primary inline-flex items-center gap-1 text-sm font-medium underline-offset-4 hover:underline"
              >
                {item.action.label}
                <ArrowRight className="h-4 w-4" aria-hidden />
              </Link>
            )}
            {item.secondaryAction && (
              <Link
                href={item.secondaryAction.href}
                className="text-base-content/75 hover:text-primary inline-flex items-center gap-1 text-sm underline-offset-4 hover:underline"
              >
                {item.secondaryAction.label}
                <ArrowRight className="h-4 w-4" aria-hidden />
              </Link>
            )}
          </div>
        )}
      </div>
    </li>
  );
}

export default function UpdatesPage() {
  const recentUpdates = PRODUCT_UPDATES.slice(0, RECENT_UPDATES_VISIBLE_COUNT);
  const olderUpdates = PRODUCT_UPDATES.slice(RECENT_UPDATES_VISIBLE_COUNT);

  return (
    <div className="app-page">
      <Breadcrumbs items={[{ label: '更新履歴' }]} />

      <header className="page-header border-base-300 border-b pb-5">
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
          <h1 className="page-title">更新履歴</h1>
          <Link
            href="/features"
            className="text-primary inline-flex shrink-0 items-center gap-1 text-sm font-medium underline-offset-4 hover:underline"
          >
            機能一覧・MCPガイド
            <ArrowRight className="h-4 w-4" aria-hidden />
          </Link>
        </div>

        <nav aria-label="目次" className="mt-5">
          <ul className="grid gap-x-8 gap-y-2.5 sm:grid-cols-2">
            {recentUpdates.map((item) => (
              <li key={item.id} className="text-sm">
                <a
                  href={`#${item.id}`}
                  className="text-base-content hover:text-primary font-medium underline-offset-4 hover:underline"
                >
                  {item.navLabel}
                </a>
                <p className="text-base-content/65 mt-0.5 text-xs leading-5">
                  {item.navDescription}
                </p>
              </li>
            ))}
            {olderUpdates.length > 0 && (
              <li className="text-sm">
                <a
                  href="#older-updates"
                  className="text-base-content/80 hover:text-primary font-medium underline-offset-4 hover:underline"
                >
                  過去の更新履歴（{olderUpdates.length}件）
                </a>
                <p className="text-base-content/65 mt-0.5 text-xs leading-5">
                  スマホ入力刷新・デザイン統一などの履歴
                </p>
              </li>
            )}
          </ul>
        </nav>
      </header>

      <section aria-label="最新の更新履歴一覧">
        <ol>
          {recentUpdates.map((item, index) => (
            <UpdateEntry key={item.id} item={item} isLatest={index === 0} />
          ))}
        </ol>

        {olderUpdates.length > 0 && (
          <details
            id="older-updates"
            className="border-base-300 mt-4 scroll-mt-24 rounded-lg border px-4 py-3 sm:px-5"
          >
            <summary className="text-base-content cursor-pointer list-none text-sm font-medium">
              過去の更新履歴（{olderUpdates.length}件）
            </summary>
            <ol className="border-base-300 mt-3 border-t pt-2">
              {olderUpdates.map((item) => (
                <UpdateEntry key={item.id} item={item} />
              ))}
            </ol>
          </details>
        )}
      </section>

      <section className="border-base-300 mt-10 flex flex-wrap items-center justify-between gap-4 border-t pt-6">
        <p className="text-base-content text-base font-semibold">機能全体や使い方をまとめて見る</p>
        <div className="flex flex-wrap gap-3">
          <Link href="/features" className="btn btn-outline btn-sm sm:btn-md">
            機能一覧
          </Link>
          <Link href="/create" className="btn btn-primary btn-sm sm:btn-md">
            日程調整を作成
          </Link>
        </div>
      </section>
    </div>
  );
}
