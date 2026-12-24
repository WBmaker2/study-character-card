/**
 * Phase 4(선택): 여러 기기에서 익명 유형을 모으는 실시간 학급 분포.
 *
 * 이 빌드는 Phase 1~3(서버 없는 로컬 우선 앱)을 구현하며, 네트워크 요청이 0건이어야 하므로
 * 실시간 방 기능은 연결하지 않는다. 학급 분포는 한 기기 집계(손들기 빠른 집계 / 이어서 하기)로
 * 완전하게 동작한다.
 *
 * 나중에 Supabase 프로젝트를 연결할 때는 설계 문서 §4.6·§6.4의
 * class_rooms / class_submissions 테이블, RPC(class_add_type, class_tally), 24시간 만료,
 * RLS(원시 행 조회 차단)를 먼저 배포하고, 이 모듈에서 방 생성·참여·집계를 구현한다.
 * 연결이 실패하거나 설정이 없으면 언제나 "한 기기 집계로 계속하기"로 돌아와야 한다.
 */

export type LiveRoomAvailability =
  | { available: true; roomCode: string }
  | { available: false; reason: 'not-configured' };

export function getLiveRoomAvailability(): LiveRoomAvailability {
  return { available: false, reason: 'not-configured' };
}

/** 6자리 방 코드 후보(Phase 4용). O/0/I/1은 헷갈리기 쉬워 뺀다. */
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
