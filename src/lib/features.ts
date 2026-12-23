import siteConfig from '@/lib/site-config';

/**
 * 機能一覧・MCPガイド（`/features`）の正本。
 *
 * 更新基準:
 * - 機能説明は見出しや図と重複させず、1文で完結させる
 * - 目次には各セクションの要点を1行（`navDescription`）で添える
 * - 冗長化防止: 下の `FEATURE_CONTENT_LIMITS` を超えない文量に保つ（テストで自動検証）
 */

export const FEATURE_CONTENT_LIMITS = {
  navLabelMaxLength: 16,
  navDescriptionMaxLength: 36,
  entryDescriptionMaxLength: 56,
  mcpItemMaxLength: 46,
  mcpStepDescriptionMaxLength: 52,
  mcpPromptTitleMaxLength: 30,
} as const;

export type FeatureDiagramKey = 'scheduling-modes' | 'heatmap-finalize' | 'mcp-integration';

export interface FeatureAction {
  readonly label: string;
  readonly href: string;
}

export interface FeatureEntry {
  readonly title: string;
  readonly description: string;
}

export interface FeatureGroup {
  readonly id: string;
  readonly navLabel: string;
  readonly navDescription: string;
  readonly title: string;
  readonly diagram?: FeatureDiagramKey;
  readonly items: readonly FeatureEntry[];
  readonly action?: FeatureAction;
}

export interface McpSetupStep {
  readonly step: string;
  readonly title: string;
  readonly description: string;
}

export interface McpPromptExample {
  readonly id: string;
  readonly title: string;
  readonly prompt: string;
}

/** MCP サーバーの公開エンドポイントURL */
export const MCP_ENDPOINT_URL = new URL('/mcp', siteConfig.url).href;

/** 目次に表示する MCP セクションの1行説明 */
export const MCP_NAV_DESCRIPTION = 'OAuth接続手順、安全境界、AIに設定や使い方を聞くプロンプト例';

/**
 * DaySynth で利用できる基本機能一覧（MCPガイド以外の4カテゴリ）。
 */
export const FEATURE_GROUPS: readonly FeatureGroup[] = [
  {
    id: 'feature-create',
    navLabel: '2つの調整方式',
    navDescription: '日付先行（○△×）と日時先行（時間枠）を使い分けて作成',
    title: '2つの方式から選べる作成',
    diagram: 'scheduling-modes',
    items: [
      {
        title: '日付先行型（まず日付を決める）',
        description: '候補日と予定時間帯を設定し、○・△（時間条件付き）・×とコメントで集計します。',
      },
      {
        title: '日時先行型（日付と時間を一緒に決める）',
        description: '期間・時間帯からの一括生成と、カレンダー上の手動選択に対応します。',
      },
      {
        title: '候補追加と詳細時間調整',
        description: '作成後に候補を追加でき、日付先行型は同じURLのまま詳細時間調整へ進めます。',
      },
    ],
    action: {
      label: '日程調整を作成',
      href: '/create',
    },
  },
  {
    id: 'feature-respond',
    navLabel: '回答・共同編集',
    navDescription: 'ログイン不要の直感入力、24時間下書き保持、競合保護',
    title: 'ログイン不要の回答と共同編集',
    items: [
      {
        title: 'スマホ・PC両対応の操作',
        description: 'ドラッグ選択、曜日一括入力、△の時間帯まとめて指定で素早く回答できます。',
      },
      {
        title: '下書き保持と送信前確認',
        description: '入力途中の下書きを24時間復元し、送信前に選択日時を日付ごとに確認できます。',
      },
      {
        title: '同時編集時の競合保護',
        description:
          '他の更新と重なった場合は差分を比較し、入力内容を保ったまま編集を続けられます。',
      },
    ],
  },
  {
    id: 'feature-aggregate-finalize',
    navLabel: '集計・共有・確定',
    navDescription: 'ヒートマップ比較、条件付き共有、確定・解除とカレンダー出力',
    title: '集計・共有・確定・カレンダー連携',
    diagram: 'heatmap-finalize',
    items: [
      {
        title: 'ヒートマップとリスト表示',
        description:
          '人数の濃淡や△件数を比較し、ホバー・タップで参加者ごとの内訳とコメントを確認できます。',
      },
      {
        title: '条件付きの共通日程共有',
        description: '最低人数・連続時間・必須参加者を指定し、合う候補だけをテキスト共有できます。',
      },
      {
        title: '確定・解除とカレンダー出力',
        description: '日付のみ／日時付きの確定と解除、Google カレンダー・ICS 出力に対応します。',
      },
    ],
  },
  {
    id: 'feature-account-schedule',
    navLabel: 'アカウント・予定管理',
    navDescription: '履歴・お気に入り同期と自分の予定テンプレート取り込み',
    title: 'アカウント連携と自分の予定（任意）',
    items: [
      {
        title: '今年の振り返り動画',
        description: 'イベント履歴から作成・回答の記録を動画にまとめ、端末に保存できます。',
      },
      {
        title: '履歴とお気に入りの同期',
        description: 'Google ログインで閲覧履歴・お気に入りを端末間で引き継げます。',
      },
      {
        title: '予定テンプレートと自動取り込み',
        description: '登録した自分の予定を回答時に取り込み、回答から自分の予定へ保存もできます。',
      },
    ],
    action: {
      label: 'アカウント管理',
      href: '/account',
    },
  },
];

