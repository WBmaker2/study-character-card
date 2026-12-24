import { contentPack } from './content';
import { validateNickname } from './nickname';
import { THRESHOLD } from './scoring';
import {
  CARD_THEMES,
  type CardTheme,
  type TestResult,
  TONES,
  type Tone,
  TYPE_CODES,
  type TypeCode,
} from './types';

export const SHARE_CODE_PREFIX = 'scc1';

/** QR·링크로 다른 기기에 옮기는 결과 카드 정보. 서버에는 저장되지 않는다. */
export interface SharedResult {
  result: TestResult;
  theme: CardTheme;
  tone: Tone;
  nickname: string;
}

function toBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(value: string): Uint8Array | null {
  if (!/^[A-Za-z0-9_-]+$/.test(value)) return null;
  const padded =
    value.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (value.length % 4)) % 4);
  try {
    const binary = atob(padded);
    const bytes = new Uint8Array(binary.length);
    for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
    return bytes;
  } catch {
    return null;
  }
}

/** 결과 카드(유형·점수·날짜·테마·말투·별명)를 `scc1.<base64url>` 문자열로 압축한다. */
export function encodeResultShare(input: SharedResult): string {
  const checkedNickname = validateNickname(input.nickname);
  const nickname = checkedNickname.ok ? checkedNickname.value : '';
  const payload = [
    1,
    input.result.typeCode,
    input.result.scores.morning,
    input.result.scores.planner,
    input.result.scores.together,
    input.result.answeredAt,
    input.theme,
    input.tone,
    nickname,
  ];
  const bytes = new TextEncoder().encode(JSON.stringify(payload));
  return `${SHARE_CODE_PREFIX}.${toBase64Url(bytes)}`;
}

function isScore(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= 9;
}

/** 전달받은 문자열을 검사해 결과 카드 정보로 되돌린다. 잘못된 값이면 null. */
export function decodeResultShare(code: string | null | undefined): SharedResult | null {
  if (typeof code !== 'string') return null;
  const parts = code.split('.');
  if (parts.length !== 2 || parts[0] !== SHARE_CODE_PREFIX) return null;
  const bytes = fromBase64Url(parts[1]);
  if (!bytes) return null;

  let parsed: unknown;
  try {
    parsed = JSON.parse(new TextDecoder().decode(bytes));
  } catch {
    return null;
  }
  if (!Array.isArray(parsed) || parsed.length !== 9) return null;
  const [version, typeCode, morning, planner, together, answeredAt, theme, tone, rawNickname] =
    parsed;
  if (version !== 1) return null;
  if (typeof typeCode !== 'string' || !(TYPE_CODES as readonly string[]).includes(typeCode)) {
    return null;
  }
  if (!isScore(morning) || !isScore(planner) || !isScore(together)) return null;
  // 점수와 유형 코드가 서로 맞는지 확인한다. (임의로 고친 링크를 걸러 낸다)
  const expected = [
    morning >= THRESHOLD ? contentPack.axes.morning.highChar : contentPack.axes.morning.lowChar,
    planner >= THRESHOLD ? contentPack.axes.planner.highChar : contentPack.axes.planner.lowChar,
    together >= THRESHOLD ? contentPack.axes.together.highChar : contentPack.axes.together.lowChar,
  ].join('');
  if (expected !== typeCode) return null;
  if (typeof answeredAt !== 'number' || !Number.isFinite(answeredAt) || answeredAt <= 0) {
    return null;
  }

  const safeTheme: CardTheme = (CARD_THEMES as readonly string[]).includes(theme as string)
    ? (theme as CardTheme)
    : 'basic';
  const safeTone: Tone = (TONES as readonly string[]).includes(tone as string)
    ? (tone as Tone)
    : 'basic';
  const checkedNickname = validateNickname(typeof rawNickname === 'string' ? rawNickname : '');

  return {
    result: {
      typeCode: typeCode as TypeCode,
      scores: { morning, planner, together },
      answeredAt: Math.floor(answeredAt),
      contentVersion: contentPack.version,
    },
    theme: safeTheme,
    tone: safeTone,
    nickname: checkedNickname.ok ? checkedNickname.value : '',
  };
}
