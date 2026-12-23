/**
 * ブラウザのローカルストレージを使ったイベント閲覧・作成履歴管理ユーティリティ
 */

export interface EventHistoryItem {
  id: string; // イベントの公開ID
  title: string; // イベントのタイトル
  createdAt: string; // 作成日時またはアクセス日時（ISO文字列）
  isCreatedByMe: boolean; // 自分が作成したかどうか
  answeredByMe?: boolean; // 自分の回答が紐づいているかどうか
  myParticipantName?: string | null; // 自分の回答名
}

type StoredEventHistoryItem = EventHistoryItem & { adminToken?: string };

const EVENT_HISTORY_KEY = 'multi_schedule_event_history';
export const EVENT_HISTORY_DEFAULT_MAX_ITEMS = 10;
export const EVENT_HISTORY_SYNC_MAX_ITEMS = 30;

/** 過去のイベント履歴をローカルストレージから取得する。 */
export function getEventHistory(): EventHistoryItem[] {
  if (typeof window === 'undefined') return [];

  try {
    const historyJson = localStorage.getItem(EVENT_HISTORY_KEY);
    if (!historyJson) return [];

    const history = JSON.parse(historyJson) as StoredEventHistoryItem[];
    return history.map((item) => ({
      id: item.id,
      title: item.title,
      createdAt: item.createdAt,
      isCreatedByMe: Boolean(item.isCreatedByMe),
      answeredByMe: Boolean(item.answeredByMe),
      myParticipantName: item.myParticipantName ?? null,
    }));
  } catch (error) {
    console.error('イベント履歴の取得に失敗しました:', error);
    return [];
  }
}

/** イベントを履歴の先頭に追加する。 */
export function addEventToHistory(
  event: EventHistoryItem,
  maxItems = EVENT_HISTORY_DEFAULT_MAX_ITEMS,
): void {
  if (typeof window === 'undefined') return;

  try {
    let history = getEventHistory();
    history = history.filter((item) => item.id !== event.id);
    history.unshift(event);

    if (history.length > maxItems) {
      history = history.slice(0, maxItems);
    }

    localStorage.setItem(EVENT_HISTORY_KEY, JSON.stringify(history));
  } catch (error) {
    console.error('イベント履歴の保存に失敗しました:', error);
  }
}

/** イベント履歴を指定した配列で上書きする。 */
export function setEventHistory(history: EventHistoryItem[]): void {
  if (typeof window === 'undefined') return;

  try {
    localStorage.setItem(EVENT_HISTORY_KEY, JSON.stringify(history));
  } catch (error) {
    console.error('イベント履歴の上書きに失敗しました:', error);
  }
}

/** 特定のイベントを履歴から削除する。 */
export function removeEventFromHistory(eventId: string): void {
  if (typeof window === 'undefined') return;

  try {
    let history = getEventHistory();
    history = history.filter((item) => item.id !== eventId);
    localStorage.setItem(EVENT_HISTORY_KEY, JSON.stringify(history));
  } catch (error) {
    console.error('イベント履歴の削除に失敗しました:', error);
  }
}

/** 全てのイベント履歴を削除する。 */
export function clearEventHistory(): void {
  if (typeof window === 'undefined') return;

  try {
    localStorage.removeItem(EVENT_HISTORY_KEY);
  } catch (error) {
    console.error('イベント履歴のクリアに失敗しました:', error);
  }
}
