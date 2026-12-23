'use client';

import { useEffect, useMemo, useState } from 'react';
import InApp from 'detect-inapp';
import { useIsClient } from '@/hooks/useIsClient';

// ロギング用（将来はGA等に差し替え可）
function logEvent(event: string, detail?: unknown) {
  console.log(`[ExternalBrowserBanner] ${event}`, detail || '');
}

export default function ExternalBrowserBanner() {
  const isClient = useIsClient();
  const [copyMsg, setCopyMsg] = useState<string | null>(null);
  const [dismissed, setDismissed] = useState(false);
  const envInfo = useMemo(() => {
    if (!isClient) {
      return { showBanner: false, browser: '', rawBrowser: '', isAndroid: false };
    }
    const ua = navigator.userAgent || '';
    const inapp = new InApp(ua);
    const isLine = inapp.isInApp && inapp.browser === 'line';
    const isInstagram = inapp.isInApp && inapp.browser === 'instagram';
    const isFacebook = inapp.isInApp && inapp.browser === 'facebook';
    const isTikTok = inapp.isInApp && inapp.browser === 'tiktok';
    // Twitter/Xはdetect-inappのbrowser名が"twitter"または"x"
    const isTwitter = inapp.isInApp && (inapp.browser === 'twitter' || inapp.browser === 'x');
    const showBanner = isLine || isInstagram || isFacebook || isTikTok || isTwitter;
    const browser = isLine
      ? 'line'
      : isInstagram
        ? 'instagram'
        : isFacebook
          ? 'facebook'
          : isTikTok
            ? 'tiktok'
            : isTwitter
              ? 'twitter'
              : '';
    return { showBanner, browser, rawBrowser: inapp.browser, isAndroid: /Android/i.test(ua) };
  }, [isClient]);
  const { browser, rawBrowser, isAndroid } = envInfo;
  const showBanner = envInfo.showBanner && !dismissed;

  useEffect(() => {
    if (showBanner) {
      logEvent('show', { browser: rawBrowser });
    }
  }, [showBanner, rawBrowser]);

  if (!isClient || !showBanner) return null;

  // 現在のURL
  const currentUrl = typeof window !== 'undefined' ? window.location.href : '#';
  // LINE用: ?openExternalBrowser=1
  const lineUrl = currentUrl.includes('openExternalBrowser=1')
    ? currentUrl
    : currentUrl + (currentUrl.includes('?') ? '&' : '?') + 'openExternalBrowser=1';
  // Facebook用Intentスキーム（Androidのみ）
  const intentUrl = `intent://${currentUrl.replace(
    /^https?:\/\//,
    '',
  )}#Intent;scheme=https;package=com.android.chrome;end`;

  // コピー処理
  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(currentUrl);
      setCopyMsg('リンクをコピーしました！ブラウザで貼り付けてください。');
      logEvent('copy', { browser });
      setTimeout(() => setCopyMsg(null), 2000);
    } catch {
      setCopyMsg('コピーに失敗しました。長押しでコピーしてください。');
      setTimeout(() => setCopyMsg(null), 2000);
    }
  };

  // サービス別案内
  let guide: React.ReactNode = null;
  let openBtn: React.ReactNode = null;
  if (browser === 'line') {
    guide = (
      <>
        <div className="mb-1 text-sm">LINEアプリ内ブラウザで閲覧中です。</div>
        <ul className="mb-1 list-disc pl-5 text-xs">
          <li>「ブラウザで開く」ボタンを押すと標準ブラウザで開きます。</li>
          <li>もし開けない場合は、右上「︙」→「他のアプリで開く」もお試しください。</li>
        </ul>
      </>
    );
    openBtn = (
      <a
        href={lineUrl}
        target="_blank"
        rel="noopener noreferrer"
        className="btn btn-primary btn-sm"
        aria-label="標準ブラウザで開く"
        onClick={() => logEvent('open_external', { browser: 'line' })}
      >
        ブラウザで開く
      </a>
    );
  } else if (browser === 'facebook') {
    guide = (
      <>
        <div className="mb-1 text-sm">Facebookアプリ内ブラウザで閲覧中です。</div>
        <ul className="mb-1 list-disc pl-5 text-xs">
          <li>右上「︙」→「外部で開く」から標準ブラウザで開けます。</li>
          <li>Androidの場合は下のボタンから直接Chrome等で開けます。</li>
        </ul>
      </>
    );
    openBtn = isAndroid ? (
      <a
        href={intentUrl}
        className="btn btn-primary btn-sm"
        aria-label="Chromeで開く"
        onClick={() => logEvent('open_external', { browser: 'facebook', intent: true })}
      >
        Chromeで開く
      </a>
    ) : null;
  } else if (browser === 'instagram') {
    guide = (
      <>
        <div className="mb-1 text-sm">Instagramアプリ内ブラウザで閲覧中です。</div>
        <ul className="mb-1 list-disc pl-5 text-xs">
          <li>右上「︙」→「ブラウザで開く」を選択してください。</li>
        </ul>
      </>
    );
  } else if (browser === 'twitter' || browser === 'x') {
    guide = (
      <>
        <div className="mb-1 text-sm">X（旧Twitter）アプリ内ブラウザで閲覧中です。</div>
        <ul className="mb-1 list-disc pl-5 text-xs">
          <li>右下「︙」→「ブラウザで開く」を選択してください。</li>
        </ul>
      </>
    );
  } else if (browser === 'tiktok') {
    guide = (
      <>
        <div className="mb-1 text-sm">TikTokアプリ内ブラウザで閲覧中です。</div>
        <ul className="mb-1 list-disc pl-5 text-xs">
          <li>右上「︙」→「リンクをコピー」→Chrome等で貼り付けて開いてください。</li>
        </ul>
      </>
    );
  } else {
    guide = (
      <div className="mb-1 text-sm">
        アプリ内ブラウザで閲覧中です。標準ブラウザでのご利用をおすすめします。
      </div>
    );
  }

  return (
    <div className="bg-base-200 text-base-content border-base-300 fixed bottom-0 left-0 z-50 w-full border-t p-3 shadow-lg">
      <div className="container relative mx-auto flex max-w-xl flex-col items-center justify-between gap-2 sm:flex-row">
        {/* 閉じるボタン */}
        <button
          onClick={() => {
            setDismissed(true);
            logEvent('close', { browser });
          }}
          className="btn btn-ghost btn-sm absolute right-2 top-2"
          aria-label="外部ブラウザで開くバナーを閉じる"
        >
          ×
        </button>
        <div className="flex w-full flex-col items-start">
          <div className="mb-1 flex items-center">
            <svg
              xmlns="http://www.w3.org/2000/svg"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              className="mr-2 h-5 w-5"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
              />
            </svg>
            <span className="text-sm font-bold">外部ブラウザでのご利用を推奨</span>
          </div>
          {guide}
          <div className="mt-1 flex flex-row gap-2">
            {openBtn}
            <button
              className="btn btn-outline btn-sm"
              onClick={handleCopy}
              aria-label="リンクをコピー"
            >
              リンクをコピー
            </button>
          </div>
          {copyMsg && <div className="text-success mt-1 text-xs">{copyMsg}</div>}
        </div>
      </div>
    </div>
  );
}
