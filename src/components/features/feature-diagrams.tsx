import {
  ArrowRight,
  Bot,
  CalendarCheck2,
  CalendarDays,
  Check,
  Clock3,
  Layers3,
  ShieldCheck,
} from 'lucide-react';
import type { FeatureDiagramKey } from '@/lib/features';

interface FeatureDiagramProps {
  readonly diagram: FeatureDiagramKey;
}

/**
 * 2つの調整方式（日付先行 / 日時先行）の違いを示す軽量UIミニ図。
 */
function SchedulingModesDiagram() {
  return (
    <div
      className="border-base-300 bg-base-200/40 rounded-lg border p-4"
      role="img"
      aria-label="日付先行型と日時先行型の回答イメージ比較図"
    >
      <div className="grid gap-4 md:grid-cols-2">
        <div className="border-base-300 bg-base-100 rounded-md border p-3.5">
          <div className="mb-3 flex items-center gap-2 text-sm font-semibold">
            <CalendarDays className="text-primary h-4 w-4 shrink-0" aria-hidden />
            <span>まず日付を決める（日付先行）</span>
          </div>
          <div className="space-y-2 text-xs">
            <div className="border-base-300 flex items-center justify-between rounded border px-2.5 py-2">
              <span className="font-medium">5/15（金）</span>
              <span className="bg-primary text-primary-content rounded px-2 py-0.5 font-semibold">
                ○ 参加可
              </span>
            </div>
            <div className="border-base-300 flex items-center justify-between rounded border px-2.5 py-2">
              <span className="font-medium">5/16（土）</span>
              <span className="border-primary/40 bg-primary/10 text-primary rounded border px-2 py-0.5 font-medium">
                △ 19:00〜22:00
              </span>
            </div>
            <div className="border-base-300 flex items-center justify-between rounded border px-2.5 py-2">
              <span className="font-medium">5/17（日）</span>
              <span className="bg-base-200 text-base-content/70 rounded px-2 py-0.5">× 不可</span>
            </div>
          </div>
        </div>

        <div className="border-base-300 bg-base-100 rounded-md border p-3.5">
          <div className="mb-3 flex items-center gap-2 text-sm font-semibold">
            <Clock3 className="text-primary h-4 w-4 shrink-0" aria-hidden />
            <span>日付と時間を一緒に決める（日時先行）</span>
          </div>
          <div className="grid grid-cols-4 gap-1.5 text-center text-xs">
            <div className="text-base-content/60 py-1 text-left">時刻</div>
            <div className="text-base-content/70 py-1 font-medium">5/15</div>
            <div className="text-base-content/70 py-1 font-medium">5/16</div>
            <div className="text-base-content/70 py-1 font-medium">5/17</div>

            <div className="text-base-content/60 py-1.5 text-left">18:00</div>
            <div className="bg-primary text-primary-content rounded py-1.5 font-medium">○</div>
            <div className="bg-base-200 text-base-content/50 rounded py-1.5">-</div>
            <div className="bg-primary text-primary-content rounded py-1.5 font-medium">○</div>

            <div className="text-base-content/60 py-1.5 text-left">19:00</div>
            <div className="bg-primary text-primary-content rounded py-1.5 font-medium">○</div>
            <div className="bg-primary text-primary-content rounded py-1.5 font-medium">○</div>
            <div className="bg-base-200 text-base-content/50 rounded py-1.5">-</div>

            <div className="text-base-content/60 py-1.5 text-left">20:00</div>
            <div className="bg-base-200 text-base-content/50 rounded py-1.5">-</div>
            <div className="bg-primary text-primary-content rounded py-1.5 font-medium">○</div>
            <div className="bg-base-200 text-base-content/50 rounded py-1.5">-</div>
          </div>
        </div>
      </div>
    </div>
  );
}

/**
 * 集計ヒートマップから日程確定・カレンダー連携までの流れを示すミニ図。
 */
