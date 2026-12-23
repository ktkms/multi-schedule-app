export type CreateEventSuccessResult = {
  success: true;
  publicToken: string;
  adminToken: string;
  redirectUrl: string;
};

export type CreateEventErrorResult = {
  success: false;
  message: string;
};

export type CreateEventActionResult = CreateEventSuccessResult | CreateEventErrorResult;

export type SubmitAvailabilityWarningCode = 'POST_SYNC_PARTIAL_FAILURE';

export type SubmitAvailabilityActionResult =
  | {
      success: true;
      message: string;
      participantId?: string;
      warningCodes?: SubmitAvailabilityWarningCode[];
    }
  | {
      success: false;
      message: string;
    };


export type EventDate = {
  id: string;
  event_id: string;
  start_time: string; // ISO 8601形式のタイムスタンプ
  end_time: string; // ISO 8601形式のタイムスタンプ
  label?: string | undefined; // 任意のラベル
  created_at: string; // ISO 8601形式のタイムスタンプ
};

