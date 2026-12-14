'use client';

import Card from '@/components/layout/Card';
import ShareEventButton from '@/components/share-event-button';
import FavoriteToggle from '@/components/favorite-toggle';
import siteConfig from '@/lib/site-config';
import { ArrowLeft } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';

interface EventHeaderProps {
  eventId: string;
  title: string;
  description?: string | null;
  isFinalized: boolean;
  dateFirst?: boolean;
}

export function EventHeader({
  eventId,
  title,
  description,
  isFinalized,
  dateFirst,
}: EventHeaderProps) {
  const pathname = usePathname();
  const isEventDetailPage = pathname === `/event/${eventId}`;
  const shareUrl =
    typeof window === 'undefined' ? '' : `${window.location.origin}/event/${eventId}`;

  return (
    <>
      {isEventDetailPage && (
        <nav className="mb-2" aria-label="戻るナビゲーション">
          <Link
            href="/"
            aria-label="ホームへ戻る"
            className="text-base-content/55 hover:text-base-content/75 -ml-1 inline-flex min-h-11 items-center gap-1 rounded-md px-1 text-[13px] font-normal transition-colors"
          >
            <ArrowLeft className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>ホーム</span>
          </Link>
        </nav>
      )}
      <Card
        noPadding={dateFirst}
        className={
          dateFirst ? 'border-base-300 rounded-none! border-x-0! border-t-0! mb-5 pb-4' : 'mb-6'
        }
        isHighlighted={isFinalized}
      >
        <div
          className={
            dateFirst
              ? 'flex items-start justify-between gap-2'
              : 'flex flex-col items-start justify-between gap-4 sm:flex-row'
          }
        >
          <div className="min-w-0 flex-1">
            <div className="flex items-start gap-2">
              <h1
                className={
                  dateFirst
                    ? 'wrap-anywhere min-w-0 self-center text-xl font-semibold tracking-tight sm:text-2xl'
                    : 'page-title'
                }
              >
                {title}
              </h1>
              <FavoriteToggle eventId={eventId} title={title} />
            </div>
            {isFinalized && (
              <div className="border-success/25 bg-success/8 text-success mt-3 inline-flex items-center gap-2 rounded-md border px-2.5 py-1 text-sm font-medium">
                <span aria-hidden="true">✓</span> 日程確定済み
              </div>
            )}
            {description && (
              <p className="text-base-content/70 whitespace-pre-wrap leading-7">{description}</p>
            )}
          </div>
          <ShareEventButton
            url={shareUrl}
            label={dateFirst ? '共有' : undefined}
            className={
              dateFirst
                ? 'text-primary! bg-primary/8! rounded-xl! border-transparent! shadow-none! min-h-10 shrink-0'
                : 'self-start'
            }
            title={`${title}｜${siteConfig.share.eventTitleSuffix}`}
            text={`${title}\n${isFinalized ? siteConfig.share.finalizedEventText : siteConfig.share.eventText}`}
            contentType="event"
          />
        </div>
      </Card>
    </>
  );
}
