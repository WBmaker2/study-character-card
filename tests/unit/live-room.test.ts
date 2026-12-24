import { describe, expect, it } from 'vitest';
import {
  buildJoinUrl,
  createLiveRoomClient,
  generateRoomCode,
  getLiveRoomAvailability,
  isValidRoomCode,
  normalizeLiveCounts,
  ROOM_CODE_ALPHABET,
  ROOM_CODE_LENGTH,
  randomToken,
  resolveLiveRoomAvailability,
} from '../../src/realtime/room';

interface Call {
  url: string;
  init: RequestInit;
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function makeClient(handler: (call: Call) => Response | Promise<Response>) {
  const calls: Call[] = [];
  const fetchImpl = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const call = { url: String(input), init: init ?? {} };
    calls.push(call);
    return handler(call);
  }) as typeof fetch;
  const client = createLiveRoomClient({
    endpoint: 'https://demo.supabase.co/',
    anonKey: 'anon-key',
    fetchImpl,
  });
  return { client, calls };
}

describe('실시간 방 설정과 코드', () => {
  it('환경 변수가 없으면 기본 빌드에서는 꺼져 있다', () => {
    expect(resolveLiveRoomAvailability({})).toEqual({
      available: false,
      reason: 'not-configured',
    });
    expect(resolveLiveRoomAvailability({ VITE_SUPABASE_URL: 'https://demo.supabase.co' })).toEqual({
      available: false,
      reason: 'not-configured',
    });
    expect(getLiveRoomAvailability().available).toBe(false);
  });

  it('https Supabase 주소와 anon 키가 있으면 켜지고 http·잘못된 주소는 거부한다', () => {
    expect(
      resolveLiveRoomAvailability({
        VITE_SUPABASE_URL: ' https://demo.supabase.co/ ',
        VITE_SUPABASE_ANON_KEY: ' key ',
      }),
    ).toEqual({ available: true, endpoint: 'https://demo.supabase.co', anonKey: 'key' });
    expect(
      resolveLiveRoomAvailability({
        VITE_SUPABASE_URL: 'http://demo.supabase.co',
        VITE_SUPABASE_ANON_KEY: 'key',
      }),
    ).toEqual({ available: false, reason: 'invalid-config' });
    expect(
      resolveLiveRoomAvailability({
        VITE_SUPABASE_URL: 'not a url',
        VITE_SUPABASE_ANON_KEY: 'key',
      }),
    ).toEqual({ available: false, reason: 'invalid-config' });
  });

  it('방 코드는 6자리이며 헷갈리는 O/0/I/1을 쓰지 않는다', () => {
    const code = generateRoomCode(() => 0.42);
    expect(code).toHaveLength(ROOM_CODE_LENGTH);
    expect(isValidRoomCode(code)).toBe(true);
    for (const char of 'O0I1') expect(ROOM_CODE_ALPHABET.includes(char)).toBe(false);
    expect(generateRoomCode(() => 0.9999999)).toBe('9'.repeat(6));
    expect(generateRoomCode(() => 23.5 / ROOM_CODE_ALPHABET.length)).toBe('Z'.repeat(6));
    expect(isValidRoomCode('ABC12')).toBe(false);
    expect(isValidRoomCode('abc234')).toBe(false);
    expect(isValidRoomCode(null)).toBe(false);
    expect(randomToken(() => 0.5)).toMatch(/^[a-f0-9]{32}$/);
  });

  it('참여 링크는 앱 주소 뒤에 #/join?code=를 붙인다', () => {
    expect(buildJoinUrl('https://example.com/app/#/class', 'ABC234')).toBe(
      'https://example.com/app/#/join?code=ABC234',
    );
  });

  it('실시간 카운트를 안전하게 정리한다', () => {
    expect(normalizeLiveCounts({ MPS: 2.9, MIT: -3, EIT: 'x' })).toEqual({
      MPS: 2,
      MPT: 0,
      MIS: 0,
      MIT: 0,
      EPS: 0,
      EPT: 0,
      EIS: 0,
      EIT: 0,
    });
    expect(normalizeLiveCounts(null).MPS).toBe(0);
  });
});

