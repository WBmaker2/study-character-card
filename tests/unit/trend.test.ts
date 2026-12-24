import { describe, expect, it } from 'vitest';
import { contentPack } from '../../src/domain/content';
import { buildScoreTrend } from '../../src/domain/trend';
import type { TestResult, TypeCode } from '../../src/domain/types';

function result(
  answeredAt: number,
  typeCode: TypeCode,
  scores: [number, number, number],
  contentVersion = contentPack.version,
): TestResult {
  return {
    typeCode,
    scores: { morning: scores[0], planner: scores[1], together: scores[2] },
    answeredAt,
    contentVersion,
  };
}

describe('세 축 변화(지난 결과 그래프)', () => {
  it('결과가 2개 미만이거나 이전 버전 결과뿐이면 null이다', () => {
    expect(buildScoreTrend([])).toBeNull();
    expect(buildScoreTrend([result(100, 'MIT', [6, 3, 6])])).toBeNull();
    expect(
      buildScoreTrend([
        result(100, 'MIT', [6, 3, 6], contentPack.version + 1),
        result(200, 'MPT', [6, 6, 6]),
      ]),
    ).toBeNull();
  });

  it('오래된 순으로 정렬하고 축별 점수·가까운 쪽 문장을 만든다', () => {
    const trend = buildScoreTrend([result(300, 'MPT', [6, 6, 6]), result(100, 'MIT', [6, 3, 6])]);
    expect(trend).toHaveLength(3);
    const planner = trend?.find((item) => item.axis === 'planner');
    expect(planner?.highLabel).toBe('계획');
    expect(planner?.lowLabel).toBe('즉흥');
    expect(planner?.points.map((point) => point.score)).toEqual([3, 6]);
    expect(planner?.points[0]).toMatchObject({
      leaningLabel: '즉흥',
      leaningScore: 6,
      text: '즉흥 쪽 6/9',
    });
    expect(planner?.points[1].text).toBe('계획 쪽 6/9');
    expect(trend?.[0].points.map((point) => point.answeredAt)).toEqual([100, 300]);
  });

  it('현재 버전 결과 중 최근 5개만 사용한다', () => {
    const results = Array.from({ length: 7 }, (_, index) =>
      result(100 + index * 10, 'MIT', [index, 0, 0]),
    );
    results.push(result(999, 'MIT', [9, 9, 9], contentPack.version + 1));
    const trend = buildScoreTrend(results);
    const morning = trend?.find((item) => item.axis === 'morning');
    expect(morning?.points.map((point) => point.score)).toEqual([2, 3, 4, 5, 6]);
  });
});
