import React from 'react';

// ダークテーマと判定する候補名一覧（next-themesのresolvedThemeを想定）
export const DARK_THEME_NAMES = new Set([
  'dark',
  'night',
  'dracula',
  'dim',
  'business',
  'forest',
  'coffee',
  'black',
  'sunset',
  'halloween',
  'luxury',
  'lofi',
]);
export const HEATMAP_CELL_RADIUS = '0.4rem';
export const HEATMAP_JOIN_BLEED_PX = 1;
export const HEATMAP_FADE_TRANSITION = 'background-color 220ms ease, filter 220ms ease, color 220ms ease';
export const MOBILE_WEEKDAY_FORMATTER = new Intl.DateTimeFormat('ja-JP', { weekday: 'short' });

/**
 * テーマ名からダークテーマかどうかを判定する
 * @param themeName テーマ名（null/undefined許容）
 * @returns true: ダーク、false: ライト、null: 判定不能
 */
export const evaluateDarkThemeByName = (themeName: string | null | undefined): boolean | null => {
  if (!themeName) {
    return null;
  }

  const normalized = themeName.toLowerCase().trim();
  if (!normalized) {
    return null;
  }

  const tokens = normalized.split(/\s+/).filter(Boolean);
  if (tokens.length === 0) {
    return null;
  }

  if (tokens.some((token) => token === 'system')) {
    return null;
  }

  if (tokens.some((token) => DARK_THEME_NAMES.has(token))) {
    return true;
  }

  if (tokens.some((token) => token === 'light' || token === 'cupcake')) {
    return false;
  }

  return null;
};

/**
 * OSのカラースキーム設定からダークテーマかどうかを取得する
 * @returns ダークテーマならtrue
 */
export const prefersDarkColorScheme = (): boolean => {
  if (typeof window === 'undefined' || !('matchMedia' in window)) {
    return false;
  }

  return window.matchMedia('(prefers-color-scheme: dark)').matches;
};

/**
 * 過去日程の列に適用するビジュアルパレットを取得する
 * @param isDarkTheme ダークテーマかどうか
 * @returns 過去日程用の配色設定
 */
export const createPastColumnPalette = (isDarkTheme: boolean) => ({
  // ダークは従来通り、ライトはグレー系に変更
  headerBaseColor: isDarkTheme ? 'rgba(17, 24, 39, 0.82)' : 'rgba(220, 220, 220, 0.9)',
  headerGradientTop: isDarkTheme ? 'rgba(17, 24, 39, 0.9)' : 'rgba(220, 220, 220, 0.95)',
  headerGradientBottom: isDarkTheme ? 'rgba(17, 24, 39, 0.78)' : 'rgba(200, 200, 200, 0.82)',
  headerTextColor: isDarkTheme ? 'rgba(226, 232, 240, 0.85)' : 'rgba(100, 100, 100, 0.85)',
  columnBaseLayer: isDarkTheme
    ? 'linear-gradient(0deg, rgba(30, 41, 59, 0.32), rgba(30, 41, 59, 0.32))'
    : 'linear-gradient(0deg, rgba(220, 220, 220, 0.6), rgba(220, 220, 220, 0.6))',
  columnBaseLayerMuted: isDarkTheme
    ? 'linear-gradient(0deg, rgba(30, 41, 59, 0.38), rgba(30, 41, 59, 0.38))'
    : 'linear-gradient(0deg, rgba(180, 180, 180, 0.52), rgba(180, 180, 180, 0.52))',
  baseOverlay: isDarkTheme ? 'rgba(15, 23, 42, 0.24)' : 'rgba(160, 160, 160, 0.14)',
  emphasizedOverlay: isDarkTheme ? 'rgba(15, 23, 42, 0.34)' : 'rgba(160, 160, 160, 0.2)',
});

export interface HeatmapViewProps {
  uniqueDates: Array<{
    date: string;
    dateObj: Date;
  }>;
  uniqueTimeSlots: Array<{
    slotKey: string;
    startTime: string;
    endTime: string;
    timeObj: Date;
    labels: string[];
  }>;
  heatmapData: Map<
    string,
    {
      dateId: string;
      availableCount: number;
      unavailableCount: number;
      heatmapLevel: number;
      isSelected: boolean;
      totalResponses: number;
    }
  >;
  maxAvailable: number;
  onPointerTooltipStart: (e: React.PointerEvent<Element>, dateId: string) => void;
  onPointerTooltipEnd: (e: React.PointerEvent<Element>, dateId: string) => void;
  onPointerTooltipClick: (
    e: React.PointerEvent<Element> | React.KeyboardEvent<Element>,
    dateId: string,
  ) => void;
  isDragging?: boolean;
  /** カラー表示する最小参加人数 */
  minColoredCount: number;
  /** スライダー変更時のハンドラ */
  onMinColoredCountChange?: (count: number) => void;
  /** 過去日程をグレースケールで表示するか */
  isPastEventGrayscaleEnabled: boolean;
  /** 過去日程のグレースケール設定変更時のハンドラ */
  onPastEventGrayscaleToggle?: (enabled: boolean) => void;
}

