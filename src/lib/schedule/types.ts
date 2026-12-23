import type { ScheduleBlock } from '@/lib/schedule-utils';

export type EventDateRange = {
  id: string;
  event_id?: string;
  start_time: string;
  end_time: string;
};

export type ScheduleContext = {
  isAuthenticated: boolean;
  hasSyncTargetEvents: boolean;
  lockedDateIds: string[];
  autoFillAvailabilities: Record<string, boolean>;
  dailyAutoFillDateIds: string[];
  overrideDateIds: string[];
  coveredDateIds: string[];
  uncoveredDateKeys: string[];
  uncoveredDayCount: number;
  requireWeeklyStep: boolean;
  hasAccountSeedData: boolean;
};

export type UserScheduleBlockRow = {
  id: string;
  start_time: string;
  end_time: string;
  availability: boolean;
  source: string;
  event_id: string | null;
  updated_at?: string;
};

export type UserScheduleBounds = {
  minStartTime: string | null;
  maxEndTime: string | null;
};

export type SyncPreviewDateRow = {
  eventDateId: string;
  startTime: string;
  endTime: string;
  currentAvailability: boolean;
  desiredAvailability: boolean;
  willChange: boolean;
  isProtected: boolean;
};

export type UserAvailabilitySyncPreviewEvent = {
  eventId: string;
  publicToken: string;
  title: string;
  isFinalized: boolean;
  changes: {
    total: number;
    availableToUnavailable: number;
    unavailableToAvailable: number;
    protected: number;
  };
  dates: SyncPreviewDateRow[];
};

export type UserAvailabilitySyncPreviewResult =
  | {
      success: true;
      events: UserAvailabilitySyncPreviewEvent[];
    }
  | {
      success: false;
      reason: 'unauthenticated';
      message: string;
      events: [];
    };


export type SyncPreviewBuildOptions = {
  targetEventIds?: string[];
  excludeEventId?: string;
  proposedBlocks?: ScheduleBlock[];
  strict?: boolean;
};

export type SyncPreviewLink = {
  event_id: string;
  participant_id: string;
};

export type SyncPreviewContext = {
  links: SyncPreviewLink[];
  eventsMap: Map<
    string,
    {
      id: string;
      title: string;
      public_token: string;
      is_finalized: boolean;
    }
  >;
  blocks: ScheduleBlock[];
  busyIntervals: Array<{ event_id: string; start_time: string; end_time: string }>;
  eventDatesByEventId: Map<string, EventDateRange[]>;
  protectedDateIdsByEventId: Map<string, Set<string>>;
  currentAvailabilitiesByParticipantId: Map<string, Map<string, boolean>>;
};

