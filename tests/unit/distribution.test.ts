import { describe, expect, it } from 'vitest';
import { contentPack } from '../../src/domain/content';
import {
  axisCounts,
  classParticipationRate,
  createEmptyClassCounts,
  emptyTypeCounts,
  MIN_PERCENT_TOTAL,
  remainingCapacity,
  SAMPLE_CLASS_COUNTS,
  SAMPLE_CLASS_TOTAL,
  sanitizeCount,
  type TypeCountMap,
  toPercentages,
  totalParticipants,
  validateClassTotal,
  withClassDelta,
  withTypeDelta,
} from '../../src/domain/distribution';
import { TYPE_CODES } from '../../src/domain/types';

function countsFrom(partial: Partial<TypeCountMap>): TypeCountMap {
  return { ...emptyTypeCounts(), ...partial };
}

describe('toPercentages: 최대잔여법 퍼센트', () => {
  it('참여 인원이 0명, 1명, 2명이면 퍼센트를 만들지 않는다', () => {
    expect(toPercentages(emptyTypeCounts())).toEqual({ total: 0, percents: null });
    expect(toPercentages(countsFrom({ MPS: 1 }))).toEqual({ total: 1, percents: null });
    expect(toPercentages(countsFrom({ MPS: 1, MIT: 1 }))).toEqual({ total: 2, percents: null });
    expect(MIN_PERCENT_TOTAL).toBe(3);
  });

  it('3명 이상이면 정수 퍼센트의 합이 항상 100이다', () => {
    const samples: Partial<TypeCountMap>[] = [
      { MPS: 1, MPT: 1, MIS: 1 },
      { MPS: 1, MPT: 1, MIS: 1, MIT: 1, EPS: 1, EPT: 1, EIS: 1 },
      { MPS: 3 },
      { MPS: 1, EIT: 2 },
      { MPS: 4, MPT: 2, MIS: 1, MIT: 4, EPS: 2, EPT: 1, EIS: 2, EIT: 2 },
      { MPS: 7, MPT: 3, MIT: 1 },
    ];
    for (const sample of samples) {
      const { total, percents } = toPercentages(countsFrom(sample));
      expect(percents).not.toBeNull();
      if (!percents) continue;
      expect(Object.values(percents).reduce((sum, value) => sum + value, 0)).toBe(100);
      expect(total).toBe(Object.values(sample).reduce((sum, value) => sum + (value ?? 0), 0));
      for (const code of TYPE_CODES) {
        expect(Number.isInteger(percents[code])).toBe(true);
        expect(percents[code]).toBeGreaterThanOrEqual(0);
      }
    }
  });

  it('설계 문서 예시(18명)를 설계 화면과 같은 퍼센트로 배분한다', () => {
    const counts = countsFrom({ MPS: 4, MPT: 2, MIS: 1, MIT: 4, EPS: 2, EPT: 1, EIS: 2, EIT: 2 });
    const { total, percents } = toPercentages(counts);
    expect(total).toBe(18);
    expect(percents).toEqual({
      MPS: 22,
      MPT: 11,
      MIS: 6,
      MIT: 22,
      EPS: 11,
      EPT: 6,
      EIS: 11,
      EIT: 11,
    });
  });

  it('내림 뒤 남은 퍼센트는 나머지가 큰 순서대로, 동률이면 유형 코드 사전순으로 준다', () => {
    // 1/3씩이면 내림 33+33+33=99, 남은 1%는 나머지가 같은 세 유형 중 사전순 첫 코드(MIS)에 준다.
    const third = toPercentages(countsFrom({ MPS: 1, MPT: 1, MIS: 1 }));
    expect(third.percents?.MIS).toBe(34);
    expect(third.percents?.MPS).toBe(33);
    expect(third.percents?.MPT).toBe(33);

    // 나머지가 더 큰 유형이 동률 조정보다 우선한다. (1/6 = 16.66% 두 명이 +1)
    const six = toPercentages(countsFrom({ MPS: 5, EIS: 1 }));
    expect(six.percents?.EIS).toBe(17);
    expect(six.percents?.MPS).toBe(83);
  });

  it('0표인 유형은 0%로 두고, 남은 퍼센트를 0표 유형에 주지 않는다', () => {
    const { percents } = toPercentages(countsFrom({ MPS: 1, MPT: 1, MIS: 1, EIT: 0 }));
    expect(percents?.EIT).toBe(0);
    expect(percents?.EPS).toBe(0);
    expect(percents?.MIS).toBe(34);
  });

  it('3명이 한 유형에 몰리면 100%다', () => {
    const { percents } = toPercentages(countsFrom({ EIT: 3 }));
    expect(percents?.EIT).toBe(100);
    expect(percents?.MPS).toBe(0);
  });
});