/** MCP 連携でできること */
export const MCP_CAPABILITIES: readonly string[] = [
  '本人のイベントを期間・名前・確定状態で検索し、確定日時を確認',
  '自分の予定と候補を見比べて回答を作成・更新（日付先行・日時先行対応）',
  '最大31日間の自分の予定を取得し、回答から自分の予定へ転記',
  '予定変更で変わる回答差分を事前プレビューし、確認後に一括反映',
];

/** 安全のため MCP からは制限していること */
export const MCP_LIMITATIONS: readonly string[] = [
  'イベントの作成・候補編集・確定・解除・削除は Web 画面のみ',
  '他人の回答や未紐づけ回答の参照・上書きは不可',
  '予定や回答の一括更新は必ず事前プレビューと本人確認が必要',
];

/** MCP 接続の基本3ステップ */
export const MCP_SETUP_STEPS: readonly McpSetupStep[] = [
  {
    step: '01',
    title: 'DaySynth で Google ログイン',
    description: '本人データのみ扱うため、先にログインして必要に応じて自分の予定を登録します。',
  },
  {
    step: '02',
    title: 'AI クライアントに URL と OAuth を設定',
    description:
      'カスタム MCP 設定でエンドポイント（/mcp）と事前登録済みの OAuth 情報を入力します。',
  },
  {
    step: '03',
    title: '認可画面でアクセス範囲を許可',
    description: '読み取り（daysynth.read）や更新（daysynth.write）を許可して接続完了です。',
  },
];

/** AI に接続手順や使い方を案内してもらうためのプロンプト例 */
export const MCP_PROMPT_EXAMPLES: readonly McpPromptExample[] = [
  {
    id: 'mcp-prompt-setup',
    title: '接続手順を AI に案内してもらう',
    prompt: `DaySynth の MCP サーバー（${MCP_ENDPOINT_URL}）を OAuth（事前登録済みのクライアントID・シークレット）で接続したいです。今使っているこのクライアントでの最新の接続手順、リダイレクトURIの確認方法、スコープ（daysynth.read / daysynth.write）の設定方法を順番に教えてください。`,
  },
  {
    id: 'mcp-prompt-troubleshoot',
    title: '接続できないときの確認ポイントを聞く',
    prompt: `DaySynth の MCP サーバー（${MCP_ENDPOINT_URL}）へ接続できません。OAuth 認証、リダイレクトURI、スコープ、クライアント側の対応条件やプランなど、確認すべき点をチェックリスト形式で教えてください。`,
  },
  {
    id: 'mcp-prompt-usage',
    title: '接続後にできることと頼み方を説明してもらう',
    prompt:
      '接続した DaySynth の MCP ツールでできること（イベント検索、回答登録、自分の予定の確認・反映）と、安全に使うための具体的な指示の例をわかりやすく教えてください。',
  },
  {
    id: 'mcp-prompt-action',
    title: '予定と見比べて回答を作る（接続後の実行例）',
    prompt:
      'DaySynth のイベント（イベントURL）の候補と自分の予定を見比べて、参加できる日時の回答案を作って。内容を確認してから保存して。',
  },
];
