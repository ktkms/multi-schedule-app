import 'server-only';
import { cache } from 'react';
import { createSupabaseAdmin } from '../supabase';
import { EventFetchError, EventNotFoundError } from '../errors';
import { fetchAllPaginatedWithOrder } from '../supabase-pagination';
import type { Database } from '../database.types';
import type { EventDate } from './types';

/**
 * 特定の参加者IDに基づいて参加者情報と回答を取得する
 */
export async function getParticipantById(participantId: string, eventId: string) {
  const supabase = createSupabaseAdmin();

  // 参加者情報を取得
  const { data: participant, error: participantError } = await supabase
    .from('participants')
    .select('*')
    .eq('id', participantId)
    .eq('event_id', eventId)
    .single();

  if (participantError || !participant) {
    console.error('参加者取得エラー:', participantError);
    return null;
  }

  // 参加者の回答を取得
  let availabilities: Array<{ id: string; event_date_id: string; availability: boolean }>;
  try {
    const query = supabase
      .from('availabilities')
      .select('id,event_date_id,availability')
      .eq('participant_id', participantId)
      .eq('event_id', eventId);
    availabilities = await fetchAllPaginatedWithOrder(
      query,
      'created_at',
    );
  } catch (error) {
    console.error('回答取得エラー:', error);
    return null;
  }

  // 回答をイベント日付IDでマップ化
  const availabilityMap = availabilities.reduce(
    (acc, item) => {
      acc[item.event_date_id] = item.availability;
      return acc;
    },
    {} as Record<string, boolean>,
  );

  return {
    participant: redactCreationRequest(participant),
    availabilityMap,
  };
}

/**
 * 公開トークンからイベント情報を取得する
 *
 * @param publicToken - イベントの公開トークン
 * @throws {EventNotFoundError} イベントが存在しない場合
 * @throws {EventFetchError} Supabase からの取得に失敗した場合
 */
export async function getEvent(publicToken: string) {
  return getCachedEvent(publicToken);
}

/**
 * 公開トークンからイベント情報を取得する内部関数
 * 同一リクエスト内の重複取得を避けるため、cache()でラップして利用する。
 *
 * @param {string} publicToken - イベントの公開トークン
 * @returns {Promise<Database['public']['Tables']['events']['Row']>} イベント情報
 * @throws {EventNotFoundError} イベントが存在しない場合
 * @throws {EventFetchError} Supabase からの取得に失敗した場合
 */
const fetchEventByPublicToken = async (
  publicToken: string,
): Promise<Database['public']['Tables']['events']['Row']> => {
  const supabase = createSupabaseAdmin();

  // イベントを取得
  const { data, error } = await supabase
    .from('events')
    .select('*')
    .eq('public_token', publicToken)
    .single();

  if (error) {
    console.error('イベント取得エラー:', error);
    // 行が見つからない場合は NotFoundError を投げる
    if (error.code === 'PGRST116' || error.message.includes('no rows')) {
      throw new EventNotFoundError();
    }
    throw new EventFetchError(error.message);
  }

  if (!data) {
    // data が null の場合も NotFound とみなす
    throw new EventNotFoundError();
  }

  return redactCreationRequest(data);
};

/** 作成要求の再送照合に使う内部値は、公開リンクの取得結果へ転送しない。 */
function redactCreationRequest<T extends object>(row: T): T {
  return {
    ...row,
    ...('creation_request_id' in row ? { creation_request_id: null } : {}),
    ...('creation_payload_hash' in row ? { creation_payload_hash: null } : {}),
  };
}

const getCachedEvent = cache(fetchEventByPublicToken);

/**
 * イベントの最終アクセス時刻を、一定時間以上経過している場合のみ更新する
 *
 * @param {string} publicToken - イベントの公開トークン
 * @param {number} minIntervalMinutes - 更新間隔（分）
 * @returns {Promise<void>} 更新処理の完了
 */
export async function touchEventLastAccessedIfStale(
  publicToken: string,
  minIntervalMinutes = 15,
): Promise<void> {
  if (!publicToken) return;

  const supabase = createSupabaseAdmin();
  const now = new Date();
  const { data: eventRow, error: fetchError } = await supabase
    .from('events')
    .select('id,last_accessed_at')
    .eq('public_token', publicToken)
    .maybeSingle();
  if (fetchError) {
    console.error('イベント最終アクセス取得エラー:', fetchError);
    return;
  }
  if (!eventRow) {
    return;
  }

  const lastAccessedTime = eventRow.last_accessed_at
    ? new Date(eventRow.last_accessed_at).getTime()
    : null;
  const minIntervalMs = Math.max(minIntervalMinutes, 0) * 60 * 1000;
  if (lastAccessedTime !== null && now.getTime() - lastAccessedTime < minIntervalMs) {
    return;
  }

  const { error: updateError } = await supabase
    .from('events')
    .update({ last_accessed_at: now.toISOString() })
    .eq('id', eventRow.id);
  if (updateError) {
    console.error('イベント最終アクセス更新エラー:', updateError);
  }
}

/**
 * イベントIDに基づいて参加者一覧を取得する
 */
export async function getParticipants(
  eventId: string,
): Promise<Database['public']['Tables']['participants']['Row'][]> {
  const supabase = createSupabaseAdmin();

  try {
    const query = supabase.from('participants').select('*').eq('event_id', eventId);

    const participants = await fetchAllPaginatedWithOrder<
      Database['public']['Tables']['participants']['Row']
    >(query, 'created_at', {
      ascending: true,
    });
    return participants.map(redactCreationRequest);
  } catch (error) {
    console.error('参加者一覧取得エラー:', error);
    return [];
  }
}