describe('Supabase RPC 클라이언트', () => {
  it('createRoom은 class_create_room RPC에 host token을 보내고 코드를 돌려준다', async () => {
    const { client, calls } = makeClient(() =>
      jsonResponse([{ ok: true, code: 'ABC234', expires_at: '2026-12-25T00:00:00Z' }]),
    );
    const outcome = await client.createRoom('host-token-1234567890');
    expect(outcome).toEqual({
      ok: true,
      code: 'ABC234',
      expiresAt: '2026-12-25T00:00:00Z',
    });
    expect(calls[0].url).toBe('https://demo.supabase.co/rest/v1/rpc/class_create_room');
    expect(calls[0].init.method).toBe('POST');
    const headers = calls[0].init.headers as Record<string, string>;
    expect(headers.apikey).toBe('anon-key');
    expect(headers.Authorization).toBe('Bearer anon-key');
    expect(JSON.parse(String(calls[0].init.body))).toEqual({
      p_host_token: 'host-token-1234567890',
    });
  });

  it('createRoom의 응답이 이상하거나 네트워크가 실패하면 이유를 돌려준다', async () => {
    const invalid = makeClient(() => jsonResponse({ ok: true, code: 'BAD' }));
    expect(await invalid.client.createRoom('host-token-1234567890')).toEqual({
      ok: false,
      reason: 'invalid',
    });
    const down = makeClient(() => {
      throw new Error('offline');
    });
    expect(await down.client.createRoom('host-token-1234567890')).toEqual({
      ok: false,
      reason: 'network',
    });
    const httpError = makeClient(() => jsonResponse({}, 500));
    expect(await httpError.client.createRoom('host-token-1234567890')).toEqual({
      ok: false,
      reason: 'network',
    });
  });

  it('tally는 집계를 정규화하고 닫힘·권한 오류를 구분한다', async () => {
    const ok = makeClient(() =>
      jsonResponse({
        ok: true,
        counts: { MPS: 2, MIT: 1 },
        participants: 3,
        expires_at: '2026-12-25T00:00:00Z',
      }),
    );
    const tally = await ok.client.tally('ABC234', 'host-token-1234567890');
    expect(tally.ok).toBe(true);
    if (tally.ok) {
      expect(tally.tally.counts.MPS).toBe(2);
      expect(tally.tally.counts.MIT).toBe(1);
      expect(tally.tally.participants).toBe(3);
    }
    expect(JSON.parse(String(ok.calls[0].init.body))).toEqual({
      p_code: 'ABC234',
      p_host_token: 'host-token-1234567890',
    });

    for (const [error, reason] of [
      ['closed', 'closed'],
      ['forbidden', 'forbidden'],
      ['not_found', 'not-found'],
      ['weird', 'network'],
    ] as const) {
      const client = makeClient(() => jsonResponse({ ok: false, error }));
      expect(await client.client.tally('ABC234', 'host-token-1234567890')).toEqual({
        ok: false,
        reason,
      });
    }

    const down = makeClient(() => {
      throw new Error('offline');
    });
    expect(await down.client.tally('ABC234', 'host-token-1234567890')).toEqual({
      ok: false,
      reason: 'network',
    });
  });

  it('submit은 유형 코드만 보내고 중복·닫힘·잘못된 값을 구분한다', async () => {
    const ok = makeClient(() => jsonResponse({ ok: true, participants: 7 }));
    expect(await ok.client.submit('ABC234', 'a1b2c3d4', 'MIT')).toEqual({
      ok: true,
      participants: 7,
    });
    expect(ok.calls[0].url).toBe('https://demo.supabase.co/rest/v1/rpc/class_add_type');
    expect(JSON.parse(String(ok.calls[0].init.body))).toEqual({
      p_code: 'ABC234',
      p_voter_id: 'a1b2c3d4',
      p_type: 'MIT',
    });

    for (const [error, reason] of [
      ['duplicate', 'duplicate'],
      ['closed', 'closed'],
      ['invalid', 'invalid'],
      ['not_found', 'not-found'],
    ] as const) {
      const client = makeClient(() => jsonResponse({ ok: false, error }));
      expect(await client.client.submit('ABC234', 'a1b2c3d4', 'MIT')).toEqual({
        ok: false,
        reason,
      });
    }
    const down = makeClient(() => {
      throw new Error('offline');
    });
    expect(await down.client.submit('ABC234', 'a1b2c3d4', 'MIT')).toEqual({
      ok: false,
      reason: 'network',
    });
  });

  it('closeRoom은 결과를 참·거짓으로 돌려준다', async () => {
    const ok = makeClient(() => jsonResponse({ ok: true }));
    expect(await ok.client.closeRoom('ABC234', 'host-token-1234567890')).toBe(true);
    expect(ok.calls[0].url).toBe('https://demo.supabase.co/rest/v1/rpc/class_close_room');
    const denied = makeClient(() => jsonResponse({ ok: false, error: 'forbidden' }));
    expect(await denied.client.closeRoom('ABC234', 'host-token-1234567890')).toBe(false);
    const down = makeClient(() => {
      throw new Error('offline');
    });
    expect(await down.client.closeRoom('ABC234', 'host-token-1234567890')).toBe(false);
  });
});