describe('axisCounts: 축별 분포', () => {
  it('유형 카운트에서 각 축의 양쪽 인원을 합산하며 합이 전체와 같다', () => {
    const counts = countsFrom({ MPS: 4, MPT: 2, MIS: 1, MIT: 4, EPS: 2, EPT: 1, EIS: 2, EIT: 2 });
    const axis = axisCounts(counts, contentPack);
    expect(axis.total).toBe(18);
    expect(axis.morning).toEqual({ high: 11, low: 7 });
    expect(axis.planner).toEqual({ high: 9, low: 9 });
    expect(axis.together).toEqual({ high: 9, low: 9 });
    for (const key of ['morning', 'planner', 'together'] as const) {
      expect(axis[key].high + axis[key].low).toBe(axis.total);
    }
  });

  it('모든 카운트가 0이면 축별 인원도 0이다', () => {
    const axis = axisCounts(emptyTypeCounts(), contentPack);
    expect(axis.total).toBe(0);
    expect(axis.morning).toEqual({ high: 0, low: 0 });
    expect(axis.planner).toEqual({ high: 0, low: 0 });
    expect(axis.together).toEqual({ high: 0, low: 0 });
  });

  it('임의의 카운트에서도 축 합계가 전체 인원과 일치한다', () => {
    for (let seed = 1; seed <= 20; seed += 1) {
      const counts = emptyTypeCounts();
      TYPE_CODES.forEach((code, index) => {
        counts[code] = (seed * (index + 3)) % 7;
      });
      const total = totalParticipants(counts);
      const axis = axisCounts(counts, contentPack);
      expect(axis.total).toBe(total);
      expect(axis.morning.high + axis.morning.low).toBe(total);
      expect(axis.planner.high + axis.planner.low).toBe(total);
      expect(axis.together.high + axis.together.low).toBe(total);
    }
  });
});

describe('카운트 조정과 학급 인원 규칙', () => {
  it('withTypeDelta는 0 아래로 내려가지 않는다', () => {
    const zero = emptyTypeCounts();
    expect(withTypeDelta(zero, 'MPS', 1).MPS).toBe(1);
    expect(withTypeDelta(countsFrom({ MPS: 2 }), 'MPS', -5).MPS).toBe(0);
    expect(withTypeDelta(countsFrom({ MPS: 2 }), 'MPS', -1).MPS).toBe(1);
  });

  it('withClassDelta는 updatedAt을 갱신하고 원본을 바꾸지 않는다', () => {
    const base = { counts: countsFrom({ MIT: 1 }), total: 20, updatedAt: 10 };
    const next = withClassDelta(base, 'MIT', 1, 99);
    expect(next.counts.MIT).toBe(2);
    expect(next.updatedAt).toBe(99);
    expect(base.counts.MIT).toBe(1);
    expect(next.total).toBe(20);
  });

  it('학급 인원이 0이면 제한이 없고, 정하면 남은 자리를 계산한다', () => {
    const empty = createEmptyClassCounts(100);
    expect(remainingCapacity(empty)).toBeNull();

    const limited = { counts: countsFrom({ MPS: 2, MIT: 1 }), total: 5, updatedAt: 1 };
    expect(remainingCapacity(limited)).toBe(2);

    const full = { counts: countsFrom({ MPS: 3, MIT: 2 }), total: 5, updatedAt: 1 };
    expect(remainingCapacity(full)).toBe(0);

    // 총 인원이 현재 합보다 작아도 남은 자리는 음수가 되지 않는다.
    const overfull = { counts: countsFrom({ MPS: 5 }), total: 3 };
    expect(remainingCapacity(overfull)).toBe(0);
  });

  it('학급 인원은 0~99 정수만 허용하고 이미 집계된 인원보다 작게 줄일 수 없다', () => {
    const counts = countsFrom({ MPS: 3, MIT: 2 });
    expect(validateClassTotal(0, counts)).toBeNull();
    expect(validateClassTotal(5, counts)).toBeNull();
    expect(validateClassTotal(99, counts)).toBeNull();
    expect(validateClassTotal(4, counts)).toContain('5명보다 작게');
    expect(validateClassTotal(-1, counts)).not.toBeNull();
    expect(validateClassTotal(100, counts)).not.toBeNull();
    expect(validateClassTotal(4.5, counts)).not.toBeNull();
    expect(validateClassTotal(Number.NaN, counts)).not.toBeNull();
  });

  it('참여율은 학급 인원이 정해졌을 때만 계산하고 100%를 넘지 않는다', () => {
    const data = { counts: countsFrom({ MPS: 4, MIT: 4, EPS: 2 }), total: 20, updatedAt: 1 };
    expect(classParticipationRate(data)).toBe(50);
    expect(classParticipationRate({ ...data, total: 0 })).toBeNull();
    expect(classParticipationRate({ ...data, total: 5 })).toBe(100);
  });

  it('예시 분포는 18명이고 축별 합이 전체와 같으며 설계 예시 퍼센트가 나온다', () => {
    const sample: TypeCountMap = { ...SAMPLE_CLASS_COUNTS };
    expect(totalParticipants(sample)).toBe(SAMPLE_CLASS_TOTAL);
    expect(SAMPLE_CLASS_TOTAL).toBe(18);
    const axis = axisCounts(sample, contentPack);
    expect(axis.morning).toEqual({ high: 11, low: 7 });
    expect(axis.planner).toEqual({ high: 9, low: 9 });
    expect(axis.together).toEqual({ high: 9, low: 9 });
    expect(toPercentages(sample).percents).toEqual({
      MPS: 22,
      MPT: 11,
      MIS: 6,
      MIT: 22,
      EPS: 11,
      EPT: 6,
      EIS: 11,
      EIT: 11,
    });
  });

  it('sanitizeCount는 음수·소수·이상값을 안전하게 정리한다', () => {
    expect(sanitizeCount(-3)).toBe(0);
    expect(sanitizeCount(2.9)).toBe(2);
    expect(sanitizeCount(Number.NaN)).toBe(0);
    expect(sanitizeCount('7')).toBe(7);
    expect(sanitizeCount(5000)).toBe(999);
  });
});
