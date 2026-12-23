/**
 * 既存呼び出し元との互換性を維持するための共通ユーティリティ再エクスポートモジュール。
 * 新規コードでは date-format / supabase-pagination / event-history-storage を直接参照する。
 */

export {
  type TimeSlot,
  formatDate,
  formatDateTime,
  getDayOfWeek,
  formatDateWithDay,
  formatDateTimeWithDay,
  formatTime,
  formatGoogleCalendarDate,
  formatIcsDate,
  formatJapaneseDate,
  formatJapaneseDateTime,
  generateGoogleCalendarUrl,
} from './date-format';

export {
  type SupabaseQueryInterface,
  type SupabaseQueryResult,
  fetchAllPaginated,
  fetchAllPaginatedWithOrder,
} from './supabase-pagination';

export {
  type EventHistoryItem,
  EVENT_HISTORY_DEFAULT_MAX_ITEMS,
  EVENT_HISTORY_SYNC_MAX_ITEMS,
  getEventHistory,
  addEventToHistory,
  setEventHistory,
  removeEventFromHistory,
  clearEventHistory,
} from './event-history-storage';

/** UUIDを生成する（クライアント側での一時的なID生成用）。 */
export function generateUuid(): string {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function (c) {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}
