import Link from 'next/link';
import type { Metadata } from 'next';
import { ArrowRight, Check, Info, ShieldAlert } from 'lucide-react';
import Breadcrumbs from '@/components/layout/Breadcrumbs';
import FeatureDiagram from '@/components/features/feature-diagrams';
import PromptCopyButton from '@/components/features/prompt-copy-button';
import {
  FEATURE_GROUPS,
  MCP_CAPABILITIES,
  MCP_ENDPOINT_URL,
  MCP_LIMITATIONS,
  MCP_NAV_DESCRIPTION,
  MCP_PROMPT_EXAMPLES,
  MCP_SETUP_STEPS,
  type FeatureGroup,
} from '@/lib/features';
import { BRAND_OG_IMAGE } from '@/lib/og-metadata';
import siteConfig from '@/lib/site-config';

export const metadata: Metadata = {
  title: `機能一覧 | ${siteConfig.name.full}`,
  description: `${siteConfig.name.full}の日程調整機能（日付先行・日時先行）、集計・確定・カレンダー連携、外部AI連携（MCP）の接続手順とプロンプト例をまとめています。`,
  openGraph: {
    title: `機能一覧 | ${siteConfig.name.full}`,
    description: `${siteConfig.name.full}の主な機能と外部AI連携（MCP）の使い方・プロンプト例をまとめています。`,
    url: new URL('/features', siteConfig.url).href,
    images: [BRAND_OG_IMAGE],
  },
};