/**
 * イベントの全回答データを取得する
 */
export async function getAvailabilities(
  eventId: string,
): Promise<Database['public']['Tables']['availabilities']['Row'][]> {
  const supabase = createSupabaseAdmin();

  try {
    const query = supabase.from('availabilities').select('*').eq('event_id', eventId);

    return await fetchAllPaginatedWithOrder<Database['public']['Tables']['availabilities']['Row']>(
      query,
      'created_at',
      {
        ascending: true,
      },
    );
  } catch (error) {
    console.error('回答データ取得エラー:', error);
    return [];
  }
}

/**
 * 確定した日程IDのリストを取得する
 */
export async function getFinalizedDateIds(eventId: string, finalDateId: string | null) {
  const supabase = createSupabaseAdmin();

  let data: Array<{ event_date_id: string }>;
  try {
    const query = supabase.from('finalized_dates').select('event_date_id').eq('event_id', eventId);
    data = await fetchAllPaginatedWithOrder(
      query,
      'created_at',
    );
  } catch (error) {
    console.error('確定日程取得エラー:', error);

    // 互換性のため、エラーが発生した場合やデータがない場合は
    // 古い形式（final_date_id）を使用
    if (finalDateId) {
      return [finalDateId];
    }

    return [];
  }

  if (data.length > 0) {
    // event_date_idの配列を返す
    return data.map((item) => item.event_date_id);
  } else if (finalDateId) {
    // 旧形式の互換性のため、finalized_dates テーブルにデータがない場合は
    // final_date_id があれば使用
    return [finalDateId];
  }

  // event.is_finalizedがtrueかつfinalDateIdが存在する場合は必ず返す
  if (data.length === 0 && finalDateId) {
    return [finalDateId];
  }

  return [];
}

// EventDate 型はテーブル定義に合わせてください

/**
 * イベントIDに基づいて、Supabaseの1000件制限を超えて全件取得する
 */
export async function getEventDates(eventId: string): Promise<EventDate[]> {
  const supabase = createSupabaseAdmin();
  const pageSize = 1000; // 1ページあたり取得件数
  let page = 0; // ページカウンタ
  let allDates: EventDate[] = [];

  while (true) {
    const from = page * pageSize;
    const to = from + pageSize - 1;

    const { data, error } = await supabase
      .from('event_dates')
      .select('*')
      .eq('event_id', eventId)
      .order('start_time', { ascending: true })
      .range(from, to);

    if (error) {
      console.error('イベント日程取得エラー:', error);
      break; // エラー時はループを抜けてこれまでの結果を返す
    }
    if (!data || data.length === 0) {
      break; // 取得データが空なら最後のページに到達
    }

    // Supabaseの型ではlabelがstring | nullのためnullを除外して結合
    allDates = allDates.concat(
      data.map((d) => ({
        ...d,
        label: d.label ?? undefined,
      })),
    );

    if (data.length < pageSize) {
      // 取得件数が pageSize 未満ならもう次ページは無い
      break;
    }
    page++;
  }

  return allDates;
}


/**
 * イベントURLから参加情報を取得
 */
export async function getEventInfoFromUrl(eventUrl: string) {
  try {
    let publicToken = eventUrl.trim();

    if (publicToken.includes('/')) {
      const urlParts = publicToken.split('/');
      publicToken = urlParts[urlParts.length - 1];

      if (publicToken.includes('?')) {
        publicToken = publicToken.split('?')[0];
      }
    }

    if (!publicToken || publicToken.length < 5) {
      return { success: false, message: '無効なイベントURLまたはトークンです' };
    }

    const supabase = createSupabaseAdmin();

    const { data: event, error: eventError } = await supabase
      .from('events')
      .select('id, title, public_token, created_at')
      .eq('public_token', publicToken)
      .single();

    if (eventError || !event) {
      console.error('Event retrieval error:', eventError);
      return { success: false, message: 'イベントが見つかりません' };
    }

    const eventDatesQuery = supabase
      .from('event_dates')
      .select('id, start_time, end_time')
      .eq('event_id', event.id);
    const eventDates = await fetchAllPaginatedWithOrder<{
      id: string;
      start_time: string;
      end_time: string;
    }>(eventDatesQuery, 'start_time');

    return {
      success: true,
      event,
      eventDates,
    };
  } catch (err) {
    console.error('Error in getEventInfoFromUrl:', err);
    return {
      success: false,
      message: err instanceof Error ? err.message : '予期せぬエラーが発生しました',
    };
  }
}


/**
 * 参加者名の重複チェック
 */
export async function checkParticipantExists(eventId: string, name: string) {
  try {
    if (!eventId || !name.trim()) {
      return { exists: false };
    }
    const supabase = createSupabaseAdmin();
    const { data, error } = await supabase
      .from('participants')
      .select('id')
      .eq('event_id', eventId)
      .eq('name', name.trim())
      .maybeSingle();
    if (error) {
      console.error('参加者検索エラー:', error);
      return { exists: false };
    }
    return { exists: !!data };
  } catch (err) {
    console.error('checkParticipantExists error:', err);
    return { exists: false };
  }
}
