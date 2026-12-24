import { describe, expect, it } from 'vitest';
import { contentPack } from '../../src/domain/content';
import {
  decodeResultShare,
  encodeResultShare,
  SHARE_CODE_PREFIX,
  type SharedResult,
} from '../../src/domain/share-code';
import type { TestResult } from '../../src/domain/types';

const RESULT: TestResult = {
  typeCode: 'MIT',
  scores: { morning: 6, planner: 3, together: 6 },
  answeredAt: 1_766_000_000_000,
  contentVersion: contentPack.version,
};

const INPUT: SharedResult = {
  result: RESULT,
  theme: 'sunset',
  tone: 'senior',
  nickname: '민지',
};

function base64Url(value: unknown): string {
  const bytes = new TextEncoder().encode(JSON.stringify(value));
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return `${SHARE_CODE_PREFIX}.${btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')}`;
}

describe('QR 결과 카드 공유 코드', () => {
  it('유형·점수·날짜·테마·말투·별명을 넣고 그대로 되돌린다', () => {
    const code = encodeResultShare(INPUT);
    expect(code.startsWith(`${SHARE_CODE_PREFIX}.`)).toBe(true);
    expect(decodeResultShare(code)).toEqual(INPUT);
  });

  it('별명이 비었거나 잘못된 별명이면 별명 없이 담는다', () => {
    const withoutNickname = decodeResultShare(encodeResultShare({ ...INPUT, nickname: '' }));
    expect(withoutNickname?.nickname).toBe('');
    const badNickname = decodeResultShare(encodeResultShare({ ...INPUT, nickname: '민지😀' }));
    expect(badNickname?.nickname).toBe('');
    expect(badNickname?.result.typeCode).toBe('MIT');
  });

  it('모르는 테마·말투는 기본값으로 바꾼다', () => {
    const decoded = decodeResultShare(base64Url([1, 'MIT', 6, 3, 6, 100, 'neon', 'weird', '하늘']));
    expect(decoded?.theme).toBe('basic');
    expect(decoded?.tone).toBe('basic');
    expect(decoded?.nickname).toBe('하늘');
  });

  it('점수와 유형 코드가 맞지 않거나 잘못된 코드는 거부한다', () => {
    // 점수는 모두 9점(MPT)인데 유형 코드만 MIT로 바꾼 링크
    expect(decodeResultShare(base64Url([1, 'MIT', 9, 9, 9, 100, 'basic', 'basic', '']))).toBeNull();
    expect(decodeResultShare(null)).toBeNull();
    expect(decodeResultShare('')).toBeNull();
    expect(decodeResultShare('scc2.abc')).toBeNull();
    expect(decodeResultShare('scc1')).toBeNull();
    expect(decodeResultShare('scc1.%%%')).toBeNull();
    expect(decodeResultShare(base64Url([2, 'MIT', 6, 3, 6, 100, 'basic', 'basic', '']))).toBeNull();
    expect(
      decodeResultShare(base64Url([1, 'NOPE', 6, 3, 6, 100, 'basic', 'basic', ''])),
    ).toBeNull();
    expect(
      decodeResultShare(base64Url([1, 'MIT', 10, 3, 6, 100, 'basic', 'basic', ''])),
    ).toBeNull();
    expect(decodeResultShare(base64Url([1, 'MIT', 6, 3, 6, 0, 'basic', 'basic', '']))).toBeNull();
    expect(decodeResultShare(base64Url([1, 'MIT', 6, 3, 6]))).toBeNull();
  });
});