function FeatureSection({ group }: { readonly group: FeatureGroup }) {
  if (group.diagram) {
    return (
      <section id={group.id} className="scroll-mt-24 py-9">
        <div className="flex flex-wrap items-baseline justify-between gap-3">
          <h2 className="text-base-content text-xl font-semibold sm:text-2xl">{group.title}</h2>
          {group.action && (
            <Link
              href={group.action.href}
              className="text-primary inline-flex shrink-0 items-center gap-1 text-sm font-medium underline-offset-4 hover:underline"
            >
              {group.action.label}
              <ArrowRight className="h-4 w-4" aria-hidden />
            </Link>
          )}
        </div>

        <div className="mt-5">
          <FeatureDiagram diagram={group.diagram} />
        </div>

        <dl className="mt-5 grid gap-5 md:grid-cols-3">
          {group.items.map((entry) => (
            <div key={entry.title} className="border-base-300 border-t pt-3">
              <dt className="text-base-content text-sm font-semibold">{entry.title}</dt>
              <dd className="text-base-content/75 mt-1 text-sm leading-6">{entry.description}</dd>
            </div>
          ))}
        </dl>
      </section>
    );
  }

  return (
    <section id={group.id} className="scroll-mt-24 py-9">
      <div className="grid gap-6 lg:grid-cols-[18rem_1fr] lg:gap-12">
        <div>
          <h2 className="text-base-content text-xl font-semibold sm:text-2xl">{group.title}</h2>
          {group.action && (
            <div className="mt-3">
              <Link
                href={group.action.href}
                className="text-primary inline-flex items-center gap-1 text-sm font-medium underline-offset-4 hover:underline"
              >
                {group.action.label}
                <ArrowRight className="h-4 w-4" aria-hidden />
              </Link>
            </div>
          )}
        </div>

        <dl className="divide-base-300 border-base-300 divide-y border-t lg:border-t-0">
          {group.items.map((entry) => (
            <div key={entry.title} className="py-3.5 first:pt-3.5 lg:first:pt-0">
              <dt className="text-base-content text-base font-semibold">{entry.title}</dt>
              <dd className="text-base-content/75 mt-1 text-sm leading-6">{entry.description}</dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}

export default function FeaturesPage() {
  return (
    <div className="app-page">
      <Breadcrumbs items={[{ label: '機能一覧' }]} />

      <header className="page-header border-base-300 border-b pb-5">
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
          <h1 className="page-title">機能一覧</h1>
          <Link
            href="/updates"
            className="text-primary inline-flex shrink-0 items-center gap-1 text-sm font-medium underline-offset-4 hover:underline"
          >
            更新履歴
            <ArrowRight className="h-4 w-4" aria-hidden />
          </Link>
        </div>

        <nav aria-label="目次" className="mt-5">
          <ul className="grid gap-x-8 gap-y-2.5 sm:grid-cols-2 lg:grid-cols-3">
            {FEATURE_GROUPS.map((group) => (
              <li key={group.id} className="text-sm">
                <a
                  href={`#${group.id}`}
                  className="text-base-content hover:text-primary font-medium underline-offset-4 hover:underline"
                >
                  {group.navLabel}
                </a>
                <p className="text-base-content/65 mt-0.5 text-xs leading-5">
                  {group.navDescription}
                </p>
              </li>
            ))}
            <li className="text-sm">
              <a
                href="#mcp"
                className="text-primary font-medium underline-offset-4 hover:underline"
              >
                外部AI連携（MCP）
              </a>
              <p className="text-base-content/65 mt-0.5 text-xs leading-5">{MCP_NAV_DESCRIPTION}</p>
            </li>
          </ul>
        </nav>
      </header>

      <div className="divide-base-300 divide-y">
        {FEATURE_GROUPS.map((group) => (
          <FeatureSection key={group.id} group={group} />
        ))}

        {/* 外部AI連携（MCP サーバー） */}
        <section id="mcp" className="scroll-mt-24 py-10">
          <div className="flex flex-wrap items-baseline justify-between gap-3">
            <h2 className="text-base-content text-xl font-semibold sm:text-2xl">
              外部AI連携（MCP サーバー）
            </h2>
            <Link
              href="/account"
              className="text-primary inline-flex shrink-0 items-center gap-1 text-sm font-medium underline-offset-4 hover:underline"
            >
              アカウント設定
              <ArrowRight className="h-4 w-4" aria-hidden />
            </Link>
          </div>

          <div className="mt-5">
            <FeatureDiagram diagram="mcp-integration" />
          </div>

          {/* できること / 制限事項 */}
          <div className="mt-7 grid gap-6 md:grid-cols-2">
            <div className="border-base-300 border-t pt-3.5">
              <h3 className="text-base-content flex items-center gap-2 text-sm font-semibold">
                <Check className="text-primary h-4 w-4 shrink-0" aria-hidden />
                AI からできること
              </h3>
              <ul className="text-base-content/80 mt-2.5 space-y-1.5 text-sm leading-6">
                {MCP_CAPABILITIES.map((item) => (
                  <li key={item} className="flex gap-2">
                    <span className="text-primary mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-current" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="border-base-300 border-t pt-3.5">
              <h3 className="text-base-content flex items-center gap-2 text-sm font-semibold">
                <ShieldAlert className="text-base-content/70 h-4 w-4 shrink-0" aria-hidden />
                制限していること
              </h3>
              <ul className="text-base-content/75 mt-2.5 space-y-1.5 text-sm leading-6">
                {MCP_LIMITATIONS.map((item) => (
                  <li key={item} className="flex gap-2">
                    <span className="text-base-content/45 mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-current" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          {/* 接続手順 */}
          <div className="mt-9">
            <div className="flex flex-col justify-between gap-2.5 sm:flex-row sm:items-center">
              <h3 className="text-base-content text-base font-semibold">接続手順</h3>
              <div className="border-base-300 bg-base-200/40 flex flex-wrap items-center gap-2 rounded-md border px-3 py-1.5 text-xs">
                <code className="text-base-content font-mono">{MCP_ENDPOINT_URL}</code>
                <PromptCopyButton text={MCP_ENDPOINT_URL} label="URL" />
              </div>
            </div>

            <ol className="mt-3.5 grid gap-4 md:grid-cols-3">
              {MCP_SETUP_STEPS.map((item) => (
                <li key={item.step} className="border-base-300 bg-base-100 rounded-lg border p-4">
                  <span className="text-primary/40 block text-xl font-semibold leading-none">
                    {item.step}
                  </span>
                  <h4 className="text-base-content mt-2.5 text-sm font-semibold">{item.title}</h4>
                  <p className="text-base-content/75 mt-1 text-xs leading-6">{item.description}</p>
                </li>
              ))}
            </ol>

            <div className="border-base-300 bg-base-200/40 text-base-content/75 mt-3.5 flex gap-2 rounded-lg border px-3.5 py-2.5 text-xs leading-5">
              <Info className="text-primary mt-0.5 h-4 w-4 shrink-0" aria-hidden />
              <p>
                接続には事前登録済みの OAuth
                クライアント情報（ID・シークレット）が必要です。対応状況は各AI製品の設定に依存します。
              </p>
            </div>
          </div>

          {/* プロンプト例 */}
          <div className="mt-9">
            <h3 className="text-base-content text-base font-semibold">
              AI に設定や使い方を聞くプロンプト例
            </h3>

            <div className="mt-3.5 grid gap-4 md:grid-cols-2">
              {MCP_PROMPT_EXAMPLES.map((example) => (
                <div key={example.id} className="border-base-300 bg-base-100 rounded-lg border p-4">
                  <div className="flex items-start justify-between gap-2">
                    <h4 className="text-base-content text-sm font-semibold">{example.title}</h4>
                    <PromptCopyButton text={example.prompt} label="コピー" />
                  </div>
                  <p className="border-base-300 bg-base-200/50 text-base-content/90 mt-2.5 rounded-md border p-3 text-sm leading-6">
                    {example.prompt}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>
      </div>

      <section className="border-base-300 mt-8 flex flex-wrap items-center justify-between gap-4 border-t pt-6">
        <p className="text-base-content text-base font-semibold">ログイン不要ですぐ作成できます</p>
        <Link href="/create" className="btn btn-primary shrink-0">
          日程調整を作成
        </Link>
      </section>
    </div>
  );
}
