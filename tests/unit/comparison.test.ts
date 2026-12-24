import { describe, expect, it } from 'vitest';
import { compareResults, describeDelta, findPreviousResult } from '../../src/domain/comparison';
import type { TestResult, TypeCode } from '../../src/domain/types';

function result(overrides: Partial<TestResult> = {}): TestResult {
  return {
    typeCode: 'MIT',
    scores: { morning: 6, planner: 3, together: 6 },
    answeredAt: 200,
    contentVersion: 1,
    ...overrides,
  };
}

describe('findPreviousResult', () => {
  it('현재 결과보다 먼저 만든 결과 중 가장 최근 결과를 고른다', () => {
    const current = result({ answeredAt: 300 });
    const older = result({ answeredAt: 100, typeCode: 'MPS' });
    const closest = result({ answeredAt: 200, typeCode: 'EIS' });
    const newer = result({ answeredAt: 400, typeCode: 'MPT' });
    expect(findPreviousResult(current, [newer, closest, older, current])?.answeredAt).toBe(200);
  });

  it('이전 결과가 없으면 null이다', () => {
    const current = result({ answeredAt: 100 });
    expect(findPreviousResult(current, [current])).toBeNull();
    expect(findPreviousResult(current, [])).toBeNull();
    expect(findPreviousResult(current, [result({ answeredAt: 200 })])).toBeNull();
  });
});

describe('describeDelta와 compareResults', () => {
  it('델타에 따라 그대로 / 앞쪽 성향 / 뒤쪽 성향 라벨을 만든다', () => {
    expect(describeDelta('morning', 0)).toBe('그대로');
    expect(describeDelta('morning', 3)).toBe('+3 · 아침 쪽');
    expect(describeDelta('morning', -2)).toBe('-2 · 저녁 쪽');
    expect(describeDelta('planner', 1)).toBe('+1 · 계획 쪽');
    expect(describeDelta('planner', -1)).toBe('-1 · 즉흥 쪽');
    expect(describeDelta('together', 2)).toBe('+2 · 함께 쪽');
    expect(describeDelta('together', -4)).toBe('-4 · 혼자 쪽');
  });

  it('세 축 원점수의 변화와 유형 변화 여부를 계산한다', () => {
    const previous = result({
      answeredAt: 100,
      typeCode: 'EIS',
      scores: { morning: 3, planner: 3, together: 3 },
    });
    const current = result({ answeredAt: 200 });
    const comparison = compareResults(previous, current);
    expect(comparison.typeChanged).toBe(true);
    expect(comparison.previousTypeName).toBe('심야 번개 몰입러');
    expect(comparison.currentTypeName).toBe('아침 왁자지껄 러너');
    expect(
      comparison.axes.map((axis) => [axis.axis, axis.previous, axis.current, axis.delta]),
    ).toEqual([
      ['morning', 3, 6, 3],
      ['planner', 3, 3, 0],
      ['together', 3, 6, 3],
    ]);
    expect(comparison.axes.map((axis) => axis.deltaLabel)).toEqual([
      '+3 · 아침 쪽',
      '그대로',
      '+3 · 함께 쪽',
    ]);
  });

  it('같은 유형이면 typeChanged가 false다', () => {
    const comparison = compareResults(
      result({ answeredAt: 100, scores: { morning: 9, planner: 3, together: 6 } }),
      result({ answeredAt: 200 }),
    );
    expect(comparison.typeChanged).toBe(false);
    expect(comparison.axes[0].deltaLabel).toBe('-3 · 저녁 쪽');
  });

  it('알 수 없는 이전 유형 코드는 코드를 이름 대신 쓴다', () => {
    const previous = result({ answeredAt: 100, typeCode: 'ZZZ' as TypeCode });
    const comparison = compareResults(previous, result({ answeredAt: 200 }));
    expect(comparison.previousTypeName).toBe('ZZZ');
  });
});