function HeatmapFinalizeDiagram() {
  return (
    <div
      className="border-base-300 bg-base-200/40 rounded-lg border p-4"
      role="img"
      aria-label="ヒートマップ集計から日程確定、カレンダー登録までの流れ図"
    >
      <div className="grid gap-3 md:grid-cols-[1.2fr_auto_1fr_auto_0.9fr] md:items-center">
        <div className="border-base-300 bg-base-100 rounded-md border p-3">
          <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold">
            <Layers3 className="text-primary h-4 w-4 shrink-0" aria-hidden />
            <span>1. 重なりを比較</span>
          </div>
          <div className="grid grid-cols-3 gap-1.5 text-center text-xs">
            <div className="bg-primary/20 rounded p-2">
              <div className="font-medium">5/15</div>
              <div className="text-base-content/80 mt-0.5">○3 △1</div>
            </div>
            <div className="bg-primary text-primary-content rounded p-2">
              <div className="font-semibold">5/16</div>
              <div className="mt-0.5 font-medium">○5</div>
            </div>
            <div className="bg-base-200 text-base-content/70 rounded p-2">
              <div className="font-medium">5/17</div>
              <div className="mt-0.5">○1</div>
            </div>
          </div>
        </div>

        <div className="text-base-content/40 hidden justify-center md:flex" aria-hidden>
          <ArrowRight className="h-4 w-4" />
        </div>

        <div className="border-base-300 bg-base-100 rounded-md border p-3">
          <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold">
            <Check className="text-primary h-4 w-4 shrink-0" aria-hidden />
            <span>2. 日程を確定・解除</span>
          </div>
          <div className="space-y-1 text-xs">
            <div className="border-primary/40 bg-primary/10 rounded border px-2 py-1 font-medium">
              5/16（土）19:00〜21:00
            </div>
            <p className="text-base-content/65">日付のみ確定や変更・解除も確認付き</p>
          </div>
        </div>

        <div className="text-base-content/40 hidden justify-center md:flex" aria-hidden>
          <ArrowRight className="h-4 w-4" />
        </div>

        <div className="border-base-300 bg-base-100 rounded-md border p-3">
          <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold">
            <CalendarCheck2 className="text-primary h-4 w-4 shrink-0" aria-hidden />
            <span>3. 予定へ登録</span>
          </div>
          <div className="text-base-content/75 space-y-1 text-xs">
            <div>Google カレンダー</div>
            <div>ICS ファイル出力</div>
          </div>
        </div>
      </div>
    </div>
  );
}

/**
 * 外部AIクライアントと DaySynth MCP サーバーの連携構造図。
 */
function McpIntegrationDiagram() {
  return (
    <div
      className="border-base-300 bg-base-200/40 rounded-lg border p-4"
      role="img"
      aria-label="AIクライアントからOAuth認可を経てDaySynthのイベントと予定へ連携する構成図"
    >
      <div className="grid gap-3 md:grid-cols-[1fr_auto_1fr_auto_1fr] md:items-center">
        <div className="border-base-300 bg-base-100 rounded-md border p-3">
          <div className="flex items-center gap-1.5 text-xs font-semibold">
            <Bot className="text-primary h-4 w-4 shrink-0" aria-hidden />
            <span>AI クライアント</span>
          </div>
          <p className="text-base-content/70 mt-1.5 text-xs leading-5">
            ChatGPT・Gemini などから自然言語で操作
          </p>
        </div>

        <div className="text-base-content/40 hidden justify-center md:flex" aria-hidden>
          <ArrowRight className="h-4 w-4" />
        </div>

        <div className="border-base-300 bg-base-100 rounded-md border p-3">
          <div className="flex items-center gap-1.5 text-xs font-semibold">
            <ShieldCheck className="text-primary h-4 w-4 shrink-0" aria-hidden />
            <span>DaySynth MCP</span>
          </div>
          <p className="text-base-content/70 mt-1.5 text-xs leading-5">
            Google ログイン連携の OAuth 認可で本人データのみ接続
          </p>
        </div>

        <div className="text-base-content/40 hidden justify-center md:flex" aria-hidden>
          <ArrowRight className="h-4 w-4" />
        </div>

        <div className="border-base-300 bg-base-100 rounded-md border p-3">
          <div className="flex items-center gap-1.5 text-xs font-semibold">
            <CalendarDays className="text-primary h-4 w-4 shrink-0" aria-hidden />
            <span>イベント・自分の予定</span>
          </div>
          <p className="text-base-content/70 mt-1.5 text-xs leading-5">
            イベント検索、回答の登録・更新、予定の参照・反映
          </p>
        </div>
      </div>
    </div>
  );
}

/**
 * 機能紹介・アップデート用のテーマ連動ミニ図を描画する。
 */
export default function FeatureDiagram({ diagram }: FeatureDiagramProps) {
  switch (diagram) {
    case 'scheduling-modes':
      return <SchedulingModesDiagram />;
    case 'heatmap-finalize':
      return <HeatmapFinalizeDiagram />;
    case 'mcp-integration':
      return <McpIntegrationDiagram />;
  }
}
