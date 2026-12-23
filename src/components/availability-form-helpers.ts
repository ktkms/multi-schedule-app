export interface AvailabilityFormProps {
  eventId: string;
  publicToken: string;
  eventDates: {
    id: string;
    start_time: string;
    end_time: string;
    label?: string;
  }[];
  // 既存の回答データがある場合はそれを受け取る
  initialParticipant?: {
    id: string;
    name: string;
    comment?: string | null;
  } | null;
  initialAvailabilities?: Record<string, boolean>;
  mode?: 'new' | 'edit';
  isAuthenticated?: boolean;
  userId?: string | null;
  hasSyncTargetEvents?: boolean;
  lockedDateIds?: string[];
  autoFillAvailabilities?: Record<string, boolean>;
  dailyAutoFillDateIds?: string[];
  overrideDateIds?: string[];
  coveredDateIds?: string[];
  uncoveredDateKeys?: string[];
  uncoveredDayCount?: number;
  requireWeeklyStep?: boolean;
  hasAccountSeedData?: boolean;
}

export type WeekDay = '月' | '火' | '水' | '木' | '金' | '土' | '日';
export type WeekDaySchedule = {
  selected: boolean;
  timeSlots: Record<string, boolean>;
};
export type CellStatus = 'available' | 'unavailable' | 'empty';
export type WizardStep = 1 | 2 | 3 | 4;
export const DRAFT_MAX_AGE_MS = 24 * 60 * 60 * 1000;


/** ドラフトを保存する sessionStorage キーを生成する。 */
export function buildAvailabilityDraftKey({
  eventId,
  isAuthenticated,
  userId,
  participantId,
}: {
  eventId: string;
  isAuthenticated: boolean;
  userId?: string | null;
  participantId?: string | null;
}): string {
  const scope = isAuthenticated ? `account:${userId ?? 'unknown'}` : 'guest';
  return `availability-draft:${eventId}:${scope}:${participantId ?? 'new'}`;
}
