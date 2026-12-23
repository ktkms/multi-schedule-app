import { NextRequest } from 'next/server';
import { handleCalendarExportRequest } from '@/lib/calendar-export';

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ event_id: string }> },
) {
  const { event_id: eventId } = await params;
  return handleCalendarExportRequest(request, eventId, { allowGoogleRedirect: true });
}
