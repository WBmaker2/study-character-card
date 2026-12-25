import { t } from '../i18n';
import { contentPack } from './content';
import { type Axis, type ClassCounts, type ContentPack, TYPE_CODES, type TypeCode } from './types';

export const MIN_PERCENT_TOTAL = 3;

export type TypeCountMap = Record<TypeCode, number>;

export interface PercentageResult {
  total: number;
  /** 참여 인원이 3명 미만이면 null. 3명 이상이면 정수 퍼센트의 합은 항상 100이다. */
  percents: Record<TypeCode, number> | null;
}

export interface AxisSplit {
  high: number;
  low: number;
}

export type AxisDistribution = Record<Axis, AxisSplit> & { total: number };

export function emptyTypeCounts(): TypeCountMap {
  return {
    MPS: 0,
    MPT: 0,
    MIS: 0,
    MIT: 0,
    EPS: 0,
    EPT: 0,
    EIS: 0,
    EIT: 0,
  };
}

export function createEmptyClassCounts(now: number = Date.now()): ClassCounts {
  return { counts: emptyTypeCounts(), total: 0, updatedAt: now };
}

/** 교사가 수업 전에 연습해 볼 수 있는 예시 분포(18명). 설계 문서 §5.4 예시와 같은 값. */
export const SAMPLE_CLASS_TOTAL = 18;
export const SAMPLE_CLASS_COUNTS: Readonly<TypeCountMap> = {
  MPS: 4,
  MPT: 2,
  MIS: 1,
  MIT: 4,
  EPS: 2,
  EPT: 1,
  EIS: 2,
  EIT: 2,
};

export function sanitizeCount(value: unknown): number {
  const number = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(number) || number <= 0) return 0;
  return Math.min(999, Math.floor(number));
}

export function totalParticipants(counts: TypeCountMap): number {
  return TYPE_CODES.reduce((sum, code) => sum + sanitizeCount(counts[code]), 0);
}

/**
 * 최대잔여법으로 정수 퍼센트를 배분한다.
 * - 참여 인원이 3명 미만이면 percents는 null (개수만 표시)
 * - 내림 후 남은 퍼센트는 소수 나머지가 큰 순서대로, 동률이면 유형 코드 사전순으로 배분
 */
export function toPercentages(counts: TypeCountMap): PercentageResult {
  const total = totalParticipants(counts);
  if (total < MIN_PERCENT_TOTAL) {
    return { total, percents: null };
  }

  const entries = TYPE_CODES.map((code) => {
    const count = sanitizeCount(counts[code]);
    const exact = (count * 100) / total;
    const floor = Math.floor(exact);
    return { code, floor, remainder: exact - floor };
  });

  let leftover = 100 - entries.reduce((sum, entry) => sum + entry.floor, 0);
  const order = [...entries].sort((a, b) => {
    if (b.remainder !== a.remainder) return b.remainder - a.remainder;
    return a.code.localeCompare(b.code);
  });

  const percents = emptyTypeCounts();
  for (const entry of entries) percents[entry.code] = entry.floor;
  for (const entry of order) {
    if (leftover <= 0) break;
    percents[entry.code] += 1;
    leftover -= 1;
  }

  return { total, percents };
}

/** 유형 카운트에서 각 축의 양쪽 인원을 합산한다. */
export function axisCounts(
  counts: TypeCountMap,
  pack: ContentPack = contentPack,
): AxisDistribution {
  const result: AxisDistribution = {
    morning: { high: 0, low: 0 },
    planner: { high: 0, low: 0 },
    together: { high: 0, low: 0 },
    total: 0,
  };

  for (const code of TYPE_CODES) {
    const count = sanitizeCount(counts[code]);
    result.total += count;
    if (code[0] === pack.axes.morning.highChar) result.morning.high += count;
    else result.morning.low += count;
    if (code[1] === pack.axes.planner.highChar) result.planner.high += count;
    else result.planner.low += count;
    if (code[2] === pack.axes.together.highChar) result.together.high += count;
    else result.together.low += count;
  }
  return result;
}

/** 현재 학급 인원(total) 기준으로 남은 자리. total이 0이면 제한 없음(null). */
export function remainingCapacity(data: Pick<ClassCounts, 'counts' | 'total'>): number | null {
  if (data.total <= 0) return null;
  return Math.max(0, data.total - totalParticipants(data.counts));
}

/** 유형 카운트를 delta만큼 바꾼 새 객체를 돌려준다. 0 아래로는 내려가지 않는다. */
export function withTypeDelta(counts: TypeCountMap, code: TypeCode, delta: number): TypeCountMap {
  const next = { ...counts };
  next[code] = Math.max(0, sanitizeCount(counts[code]) + Math.trunc(delta));
  return next;
}

export function withClassDelta(
  data: ClassCounts,
  code: TypeCode,
  delta: number,
  now: number = Date.now(),
): ClassCounts {
  return {
    counts: withTypeDelta(data.counts, code, delta),
    total: sanitizeCount(data.total),
    updatedAt: now,
  };
}

/** 학급 인원(total)을 바꿀 수 있는지 확인한다. 0은 제한 없음, 이미 집계된 인원보다 작게 줄일 수 없다. */
export function validateClassTotal(nextTotal: number, counts: TypeCountMap): string | null {
  if (!Number.isInteger(nextTotal) || nextTotal < 0 || nextTotal > 99) {
    return t(
      '학급 인원은 0에서 99 사이의 정수로 넣어 주세요.',
      'Enter a class size as a whole number from 0 to 99.',
    );
  }
  const counted = totalParticipants(counts);
  if (nextTotal > 0 && nextTotal < counted) {
    return t(
      `이미 ${counted}명이 집계되어 학급 인원을 ${counted}명보다 작게 정할 수 없어요.`,
      `${counted} people are already counted, so the class size cannot be set below ${counted}.`,
    );
  }
  return null;
}

export function classParticipationRate(data: Pick<ClassCounts, 'counts' | 'total'>): number | null {
  if (data.total <= 0) return null;
  return Math.min(100, Math.round((totalParticipants(data.counts) / data.total) * 100));
}
