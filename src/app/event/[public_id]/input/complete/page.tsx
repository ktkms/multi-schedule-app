import { redirect } from 'next/navigation';
import {
  getEvent,
  getMyLinkedParticipantIdForEvent,
  touchEventLastAccessedIfStale,
} from '@/lib/actions';
import { readDateFirstEvent } from '@/lib/date-first-service';
import DateFirstComplete from '@/components/date-first/complete';
import { getAuthSession } from '@/lib/auth';
import AnswerCompletePage from '@/components/sync/answer-complete-page';

type AnswerCompleteRouteProps = {
  params: Promise<{ public_id: string }>;
  searchParams: Promise<{ participant_id?: string; sync_warning?: string; kind?: string }>;
};

export default async function AnswerCompleteRoutePage({
  params,
  searchParams,
}: AnswerCompleteRouteProps) {
  const { public_id: publicId } = await params;
  const {
    participant_id: participantId = null,
    sync_warning: syncWarning,
    kind,
  } = await searchParams;
  const session = await getAuthSession();

  let event: Awaited<ReturnType<typeof getEvent>> | null = null;
  let dateFirstData: Awaited<ReturnType<typeof readDateFirstEvent>> = null;
  let linkedParticipantId: string | null = null;

  try {
    event = await getEvent(publicId);
    await touchEventLastAccessedIfStale(publicId);
    if (event.scheduling_mode === 'date_first') {
      dateFirstData = await readDateFirstEvent(publicId);
      if (dateFirstData && participantId && dateFirstData.participants.some((p) => p.id === participantId)) {
        linkedParticipantId = session?.user?.id
          ? await getMyLinkedParticipantIdForEvent(event.id)
          : null;
      }
    }
  } catch (error) {
    console.error('回答完了ページの初期化エラー:', error);
    redirect(`/event/${publicId}`);
  }

  if (!event) {
    redirect(`/event/${publicId}`);
  }

  if (event.scheduling_mode === 'date_first') {
    if (
      !dateFirstData ||
      !participantId ||
      !dateFirstData.participants.some((p) => p.id === participantId)
    ) {
      redirect(`/event/${publicId}`);
    }
    return (
      <DateFirstComplete
        data={dateFirstData}
        participantId={participantId}
        linkedParticipantId={linkedParticipantId}
        signedIn={Boolean(session?.user?.id)}
        kind={kind === 'times' ? 'times' : 'days'}
      />
    );
  }

  return (
    <AnswerCompletePage
      eventId={event.id}
      publicToken={publicId}
      participantId={participantId}
      isAuthenticated={Boolean(session?.user?.id)}
      syncWarning={syncWarning === 'partial' ? 'partial' : null}
    />
  );
}
