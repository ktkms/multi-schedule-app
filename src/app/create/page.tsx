import EventForm from '@/components/event-form';
import Card from '@/components/layout/Card';
import siteConfig from '@/lib/site-config';
import { Metadata } from 'next';
import DateFirstCreate from '@/components/date-first/create';
import Link from 'next/link';
import { CalendarDays, ChevronRight, Circle, Clock4, Triangle, X } from 'lucide-react';
import CreateModeReset from '@/components/create-mode-reset';

const schedulingModes = [
  {
    value: 'date',
    label: 'まず日付を決める',
    description: '時間はあとから調整できます。',
    icon: CalendarDays,
  },
  {
    value: 'time',
    label: '日付と時間を一緒に決める',
    description: '空いている時間帯を選んでもらいます。',
    icon: Clock4,
  },
] as const;

const exampleDays = ['16日(土)', '17日(日)', '18日(月)'];

// 同じ3日間の回答例。操作はカード全体のリンクに集約する。
function AnswerExample({ mode }: { mode: (typeof schedulingModes)[number]['value'] }) {
  return (
    <span
      aria-hidden="true"
      className="bg-base-200/70 pointer-events-none grid grid-cols-[auto_repeat(3,1fr)] items-center gap-x-2 gap-y-1 rounded-xl px-3 py-2.5 text-center text-xs tabular-nums"
    >
      <span className="text-base-content/65 text-left">回答例</span>
      {exampleDays.map((day) => (
        <span key={day} className="font-medium">
          {day}
        </span>
      ))}
      {mode === 'date' ? (
        <span className="text-primary col-span-3 col-start-2 grid grid-cols-3 items-center justify-items-center py-1.5 sm:h-14">
          <Circle size={20} strokeWidth={2.5} />
          <Triangle size={20} strokeWidth={2.5} />
          <X size={22} strokeWidth={2.5} />
        </span>
      ) : (
        [
          [true, false, true],
          [true, true, false],
          [false, true, false],
        ].map((slots, row) => (
          <span className="contents" key={row}>
            <span className="text-base-content/70 text-left">{13 + row}時</span>
            {slots.map((available, column) => (
              <span
                key={exampleDays[column]}
                className={`h-3.5 rounded-sm ${available ? 'bg-primary/80' : 'bg-base-300'}`}
              />
            ))}
          </span>
        ))
      )}
    </span>
  );
}

export const metadata: Metadata = {
  title: `イベント作成 | ${siteConfig.name.full}`,
  description: `複数の候補日程を設定して、参加者の都合を簡単に調整できるイベントを作成します。${siteConfig.name.full}で最適な日程を見つけましょう。`,
  openGraph: {
    title: `イベント作成 | ${siteConfig.name.full}`,
    description: `複数の候補日程を設定して、参加者の都合を簡単に調整できるイベントを作成します。${siteConfig.name.full}で最適な日程を見つけましょう。`,
    url: `${siteConfig.url}/create`,
    images: [
      {
        url: siteConfig.ogImage,
        width: 1200,
        height: 630,
      },
    ],
  },
};

export default async function CreateEventPage({
  searchParams,
}: {
  searchParams: Promise<{ mode?: string }>;
}) {
  const { mode } = await searchParams;
  const enabled = process.env.ENABLE_DATE_FIRST_SCHEDULING === 'true';
  const dateFirst = enabled && mode === 'date';
  const chooseMode = enabled && mode !== 'date' && mode !== 'time';
  return (
    <div className="app-page-narrow">
      <header className={chooseMode ? 'mb-2 pt-4 sm:pt-8' : 'page-header fade-in'}>
        {!enabled && <p className="page-eyebrow">CREATE</p>}
        <h1 className="page-title">新しいイベントを作成</h1>
        {!chooseMode && (
          <p className="page-description">イベントを作成後、参加者への共有リンクが発行されます。</p>
        )}
      </header>

      {chooseMode && (
        <section aria-labelledby="create-mode-heading" data-testid="create-mode-picker">
          <h2 id="create-mode-heading" className="text-base-content/70 mb-6 text-base">
            日程の決め方を選んでください
          </h2>
          <div className="grid gap-4 sm:grid-cols-2">
            {schedulingModes.map(({ value, label, description, icon: Icon }) => (
              <Link
                key={value}
                href={`/create?mode=${value}`}
                aria-labelledby={`create-mode-${value}-label`}
                aria-describedby={`create-mode-${value}-description`}
                className="border-base-300 hover:border-primary focus-visible:outline-primary group flex min-w-0 flex-col gap-3 rounded-2xl border p-4 focus-visible:outline-2 sm:p-5"
              >
                <span className="flex items-center gap-2">
                  <Icon aria-hidden="true" className="text-primary size-6 shrink-0" />
                  <span
                    id={`create-mode-${value}-label`}
                    className="flex-1 text-base font-semibold tracking-tight min-[370px]:text-lg"
                  >
                    {label}
                  </span>
                  <ChevronRight
                    size={20}
                    className="text-base-content/55 group-hover:text-primary shrink-0"
                    aria-hidden="true"
                  />
                </span>
                <AnswerExample mode={value} />
                <span
                  id={`create-mode-${value}-description`}
                  className="text-base-content/75 text-sm"
                >
                  {value === 'date' && (
                    <span className="sr-only">日ごとに丸・三角・バツで回答します。</span>
                  )}
                  {description}
                </span>
              </Link>
            ))}
          </div>
        </section>
      )}
      {enabled && !chooseMode && <CreateModeReset />}
      {!chooseMode &&
        (dateFirst ? (
          <DateFirstCreate />
        ) : (
          <Card className="fade-in" noPadding>
            <EventForm />
          </Card>
        ))}
    </div>
  );
}
