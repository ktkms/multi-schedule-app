/**
 * 日付・時刻フォーマットおよびカレンダーURL生成ユーティリティ
 */

// タイムスロットのインターフェース定義
export interface TimeSlot {
  date: Date;
  startTime: string; // HH:mm形式
  endTime: string; // HH:mm形式
}

// 日付を「YYYY/MM/DD」形式でフォーマットする
export function formatDate(date: Date | string): string {
  const d = typeof date === 'string' ? new Date(date) : date;
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}/${month}/${day}`;
}

// 日付を「YYYY/MM/DD HH:MM」形式でフォーマットする
export function formatDateTime(date: Date | string): string {
  const d = typeof date === 'string' ? new Date(date) : date;
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  const hours = String(d.getHours()).padStart(2, '0');
  const minutes = String(d.getMinutes()).padStart(2, '0');
  return `${year}/${month}/${day} ${hours}:${minutes}`;
}

// 曜日を取得する（日本語）
export function getDayOfWeek(date: Date | string): string {
  const d = typeof date === 'string' ? new Date(date) : date;
  const dayOfWeek = ['日', '月', '火', '水', '木', '金', '土'];
  return dayOfWeek[d.getDay()];
}

// 日付を「M/D (曜)」形式でフォーマットする
export function formatDateWithDay(date: Date | string): string {
  const d = typeof date === 'string' ? new Date(date) : date;
  const month = d.getMonth() + 1;
  const day = d.getDate();
  const dayOfWeek = getDayOfWeek(d);
  return `${month}/${day} (${dayOfWeek})`;
}

// 日付を「M/D (曜) HH:MM」形式でフォーマットする
export function formatDateTimeWithDay(date: Date | string): string {
  const d = typeof date === 'string' ? new Date(date) : date;
  const month = d.getMonth() + 1;
  const day = d.getDate();
  const dayOfWeek = getDayOfWeek(d);
  const hours = String(d.getHours()).padStart(2, '0');
  const minutes = String(d.getMinutes()).padStart(2, '0');
  return `${month}/${day} (${dayOfWeek}) ${hours}:${minutes}`;
}

// 時刻を「HH:MM」形式でフォーマットする
export function formatTime(date: Date | string): string {
  const d = typeof date === 'string' ? new Date(date) : date;
  const hours = String(d.getHours()).padStart(2, '0');
  const minutes = String(d.getMinutes()).padStart(2, '0');

  if (hours === '00' && minutes === '00') {
    return '00:00';
  }

  return `${hours}:${minutes}`;
}

/**
 * Googleカレンダー用の日時フォーマットに変換する（UTC形式）
 * 形式: YYYYMMDDTHHmmssZ
 */
export function formatGoogleCalendarDate(date: Date): string {
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, '0');
  const day = String(date.getUTCDate()).padStart(2, '0');
  const hours = String(date.getUTCHours()).padStart(2, '0');
  const minutes = String(date.getUTCMinutes()).padStart(2, '0');
  const seconds = String(date.getUTCSeconds()).padStart(2, '0');

  return `${year}${month}${day}T${hours}${minutes}${seconds}Z`;
}

/**
 * ICS形式の日時フォーマットに変換する（ローカル時刻）
 * 形式: YYYYMMDDTHHmmss
 */
export function formatIcsDate(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  const hours = String(date.getHours()).padStart(2, '0');
  const minutes = String(date.getMinutes()).padStart(2, '0');
  const seconds = String(date.getSeconds()).padStart(2, '0');

  return `${year}${month}${day}T${hours}${minutes}${seconds}`;
}

/**
 * 日付を日本語形式でフォーマットする (YYYY年MM月DD日(曜日))
 */
export function formatJapaneseDate(date: Date): string {
  const weekdays = ['日', '月', '火', '水', '木', '金', '土'];
  const year = date.getFullYear();
  const month = date.getMonth() + 1;
  const day = date.getDate();
  const weekday = weekdays[date.getDay()];

  return `${year}年${month}月${day}日(${weekday})`;
}

/**
 * 日時を日本語形式でフォーマットする (YYYY年MM月DD日(曜日) HH:mm)
 */
export function formatJapaneseDateTime(date: Date): string {
  const hours = date.getHours().toString().padStart(2, '0');
  const minutes = date.getMinutes().toString().padStart(2, '0');
  return `${formatJapaneseDate(date)} ${hours}:${minutes}`;
}

/**
 * Googleカレンダー予定作成画面のURLを生成する
 */
export function generateGoogleCalendarUrl({
  title,
  start,
  end,
  description = '',
  location = '',
}: {
  title: string;
  start: string;
  end: string;
  description?: string;
  location?: string;
}): string {
  const format = (iso: string) => formatGoogleCalendarDate(new Date(iso));
  const params = new URLSearchParams({
    text: title,
    dates: `${format(start)}/${format(end)}`,
    details: description,
    location,
  });
  return `https://calendar.google.com/calendar/r/eventedit?${params.toString()}`;
}