export type HeatmapCellVisual = {
  dateId: string;
  isSelected: boolean;
  availableCount: number;
  hasData: boolean;
  hasResponses: boolean;
  isPastColumnGrayscale: boolean;
  lineColor: string;
  lineTone: 'none' | 'neutral' | 'primary' | 'past';
  boundarySignature: string;
  cellStyle: React.CSSProperties;
  countTextClass: string;
  joinKey: string | null;
};

export type HeatmapCellShape = {
  cornerClass: string;
  cornerStyle: React.CSSProperties;
  joinsTop: boolean;
  joinsBottom: boolean;
  joinsLeft: boolean;
  joinsRight: boolean;
  raisedTopVisual: HeatmapCellVisual | null;
  raisedBottomVisual: HeatmapCellVisual | null;
  raisedLeftVisual: HeatmapCellVisual | null;
  raisedRightVisual: HeatmapCellVisual | null;
};

export type HeatmapDateColumn = HeatmapViewProps['uniqueDates'][number];
export type HeatmapTimeSlot = HeatmapViewProps['uniqueTimeSlots'][number];

/**
 * ヒートマップセルキーを生成する
 * @param date 日付文字列
 * @param slotKey 時間帯キー
 * @returns セルキー
 */
export const getHeatmapCellKey = (date: string, slotKey: string): string => `${date}_${slotKey}`;

/**
 * 2つのセルが角丸連結できるか判定する
 * @param current 現在セルの見た目情報
 * @param neighbor 隣接セルの見た目情報
 * @returns 連結可能ならtrue
 */
export const canJoinCellVisual = (
  current: HeatmapCellVisual | undefined,
  neighbor: HeatmapCellVisual | undefined,
): boolean => {
  return (
    current !== undefined &&
    neighbor !== undefined &&
    current.joinKey !== null &&
    current.joinKey === neighbor.joinKey
  );
};

/**
 * セルが有色（回答あり）かどうかを判定する
 * @param visual セル見た目情報
 * @returns 有色セルならtrue
 */
export const isColoredCellVisual = (visual: HeatmapCellVisual | undefined): boolean => {
  return visual !== undefined && visual.hasData && visual.hasResponses;
};

/**
 * 上辺の背景抜け補正を描画するか判定する
 * @param isDarkTheme ダークテーマかどうか
 * @param hasBoundaryLine 境界線が表示されるか
 * @param current 現在セルの見た目情報
 * @param top 上側セルの見た目情報
 * @param joinsTop 上側セルと連結するか
 * @param isTopRaisedOverCurrent 上側セルが現在セルより上に載るか
 * @returns 補正を描画するならtrue
 */
export const shouldRenderJoinBleedOnTop = ({
  isDarkTheme,
  hasBoundaryLine,
  current,
  top,
  joinsTop,
  isTopRaisedOverCurrent,
}: {
  isDarkTheme: boolean;
  hasBoundaryLine: boolean;
  current: HeatmapCellVisual;
  top: HeatmapCellVisual | undefined;
  joinsTop: boolean;
  isTopRaisedOverCurrent: boolean;
}): boolean => {
  if (hasBoundaryLine) {
    return false;
  }

  // ライトテーマでは有色セル同士の境界を優先して補正
  if (!isDarkTheme) {
    return isColoredCellVisual(current) && isColoredCellVisual(top);
  }

  // ダークテーマでは従来通り、連結中かつ上載りでない境界のみ補正
  return current.hasData && joinsTop && !isTopRaisedOverCurrent;
};

/**
 * 角丸連結状態からセルの角丸クラスを解決する
 * @param joinsTop 上側セルと連結するか
 * @param joinsBottom 下側セルと連結するか
 * @param joinsLeft 左側セルと連結するか
 * @param joinsRight 右側セルと連結するか
 * @returns 適用するTailwind角丸クラス
 */
export const resolveCornerClass = ({
  joinsTop,
  joinsBottom,
  joinsLeft,
  joinsRight,
}: {
  joinsTop: boolean;
  joinsBottom: boolean;
  joinsLeft: boolean;
  joinsRight: boolean;
}): string => {
  const classes: string[] = [];
  if (!joinsTop && !joinsLeft) classes.push(`rounded-tl-[${HEATMAP_CELL_RADIUS}]`);
  if (!joinsTop && !joinsRight) classes.push(`rounded-tr-[${HEATMAP_CELL_RADIUS}]`);
  if (!joinsBottom && !joinsLeft) classes.push(`rounded-bl-[${HEATMAP_CELL_RADIUS}]`);
  if (!joinsBottom && !joinsRight) classes.push(`rounded-br-[${HEATMAP_CELL_RADIUS}]`);
  return classes.length > 0 ? classes.join(' ') : 'rounded-none';
};

/**
 * 角丸連結状態からセルの角丸スタイルを解決する
 * @param joinsTop 上側セルと連結するか
 * @param joinsBottom 下側セルと連結するか
 * @param joinsLeft 左側セルと連結するか
 * @param joinsRight 右側セルと連結するか
 * @returns インライン角丸スタイル
 */
