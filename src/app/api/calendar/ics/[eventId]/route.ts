import { NextRequest } from 'next/server';
import { handleCalendarExportRequest } from '@/lib/calendar-export';

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ eventId: string }> },
) {
  const { eventId } = await params;
  return handleCalendarExportRequest(request, eventId, { allowGoogleRedirect: false });
}
