import 'server-only';
import { createSupabaseAdmin } from '../supabase';
import { getAuthSession } from '@/lib/auth';
import { upsertUserEventLink } from '@/lib/schedule-actions';

/**
 * 参加者IDを指定して回答をアカウントに紐づける
 */
export async function linkMyParticipantAnswerById({
  eventId,
  participantId,
  confirmNameMismatch: _confirmNameMismatch,
}: {
  eventId: string;
  participantId: string;
  confirmNameMismatch?: boolean;
}): Promise<{ success: boolean; message: string; requiresConfirmation?: boolean }> {
  const session = await getAuthSession();
  const userId = session?.user?.id;
  if (!userId) {
    return { success: false, message: 'ログインが必要です' };
  }

  if (!eventId || !participantId) {
    return { success: false, message: 'イベントまたは参加者が不正です' };
  }

  try {
    const supabase = createSupabaseAdmin();
    const { data: participant, error: participantError } = await supabase
      .from('participants')
      .select('id,event_id,name')
      .eq('id', participantId)
      .eq('event_id', eventId)
      .maybeSingle();

    if (participantError || !participant) {
      return { success: false, message: '指定した回答が見つかりません' };
    }

    const { data: existingLink, error: existingLinkError } = await supabase
      .from('user_event_links')
      .select('user_id')
      .eq('participant_id', participantId)
      .maybeSingle();

    if (existingLinkError) {
      console.error('既存紐づけ確認エラー:', existingLinkError);
      return { success: false, message: '回答の確認に失敗しました' };
    }

    if (existingLink?.user_id && existingLink.user_id !== userId) {
      return {
        success: false,
        message: 'この回答はすでに別アカウントに紐づいています',
      };
    }

    const linkResult = await upsertUserEventLink({
      userId,
      eventId,
      participantId,
    });
    if (!linkResult.success) {
      if (linkResult.code === '23505') {
        return {
          success: false,
          message: 'この回答はすでに別アカウントに紐づいています',
        };
      }
      return {
        success: false,
        message: linkResult.message ?? '回答の紐づけに失敗しました',
      };
    }

    return { success: true, message: '回答をアカウントに紐づけました' };
  } catch (error) {
    console.error('回答ID紐づけエラー:', error);
    return { success: false, message: '回答の紐づけに失敗しました' };
  }
}

/**
 * 指定したイベントの回答紐づけを解除する
 */
export async function unlinkMyParticipantAnswerByEventPublicToken(
  eventPublicToken: string,
): Promise<{ success: boolean; message: string }> {
  const session = await getAuthSession();
  const userId = session?.user?.id;
  if (!userId) {
    return { success: false, message: 'ログインが必要です' };
  }

  if (!eventPublicToken) {
    return { success: false, message: 'イベントが不正です' };
  }

  try {
    const supabase = createSupabaseAdmin();
    const { data: event, error: eventError } = await supabase
      .from('events')
      .select('id')
      .eq('public_token', eventPublicToken)
      .maybeSingle();

    if (eventError || !event?.id) {
      return { success: false, message: '対象イベントが見つかりません' };
    }

    const linkResult = await upsertUserEventLink({
      userId,
      eventId: event.id,
      participantId: null,
    });

    if (!linkResult.success) {
      return {
        success: false,
        message: linkResult.message ?? '回答紐づけの解除に失敗しました',
      };
    }

    return { success: true, message: '回答の紐づけを解除しました' };
  } catch (error) {
    console.error('回答紐づけ解除エラー:', error);
    return { success: false, message: '回答紐づけの解除に失敗しました' };
  }
}

/**
 * ログインユーザーに紐づく、このイベントの参加者IDを取得する
 */
export async function getMyLinkedParticipantIdForEvent(eventId: string): Promise<string | null> {
  const session = await getAuthSession();
  const userId = session?.user?.id;
  if (!userId || !eventId) return null;

  try {
    const supabase = createSupabaseAdmin();
    const { data, error } = await supabase
      .from('user_event_links')
      .select('participant_id')
      .eq('user_id', userId)
      .eq('event_id', eventId)
      .maybeSingle();

    if (error) {
      console.error('紐づき回答取得エラー:', error);
      return null;
    }

    return data?.participant_id ?? null;
  } catch (error) {
    console.error('紐づき回答取得例外:', error);
    return null;
  }
}

