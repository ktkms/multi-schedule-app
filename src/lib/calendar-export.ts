import { NextRequest, NextResponse } from 'next/server';
import { createSupabaseClient } from '@/lib/supabase';
import { dateFirstCalendarResponse } from '@/lib/date-first-calendar-response';

const JST_OFFSET_MS = 9 * 60 * 60 * 1000;
const CALENDAR_RESPONSE_HEADERS = {
  'Cache-Control': 'private, no-store',
  'Referrer-Policy': 'no-referrer',
} as const;

type CalendarIcsEvent = {
  startDate: Date;
  endDate: Date;
  title: string;
  description: string;
  eventId: string;
};

/** 実行環境のタイムゾーンに依存せず、日本時間（Asia/Tokyo）のコンパクト形式を返す。 */
export function formatJstCompactDateTime(date: Date): string {
  const jst = new Date(date.getTime() + JST_OFFSET_MS);
  const iso = jst.toISOString();
  return `${iso.slice(0, 10).replace(/-/g, '')}T${iso.slice(11, 19).replace(/:/g, '')}`;
}

/** RFC 5545 向けに UTC のコンパクト形式（末尾Z）を返す。 */
function formatUtcCompactDateTime(date: Date): string {
  return `${date.toISOString().slice(0, 19).replace(/[-:]/g, '')}Z`;
}

function escapeIcsValue(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/\r\n|\r|\n/g, '\\n')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,');
}

/** RFC 5545 の 75 オクテット折返し。UTF-8 のマルチバイト文字境界を分割しない。 */
function foldIcsLine(line: string): string {
  const encoder = new TextEncoder();
  let result = '';
  let current = '';
  let bytes = 0;
  for (const char of line) {
    const length = encoder.encode(char).length;
    if (bytes + length > 75) {
      result += `${current}\r\n`;
      current = ' ';
      bytes = 1;
    }
    current += char;
    bytes += length;
  }
  return result + current;
}

/** 確定済み日程リストから RFC 5545 準拠の ICS コンテンツを生成する。 */
export function generateIcsContent(events: CalendarIcsEvent[], now = new Date()): string {
  const dtStamp = formatUtcCompactDateTime(now);
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//DaySynth//JP',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VTIMEZONE',
    'TZID:Asia/Tokyo',
    'X-LIC-LOCATION:Asia/Tokyo',
    'BEGIN:STANDARD',
    'DTSTART:19700101T000000',
    'TZOFFSETFROM:+0900',
    'TZOFFSETTO:+0900',
    'TZNAME:JST',
    'END:STANDARD',
    'END:VTIMEZONE',
  ];

  for (const event of events) {
    lines.push(
      'BEGIN:VEVENT',
      `UID:${event.eventId}@daysynth.k-tkms.com`,
      `DTSTAMP:${dtStamp}`,
      `DTSTART;TZID=Asia/Tokyo:${formatJstCompactDateTime(event.startDate)}`,
      `DTEND;TZID=Asia/Tokyo:${formatJstCompactDateTime(event.endDate)}`,
      `SUMMARY:${escapeIcsValue(event.title)}`,
      `DESCRIPTION:${escapeIcsValue(event.description)}`,
      'END:VEVENT',
    );
  }

  lines.push('END:VCALENDAR');
  return `${lines.map(foldIcsLine).join('\r\n')}\r\n`;
}

function buildNumberedTitle(baseTitle: string, index: number, totalCount: number): string {
  return totalCount > 1 ? `${baseTitle} (${index + 1}/${totalCount})` : baseTitle;
}

/** 確定日程の Google カレンダー追加 URL または ICS ダウンロードレスポンスを返す共通ハンドラ。 */
export async function handleCalendarExportRequest(
  request: NextRequest,
  eventId: string,
  options: { allowGoogleRedirect: boolean },
): Promise<NextResponse> {
  try {
    const url = new URL(request.url);
    const isGoogleCalendar =
      options.allowGoogleRedirect && url.searchParams.get('googleCalendar') === 'true';
    const requestedDateId = url.searchParams.get('dateId');

    const supabase = createSupabaseClient();

    const { data: event, error: eventError } = await supabase
      .from('events')
      .select('id, title, description, is_finalized, public_token, scheduling_mode')
      .eq('id', eventId)
      .single();

    if (eventError || !event || !event.is_finalized) {
      return new NextResponse('イベントが見つからないか、まだ確定されていません', {
        status: 404,
      });
    }

    if (event.scheduling_mode === 'date_first') {
      return await dateFirstCalendarResponse(
        request,
        event.id,
        event.public_token,
        isGoogleCalendar,
      );
    }

    const { data: finalizedDates, error: finalizedError } = await supabase
      .from('finalized_dates')
      .select('event_date_id')
      .eq('event_id', eventId);

    let finalDateIds: string[] = [];
    if (!finalizedError && finalizedDates && finalizedDates.length > 0) {
      finalDateIds = finalizedDates.map((fd) => fd.event_date_id);
    } else {
      // 旧データ互換: finalized_dates にない場合は events.final_date_id を参照
      const { data: eventWithFinalDate } = await supabase
        .from('events')
        .select('final_date_id')
        .eq('id', eventId)
        .single();

      if (!eventWithFinalDate?.final_date_id) {
        return new NextResponse('確定された日程が見つかりません', {
          status: 404,
        });
      }
      finalDateIds = [eventWithFinalDate.final_date_id];
    }

    const { data: finalDates, error: dateError } = await supabase
      .from('event_dates')
      .select('id, start_time, end_time, label')
      .in('id', finalDateIds);

    if (dateError || !finalDates || finalDates.length === 0) {
      return new NextResponse('日程情報が見つかりません', {
        status: 404,
      });
    }

    const totalCount = finalDates.length;
    let targetIndex = 0;
    let targetDate = finalDates[0];
    if (requestedDateId) {
      const idx = finalDates.findIndex((d) => d.id === requestedDateId);
      if (idx !== -1) {
        targetIndex = idx;
        targetDate = finalDates[idx];
      }
    }

    if (isGoogleCalendar) {
      const startDate = new Date(targetDate.start_time);
      const endDate = new Date(targetDate.end_time);
      const googleParams = new URLSearchParams({
        action: 'TEMPLATE',
        text: buildNumberedTitle(event.title, targetIndex, totalCount),
        details: event.description || '',
        dates: `${formatJstCompactDateTime(startDate)}/${formatJstCompactDateTime(endDate)}`,
        ctz: 'Asia/Tokyo',
      });

      return NextResponse.redirect(
        `https://calendar.google.com/calendar/render?${googleParams.toString()}`,
        { headers: CALENDAR_RESPONSE_HEADERS },
      );
    }

    const targetDates = requestedDateId ? [targetDate] : finalDates;
    const icsContent = generateIcsContent(
      targetDates.map((date, index) => ({
        startDate: new Date(date.start_time),
        endDate: new Date(date.end_time),
        title: buildNumberedTitle(event.title, requestedDateId ? targetIndex : index, totalCount),
        description: event.description || '',
        eventId: `${event.id}-${date.id}`,
      })),
    );

    const safeTitle = event.title.replace(/[^\w\s]/gi, '').trim() || 'event';
    return new NextResponse(icsContent, {
      headers: {
        'Content-Type': 'text/calendar; charset=utf-8',
        'Content-Disposition': `attachment; filename="${safeTitle}.ics"`,
        ...CALENDAR_RESPONSE_HEADERS,
      },
    });
  } catch (error) {
    console.error('カレンダーデータ生成エラー:', error);
    return new NextResponse('カレンダーデータの生成に失敗しました', {
      status: 500,
    });
  }
}
