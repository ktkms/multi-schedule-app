'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import {
  EventHistoryItem,
  getEventHistory,
  clearEventHistory,
  removeEventFromHistory,
  setEventHistory,
} from '@/lib/utils';
import Breadcrumbs from '@/components/layout/Breadcrumbs';
import FavoriteEvents from '@/components/favorite-events';
import { FavoriteEventsProvider } from '@/components/favorite-events-context';
import { signIn, useSession } from 'next-auth/react';
import {
  clearServerEventHistory,
  removeEventHistoryItem,
  syncEventHistory,
} from '@/lib/event-history-actions';
import EventOpenForm from '@/components/event-open-form';
import ConfirmationModal from '@/components/common/confirmation-modal';

export default function HistoryPage() {
  const [history, setHistory] = useState<EventHistoryItem[]>([]);
  const [isHistoryLoaded, setIsHistoryLoaded] = useState(false);
  const [isClearConfirmOpen, setIsClearConfirmOpen] = useState(false);
  const { status } = useSession();

  useEffect(() => {
    // ストレージの変更を監視
    const handleStorageChange = () => {
      setHistory(getEventHistory());
    };

    const localHistory = getEventHistory();
    setHistory(localHistory);
    if (localHistory.length > 0) {
      setIsHistoryLoaded(true);
    }
    window.addEventListener('storage', handleStorageChange);
    return () => window.removeEventListener('storage', handleStorageChange);
  }, []);

  useEffect(() => {
    if (status === 'unauthenticated') {
      const localHistory = getEventHistory();
      setHistory(localHistory);
      setIsHistoryLoaded(true);
      return;
    }
    if (status !== 'authenticated') return;

    const syncHistory = async () => {
      const localHistory = getEventHistory();
      const synced = await syncEventHistory(localHistory);
      // 同期結果が空でもローカル履歴を保持し、表示のチラツキを防ぐ
      const nextHistory = synced.length === 0 && localHistory.length > 0 ? localHistory : synced;
      if (nextHistory.length > 0) {
        setEventHistory(nextHistory);
      }
      setHistory(nextHistory);
      setIsHistoryLoaded(true);
    };

    void syncHistory();
  }, [status]);

  const handleClearHistory = () => {
    clearEventHistory();
    if (status === 'authenticated') {
      void clearServerEventHistory();
    }
    setHistory([]);
    setIsClearConfirmOpen(false);
  };

  const handleRemoveItem = (eventId: string) => {
    removeEventFromHistory(eventId);
    if (status === 'authenticated') {
      void removeEventHistoryItem(eventId);
    }
    setHistory(getEventHistory());
  };

  const formatDate = (dateString: string) => {
    const date = new Date(dateString);
    return new Intl.DateTimeFormat('ja-JP', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(date);
  };

  return (
    <FavoriteEventsProvider>
      <div className="app-page">
        <Breadcrumbs items={[{ label: '閲覧履歴', href: '/history' }]} />
        <header className="page-header mt-5">
          <p className="page-eyebrow">HISTORY</p>
          <h1 className="page-title">イベント履歴</h1>
          <p className="page-description">
            最近開いたイベントやお気に入りへ、ここからすぐに戻れます。
          </p>
          <Link href="/history/recap" className="btn btn-primary mt-3" data-testid="recap-open">
            一年を動画で振り返る
          </Link>
        </header>
        {status !== 'authenticated' && (
          <div className="alert border-info/25 bg-info/8 text-base-content mb-8 flex-col items-start gap-3 sm:flex-row sm:items-center">
            <div>
              <p className="text-sm">ログインすると履歴がデバイス間で同期されます。</p>
            </div>
            <button
              onClick={() => void signIn('google')}
              className="btn btn-sm btn-outline shrink-0 whitespace-nowrap"
            >
              Googleでログイン
            </button>
          </div>
        )}

        <EventOpenForm />

        <section className="mb-10 mt-8">
          <h2 className="section-heading mb-3">お気に入り</h2>
          <FavoriteEvents />
        </section>

        {!isHistoryLoaded ? null : history.length === 0 ? (
          <div className="empty-state">
            <p className="text-lg font-semibold">まだ閲覧履歴はありません</p>
            <p className="text-base-content/70 mx-auto mt-2 max-w-xl text-sm leading-relaxed">
              イベントを開いたり作成したりすると、このページからまとめて再訪できます。共有されたURLやイベントIDがあれば、上のフォームから直接開けます。
            </p>
            <div className="mt-5 flex flex-wrap justify-center gap-2">
              <Link href="/create" className="btn btn-primary">
                イベントを作成する
              </Link>
              <Link href="/" className="btn btn-outline">
                ホームに戻る
              </Link>
            </div>
          </div>
        ) : (
          <>
            <div className="mb-4 flex items-center justify-between">
              <p className="text-base-content/60 text-sm">
                {history.length}件のイベント履歴があります
              </p>
              <button
                type="button"
                onClick={() => setIsClearConfirmOpen(true)}
                className="btn btn-outline btn-sm"
              >
                すべての履歴を削除
              </button>
            </div>

            <div className="surface overflow-hidden">
              <ul className="divide-base-300 divide-y">
                {history.map((event) => (
                  <li key={event.id} className="hover:bg-base-200/60 p-4 transition-colors sm:px-5">
                    <div className="flex items-start justify-between">
                      <div>
                        <Link
                          href={`/event/${event.id}`}
                          className="text-primary text-lg font-medium hover:underline"
                        >
                          {event.title}
                        </Link>
                        <p className="text-base-content/60 mt-1 text-sm">
                          {formatDate(event.createdAt)}
                        </p>
                      </div>

                      <div className="flex items-center space-x-2">
                        {event.isCreatedByMe && <span className="badge badge-primary">主催</span>}
                        <button
                          onClick={() => handleRemoveItem(event.id)}
                          className="btn btn-ghost btn-xs"
                          title="履歴から削除"
                        >
                          削除
                        </button>
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            </div>

            <div className="mt-6 text-center">
              <Link href="/" className="btn btn-primary">
                ホームに戻る
              </Link>
            </div>
          </>
        )}

        <ConfirmationModal
          isOpen={isClearConfirmOpen}
          title="履歴をすべて削除"
          description="閲覧履歴と作成履歴をこの端末から削除します。ログイン中は同期済み履歴も削除されます。"
          confirmLabel="削除する"
          confirmButtonClassName="btn-error"
          onConfirm={handleClearHistory}
          onCancel={() => setIsClearConfirmOpen(false)}
        />
      </div>
    </FavoriteEventsProvider>
  );
}