export const resolveCornerStyle = ({
  joinsTop,
  joinsBottom,
  joinsLeft,
  joinsRight,
}: {
  joinsTop: boolean;
  joinsBottom: boolean;
  joinsLeft: boolean;
  joinsRight: boolean;
}): React.CSSProperties => {
  const radius = HEATMAP_CELL_RADIUS;
  return {
    borderTopLeftRadius: !joinsTop && !joinsLeft ? radius : '0px',
    borderTopRightRadius: !joinsTop && !joinsRight ? radius : '0px',
    borderBottomLeftRadius: !joinsBottom && !joinsLeft ? radius : '0px',
    borderBottomRightRadius: !joinsBottom && !joinsRight ? radius : '0px',
  };
};

/**
 * 角丸と重なり表現を同時に計算する
 * @param cellVisuals セル見た目情報
 * @param uniqueDates 日付列
 * @param uniqueTimeSlots 時間帯行
 * @returns セルごとの描画形状
 */
export const buildCellShapeMap = ({
  cellVisuals,
  uniqueDates,
  uniqueTimeSlots,
}: {
  cellVisuals: Map<string, HeatmapCellVisual>;
  uniqueDates: HeatmapDateColumn[];
  uniqueTimeSlots: HeatmapTimeSlot[];
}): Map<string, HeatmapCellShape> => {
  const fallbackRadiusClass = `rounded-[${HEATMAP_CELL_RADIUS}]`;
  const fallbackCornerStyle: React.CSSProperties = {
    borderRadius: HEATMAP_CELL_RADIUS,
  };
  const shapeMap = new Map<string, HeatmapCellShape>();

  uniqueTimeSlots.forEach((timeSlot, rowIndex) => {
    uniqueDates.forEach((dateInfo, colIndex) => {
      const key = getHeatmapCellKey(dateInfo.date, timeSlot.slotKey);
      const current = cellVisuals.get(key);
      if (!current || current.joinKey === null) {
        shapeMap.set(key, {
          cornerClass: fallbackRadiusClass,
          cornerStyle: fallbackCornerStyle,
          joinsTop: false,
          joinsBottom: false,
          joinsLeft: false,
          joinsRight: false,
          raisedTopVisual: null,
          raisedBottomVisual: null,
          raisedLeftVisual: null,
          raisedRightVisual: null,
        });
        return;
      }

      const topKey =
        rowIndex > 0
          ? getHeatmapCellKey(dateInfo.date, uniqueTimeSlots[rowIndex - 1].slotKey)
          : null;
      const bottomKey =
        rowIndex < uniqueTimeSlots.length - 1
          ? getHeatmapCellKey(dateInfo.date, uniqueTimeSlots[rowIndex + 1].slotKey)
          : null;
      const leftKey =
        colIndex > 0 ? getHeatmapCellKey(uniqueDates[colIndex - 1].date, timeSlot.slotKey) : null;
      const rightKey =
        colIndex < uniqueDates.length - 1
          ? getHeatmapCellKey(uniqueDates[colIndex + 1].date, timeSlot.slotKey)
          : null;

      const top = topKey ? cellVisuals.get(topKey) : undefined;
      const bottom = bottomKey ? cellVisuals.get(bottomKey) : undefined;
      const left = leftKey ? cellVisuals.get(leftKey) : undefined;
      const right = rightKey ? cellVisuals.get(rightKey) : undefined;

      let joinsTop = canJoinCellVisual(current, top);
      let joinsLeft = canJoinCellVisual(current, left);
      let joinsRight = canJoinCellVisual(current, right);
      let joinsBottom = canJoinCellVisual(current, bottom);

      // 「上に載る」段差レイヤーは上下左右すべて無効化する。
      // 重ね塗りによる色の濃化を抑え、セル単位の濃淡を素直に読み取れる見た目を優先する。
      const shouldRaiseTop = false;
      const shouldRaiseBottom = false;
      const shouldRaiseLeft = false;
      const shouldRaiseRight = false;
      if (shouldRaiseTop) {
        joinsTop = false;
      }
      if (shouldRaiseBottom) {
        joinsBottom = false;
      }
      if (shouldRaiseLeft) {
        joinsLeft = false;
      }
      if (shouldRaiseRight) {
        joinsRight = false;
      }

      const cornerFlags = {
        joinsTop,
        joinsBottom,
        joinsLeft,
        joinsRight,
      };
      shapeMap.set(key, {
        cornerClass: resolveCornerClass(cornerFlags),
        cornerStyle: resolveCornerStyle(cornerFlags),
        joinsTop,
        joinsBottom,
        joinsLeft,
        joinsRight,
        raisedTopVisual: shouldRaiseTop ? (top ?? null) : null,
        raisedBottomVisual: shouldRaiseBottom ? (bottom ?? null) : null,
        raisedLeftVisual: shouldRaiseLeft ? (left ?? null) : null,
        raisedRightVisual: shouldRaiseRight ? (right ?? null) : null,
      });
    });
  });

  return shapeMap;
};

