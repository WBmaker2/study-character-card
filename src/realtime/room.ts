import { emptyTypeCounts, sanitizeCount } from '../domain/distribution';
import { TYPE_CODES, type TypeCode } from '../domain/types';

/**
 * Phase 4(선택): 여러 기기에서 익명 유형을 모으는 실시간 학급 분포.
 *
 * 기본 빌드는 서버 설정이 없으므로 네트워크 요청 0건(connect-src 'none')으로 동작하고,
 * 학급 분포는 한 기기 집계로 완전하게 동작한다.
 * 빌드 시 VITE_SUPABASE_URL·VITE_SUPABASE_ANON_KEY를 설정하면
 * docs/supabase/0001_class_rooms.sql의 RPC(class_create_room, class_tally, class_add_type,
 * class_close_room)를 호출하는 실시간 방을 켤 수 있다.
 * 연결이 실패하면 언제나 "한 기기 집계로 계속하기"로 돌아온다.
 */

/** 6자리 방 코드 후보. O/0/I/1은 헷갈리기 쉬워 뺀다. */
export const ROOM_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const ROOM_CODE_LENGTH = 6;

export function generateRoomCode(random: () => number = Math.random): string {
  let code = '';
  for (let index = 0; index < ROOM_CODE_LENGTH; index += 1) {
    const pick = Math.floor(random() * ROOM_CODE_ALPHABET.length) % ROOM_CODE_ALPHABET.length;
    code += ROOM_CODE_ALPHABET[pick];
  }
  return code;
}

export function isValidRoomCode(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    value.length === ROOM_CODE_LENGTH &&
    [...value].every((char) => ROOM_CODE_ALPHABET.includes(char))
  );
}

export type LiveRoomAvailability =
  | { available: true; endpoint: string; anonKey: string }
  | { available: false; reason: 'not-configured' | 'invalid-config' };

export interface RoomEnv {
  VITE_SUPABASE_URL?: string;
  VITE_SUPABASE_ANON_KEY?: string;
}

/** 환경 변수에서 실시간 방 설정을 읽는다. URL은 https만 허용한다. */
export function resolveLiveRoomAvailability(env: RoomEnv): LiveRoomAvailability {
  const rawUrl = (env.VITE_SUPABASE_URL ?? '').trim();
  const anonKey = (env.VITE_SUPABASE_ANON_KEY ?? '').trim();
  if (!rawUrl || !anonKey) return { available: false, reason: 'not-configured' };
  try {
    const url = new URL(rawUrl);
    if (url.protocol !== 'https:') return { available: false, reason: 'invalid-config' };
    const path = url.pathname.replace(/\/+$/, '');
    return { available: true, endpoint: `${url.origin}${path}`, anonKey };
  } catch {
    return { available: false, reason: 'invalid-config' };
  }
}

export function getLiveRoomAvailability(): LiveRoomAvailability {
  return resolveLiveRoomAvailability({
    VITE_SUPABASE_URL: import.meta.env.VITE_SUPABASE_URL,
    VITE_SUPABASE_ANON_KEY: import.meta.env.VITE_SUPABASE_ANON_KEY,
  });
}

export interface LiveRoomTally {
  counts: Record<TypeCode, number>;
  participants: number;
  expiresAt: string | null;
}

export type LiveTallyResult =
  | { ok: true; tally: LiveRoomTally }
  | { ok: false; reason: 'closed' | 'forbidden' | 'not-found' | 'network' };

export type LiveCreateResult =
  | { ok: true; code: string; expiresAt: string | null }
  | { ok: false; reason: 'network' | 'invalid' };

export type LiveSubmitResult =
  | { ok: true; participants: number }
  | { ok: false; reason: 'duplicate' | 'closed' | 'invalid' | 'not-found' | 'network' };

export interface LiveRoomClient {
  createRoom(hostToken: string): Promise<LiveCreateResult>;
  tally(code: string, hostToken: string): Promise<LiveTallyResult>;
  submit(code: string, voterId: string, typeCode: TypeCode): Promise<LiveSubmitResult>;
  closeRoom(code: string, hostToken: string): Promise<boolean>;
}

