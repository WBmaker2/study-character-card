import { describe, expect, it } from 'vitest';
import type { TestAnswers } from '../../src/domain/scoring';
import { firstUnansweredIndex, normalizeTestProgress } from '../../src/domain/test-progress';

describe('테스트 진행 초안(testProgress)', () => {
  it('답한 문항과 현재 위치를 보존하고 잘못된 값은 버린다', () => {
    const draft = normalizeTestProgress(
      {
        answers: { q1: 3, q2: 99, q3: 1, q99: 2, q4: '2' },
        index: 2,
        updatedAt: 123,
      },
      999,
    );
    // q2를 답하지 않았으므로 index 2는 첫 미응답 문항(1)으로 보정된다.
    expect(draft).toEqual({ answers: { q1: 3, q3: 1 }, index: 1, updatedAt: 123 });
  });

  it('답하지 않은 문항을 건너뛴 위치는 첫 미응답 문항으로 보정한다', () => {
    const draft = normalizeTestProgress({ answers: { q1: 3 }, index: 7, updatedAt: 5 });
    expect(draft?.index).toBe(1);
    expect(firstUnansweredIndex({ q1: 3 })).toBe(1);
    expect(firstUnansweredIndex({})).toBe(0);
  });

  it('답이 없거나 9문항을 모두 답한 초안은 null이다', () => {
    expect(normalizeTestProgress(null)).toBeNull();
    expect(normalizeTestProgress({ answers: {}, index: 0 })).toBeNull();
    const full: TestAnswers = {
      q1: 2,
      q2: 2,
      q3: 2,
      q4: 2,
      q5: 2,
      q6: 2,
      q7: 2,
      q8: 2,
      q9: 2,
    };
    expect(normalizeTestProgress({ answers: full, index: 8 })).toBeNull();
  });

  it('index가 범위를 벗어나면 0~8로 맞추고 updatedAt이 없으면 대체 시각을 쓴다', () => {
    expect(normalizeTestProgress({ answers: { q1: 1 }, index: -4 }, 777)).toEqual({
      answers: { q1: 1 },
      index: 0,
      updatedAt: 777,
    });
    expect(normalizeTestProgress({ answers: { q1: 1 }, index: 99 }, 777)?.index).toBe(1);
  });
});
