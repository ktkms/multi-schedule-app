/**
 * ユーザー向け公開アップデート（`/updates` とトップページ最新お知らせ）の正本。
 *
 * 更新基準:
 * - 掲載対象: ユーザーの使い方が広がる新機能・主要改善をリリース単位で1件追加する
 * - 非掲載: 軽微なバグ修正、依存更新、リファクタ、CI/計測/内部設定（`docs/CHANGELOG.md` のみ）
 * - 冗長化防止: 下の `UPDATE_CONTENT_LIMITS` を超えない簡潔な文量に保つ（テストで自動検証）
 */

export const UPDATE_CONTENT_LIMITS = {
  navLabelMaxLength: 16,
  navDescriptionMaxLength: 36,
  titleMaxLength: 38,
  summaryMaxLength: 72,
  highlightMaxLength: 48,
  maxHighlights: 4,
} as const;

export type UpdateCategory = 'feature' | 'improvement';

export type UpdateAudience = '主催者' | '参加者' | 'AI連携';

export interface UpdateAction {
  readonly label: string;
  readonly href: string;
}

export interface UpdateImage {
  readonly src: string;
  readonly alt: string;
}

export interface UpdateItem {
  readonly id: string;
  readonly navLabel: string;
  readonly navDescription: string;
  readonly date: string;
  readonly category: UpdateCategory;
  readonly title: string;
  readonly summary: string;
  readonly highlights?: readonly string[];
  readonly audiences: readonly UpdateAudience[];
  readonly action?: UpdateAction;
  readonly secondaryAction?: UpdateAction;
  readonly image?: UpdateImage;
}

/** `/updates` で折りたたみ前にそのまま表示する最新アップデート件数 */
export const RECENT_UPDATES_VISIBLE_COUNT = 4;

/**
 * ユーザー向けの公開アップデート履歴（新しい順）。
 * 先頭エントリはトップページの最新お知らせリンクにも自動で反映される。
 */
export const PRODUCT_UPDATES: readonly UpdateItem[] = [
  {
    id: '2026-12-recap',
    navLabel: '今年の振り返り',
    navDescription: '作成・回答したイベントを動画で振り返れます',
    date: '2026-12-23',
    category: 'feature',
    title: 'イベント履歴から今年の振り返り動画を作れます',
    summary: '端末上で動画を確認し、イベント名を選んで匿名にしてから保存できます。',
    audiences: ['主催者', '参加者'],
    action: { label: '一年を振り返る', href: '/history/recap' },
  },
  {
    id: '2026-12-date-first',
    navLabel: '日付先行型・確定',
    navDescription: '候補日から○△×で調整し、確定・解除とカレンダー出力に対応',
    date: '2026-12-22',
    category: 'feature',
    title: '「日付先行型」の日程調整と日程の確定・解除に対応',
    summary: '作成時に「まず日付を決める」と「日付と時間を一緒に決める」を選べるようになりました。',
    highlights: [
      '候補日（最大90日）と予定時間帯を指定し、○・△（時間条件付き）・×・コメントで回答',
      '月間ヒートマップとリスト表示を切り替え、同じURLのまま詳細時間調整へ移行可能',
      '日付のみ／日時付きの確定と解除、Google カレンダー・ICS 出力に対応',
      '確認画面の整理、同時編集時の差分比較による競合保護、幅320px画面に対応',
    ],
    audiences: ['主催者', '参加者'],
    action: {
      label: 'イベントを作成',
      href: '/create',
    },
    secondaryAction: {
      label: '詳しい機能',
      href: '/features#feature-create',
    },
  },
  {
    id: '2026-11-og-image',
    navLabel: 'OGP画像',
    navDescription: '共有URLにイベント名入りのプレビュー画像を表示',
    date: '2026-11-26',
    category: 'improvement',
    title: '共有URLのイベント名入りOGP画像に対応',
    summary:
      'イベント詳細・回答URLをSNSやチャットで共有した際、イベント名入りのプレビュー画像を表示します。',
    audiences: ['主催者', '参加者'],
  },
  {
    id: '2026-10-mcp-integration',
    navLabel: '外部AI連携（MCP）',
    navDescription: 'AIクライアントからイベント検索・回答保存・予定反映に対応',
    date: '2026-10-28',
    category: 'feature',
    title: '外部AI連携（MCPサーバー）に対応',
    summary:
      'ChatGPT・Gemini 等から Google ログイン連携で接続し、イベント検索・回答保存・予定反映ができます。',
    audiences: ['参加者', 'AI連携'],
    action: {
      label: '接続手順・プロンプト例',
      href: '/features#mcp',
    },
    secondaryAction: {
      label: 'アカウント設定',
      href: '/account',
    },
  },
  {
    id: '2026-10-share-and-draft',
    navLabel: '共通日程共有・下書き',
    navDescription: '連続時間・必須参加者での共有と24時間の下書き保持を追加',
    date: '2026-10-18',
    category: 'improvement',
    title: '「共通日程を共有」の条件指定と回答下書き保持を追加',
    summary:
      '連続時間や必須参加者で候補を絞って共有でき、入力途中の回答下書きも24時間自動で復元します。',
    audiences: ['主催者', '参加者'],
    secondaryAction: {
      label: '集計・共有機能',
      href: '/features#feature-aggregate-finalize',
    },
  },
  {
    id: '2026-09-mobile-input',
    navLabel: 'スマホ入力刷新',
    navDescription: '横スクロール不要の8列入力と完了後ログイン導線へ整理',
    date: '2026-09-09',
    category: 'improvement',
    title: 'スマホ回答入力の刷新とログイン導線の整理',
    summary:
      '横スクロール不要の8列表示でドラッグ選択と縦スクロールを両立。未ログイン時の確認手順も簡素化しました。',
    audiences: ['参加者'],
  },
  {
    id: '2026-07-ui-refresh',
    navLabel: 'デザイン統一・高速化',
    navDescription: '各画面のUI統一とスケルトン・並列取得による高速化',
    date: '2026-07-15',
    category: 'improvement',
    title: '各画面のデザイン統一と表示高速化',
    summary:
      '作成・回答・集計・確定・履歴・アカウント画面のUIを統一し、スケルトン表示と取得並列化で高速化しました。',
    audiences: ['主催者', '参加者'],
  },
];

/**
 * 最新の公開アップデートを1件返す。
 */
export function getLatestUpdate(): UpdateItem | undefined {
  return PRODUCT_UPDATES[0];
}

/**
 * `YYYY-MM-DD` 形式の日付を日本語表記へ整形する。
 */
export function formatUpdateDate(isoDate: string): string {
  const match = isoDate.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) {
    return isoDate;
  }

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  return `${year}年${month}月${day}日`;
}

/**
 * アップデート種別の表示ラベルを返す。
 */
export function getUpdateCategoryLabel(category: UpdateCategory): string {
  return category === 'feature' ? '新機能' : '改善';
}