export interface LiveRoomClientOptions {
  endpoint: string;
  anonKey: string;
  fetchImpl?: typeof fetch;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function firstRecord(value: unknown): Record<string, unknown> | null {
  if (Array.isArray(value)) return isRecord(value[0]) ? value[0] : null;
  return isRecord(value) ? value : null;
}

export function normalizeLiveCounts(value: unknown): Record<TypeCode, number> {
  const counts = emptyTypeCounts();
  if (!isRecord(value)) return counts;
  for (const code of TYPE_CODES) counts[code] = sanitizeCount(value[code]);
  return counts;
}

/** 참여 링크: 현재 앱 주소 + #/join?code=CODE */
export function buildJoinUrl(baseUrlWithoutHash: string, code: string): string {
  const clean = baseUrlWithoutHash.replace(/#.*$/, '');
  return `${clean}#/join?code=${encodeURIComponent(code)}`;
}

/**
 * Supabase REST(RPC) 클라이언트. 보내는 데이터는 방 코드·랜덤 voter/host 토큰·유형 코드뿐이다.
 * 어떤 실패든 예외를 던지지 않고 결과 객체로 돌려주어 화면이 한 기기 집계로 폴백할 수 있게 한다.
 */
export function createLiveRoomClient(options: LiveRoomClientOptions): LiveRoomClient {
  const fetchImpl = options.fetchImpl ?? ((...args: Parameters<typeof fetch>) => fetch(...args));
  const endpoint = options.endpoint.replace(/\/+$/, '');

  const rpc = async (
    name: string,
    body: Record<string, unknown>,
  ): Promise<{ ok: true; data: unknown } | { ok: false }> => {
    try {
      const response = await fetchImpl(`${endpoint}/rest/v1/rpc/${name}`, {
        method: 'POST',
        headers: {
          apikey: options.anonKey,
          Authorization: `Bearer ${options.anonKey}`,
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify(body),
      });
      if (!response.ok) return { ok: false };
      const data: unknown = await response.json();
      return { ok: true, data };
    } catch {
      return { ok: false };
    }
  };

  return {
    async createRoom(hostToken: string): Promise<LiveCreateResult> {
      const result = await rpc('class_create_room', { p_host_token: hostToken });
      if (!result.ok) return { ok: false, reason: 'network' };
      const record = firstRecord(result.data);
      if (!record || typeof record.code !== 'string' || !isValidRoomCode(record.code)) {
        return { ok: false, reason: 'invalid' };
      }
      return {
        ok: true,
        code: record.code,
        expiresAt: typeof record.expires_at === 'string' ? record.expires_at : null,
      };
    },

    async tally(code: string, hostToken: string): Promise<LiveTallyResult> {
      const result = await rpc('class_tally', { p_code: code, p_host_token: hostToken });
      if (!result.ok) return { ok: false, reason: 'network' };
      const record = firstRecord(result.data);
      if (!record) return { ok: false, reason: 'network' };
      if (record.ok !== true) {
        const error = record.error;
        if (error === 'closed') return { ok: false, reason: 'closed' };
        if (error === 'forbidden') return { ok: false, reason: 'forbidden' };
        if (error === 'not_found') return { ok: false, reason: 'not-found' };
        return { ok: false, reason: 'network' };
      }
      const counts = normalizeLiveCounts(record.counts);
      const participants = TYPE_CODES.reduce((sum, item) => sum + counts[item], 0);
      return {
        ok: true,
        tally: {
          counts,
          participants:
            typeof record.participants === 'number' && Number.isFinite(record.participants)
              ? Math.max(0, Math.floor(record.participants))
              : participants,
          expiresAt: typeof record.expires_at === 'string' ? record.expires_at : null,
        },
      };
    },

    async submit(code: string, voterId: string, typeCode: TypeCode): Promise<LiveSubmitResult> {
      const result = await rpc('class_add_type', {
        p_code: code,
        p_voter_id: voterId,
        p_type: typeCode,
      });
      if (!result.ok) return { ok: false, reason: 'network' };
      const record = firstRecord(result.data);
      if (!record) return { ok: false, reason: 'network' };
      if (record.ok === true) {
        return {
          ok: true,
          participants:
            typeof record.participants === 'number' && Number.isFinite(record.participants)
              ? Math.max(0, Math.floor(record.participants))
              : 0,
        };
      }
      const error = record.error;
      if (error === 'duplicate') return { ok: false, reason: 'duplicate' };
      if (error === 'closed') return { ok: false, reason: 'closed' };
      if (error === 'invalid') return { ok: false, reason: 'invalid' };
      if (error === 'not_found') return { ok: false, reason: 'not-found' };
      return { ok: false, reason: 'network' };
    },

    async closeRoom(code: string, hostToken: string): Promise<boolean> {
      const result = await rpc('class_close_room', { p_code: code, p_host_token: hostToken });
      if (!result.ok) return false;
      const record = firstRecord(result.data);
      return record?.ok === true;
    },
  };
}

/** 익명 중복 방지용 랜덤 ID(32자리 16진수). 개인 정보와 무관하다. */
export function randomToken(random: () => number = Math.random): string {
  let token = '';
  for (let index = 0; index < 4; index += 1) {
    token += Math.floor(random() * 0xffffffff)
      .toString(16)
      .padStart(8, '0');
  }
  return token;
}
