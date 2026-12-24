import { describe, expect, it } from 'vitest';
import { contentPack, getReachableTypeCodes } from '../../src/domain/content';
import {
  AXIS_ORDER,
  itemScore,
  readAllAxes,
  readAxis,
  scoreTest,
  type TestAnswers,
} from '../../src/domain/scoring';
import type { AnswerValue, QuestionId, TypeCode } from '../../src/domain/types';

const ZERO_ANSWERS: TestAnswers = {
  q1: 0,
  q2: 0,
  q3: 0,
  q4: 0,
  q5: 0,
  q6: 0,
  q7: 0,
  q8: 0,
  q9: 0,
};

const THREE_ANSWERS: TestAnswers = {
  q1: 3,
  q2: 3,
  q3: 3,
  q4: 3,
  q5: 3,
  q6: 3,
  q7: 3,
  q8: 3,
  q9: 3,
};

function withAnswers(patch: TestAnswers): TestAnswers {
  return { ...ZERO_ANSWERS, ...patch };
}

describe('itemScore: 역문항 뒤집기', () => {
  it('정문항은 응답값을 그대로 점수로 쓴다', () => {
    expect(itemScore('positive', 0)).toBe(0);
    expect(itemScore('positive', 1)).toBe(1);
    expect(itemScore('positive', 2)).toBe(2);
    expect(itemScore('positive', 3)).toBe(3);
  });

  it('역문항은 3 - v로 뒤집는다 (0↔3, 1↔2)', () => {
    expect(itemScore('reverse', 0)).toBe(3);
    expect(itemScore('reverse', 1)).toBe(2);
    expect(itemScore('reverse', 2)).toBe(1);
    expect(itemScore('reverse', 3)).toBe(0);
  });

  it('잘못된 방향이나 응답값은 오류를 던진다', () => {
    expect(() => itemScore('sideways' as never, 1)).toThrow();
    expect(() => itemScore('positive', 4 as AnswerValue)).toThrow();
    expect(() => itemScore('reverse', -1 as AnswerValue)).toThrow();
    expect(() => itemScore('positive', 1.5 as AnswerValue)).toThrow();
  });
});

describe('scoreTest: 축 점수와 유형 코드', () => {
  it('설계 문서의 채점 예시와 일치한다', () => {
    const answers: TestAnswers = {
      q1: 3,
      q2: 2,
      q3: 2,
      q4: 1,
      q5: 2,
      q6: 3,
      q7: 2,
      q8: 1,
      q9: 2,
    };
    const now = 1_766_000_000_000;
    const result = scoreTest(answers, contentPack, now);
    expect(result.scores).toEqual({ morning: 6, planner: 3, together: 6 });
    expect(result.typeCode).toBe('MIT');
    expect(result.answeredAt).toBe(now);
    expect(result.contentVersion).toBe(1);
  });

  it('모든 문항에 0을 고르면 EIS, 3을 고르면 MPT가 나온다', () => {
    const zero = scoreTest(ZERO_ANSWERS, contentPack, 100);
    expect(zero.scores).toEqual({ morning: 3, planner: 3, together: 3 });
    expect(zero.typeCode).toBe('EIS');

    const three = scoreTest(THREE_ANSWERS, contentPack, 100);
    expect(three.scores).toEqual({ morning: 6, planner: 6, together: 6 });
    expect(three.typeCode).toBe('MPT');
  });

  it('세 축 모두 경계 4점과 5점에서 유형 코드가 바뀐다', () => {
    const cases: {
      axis: 'morning' | 'planner' | 'together';
      question: QuestionId;
      lowCode: TypeCode;
      highCode: TypeCode;
    }[] = [
      { axis: 'morning', question: 'q3', lowCode: 'EIS', highCode: 'MIS' },
      { axis: 'planner', question: 'q4', lowCode: 'EIS', highCode: 'EPS' },
      { axis: 'together', question: 'q7', lowCode: 'EIS', highCode: 'EIT' },
    ];

    for (const testCase of cases) {
      const low = scoreTest(withAnswers({ [testCase.question]: 1 }), contentPack, 100);
      expect(low.scores[testCase.axis]).toBe(4);
      expect(low.typeCode).toBe(testCase.lowCode);

      const high = scoreTest(withAnswers({ [testCase.question]: 2 }), contentPack, 100);
      expect(high.scores[testCase.axis]).toBe(5);
      expect(high.typeCode).toBe(testCase.highCode);
    }
  });

  it('축 점수는 항상 0~9 정수라서 4.5 동점이 나오지 않는다', () => {
    for (const axis of AXIS_ORDER) {
      const questions = contentPack.questions.filter((question) => question.axis === axis);
      expect(questions).toHaveLength(3);
      const scores = new Set<number>();

      for (let a = 0; a <= 3; a += 1) {
        for (let b = 0; b <= 3; b += 1) {
          for (let c = 0; c <= 3; c += 1) {
            const answers = withAnswers({
              [questions[0].id]: a as AnswerValue,
              [questions[1].id]: b as AnswerValue,
              [questions[2].id]: c as AnswerValue,
            });
            const result = scoreTest(answers, contentPack, 1);
            const score = result.scores[axis];
            expect(Number.isInteger(score)).toBe(true);
            expect(score).toBeGreaterThanOrEqual(0);
            expect(score).toBeLessThanOrEqual(9);
            scores.add(score);
          }
        }
      }
      expect([...scores].sort((x, y) => x - y)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
    }
  });

  it('8개 유형 조합에 모두 도달할 수 있다', () => {
    const reached = new Set<TypeCode>();
    const high = 3;
    const low = 0;
    const combinations: [boolean, boolean, boolean][] = [
      [true, true, true],
      [true, true, false],
      [true, false, true],
      [true, false, false],
      [false, true, true],
      [false, true, false],
      [false, false, true],
      [false, false, false],
    ];

    for (const [m, p, t] of combinations) {
      // morning: q1(+), q2(역), q3(+) / planner: q4(+), q5(+), q6(역) / together: q7(+), q8(역), q9(+)
      const answers: TestAnswers = {
        q1: m ? high : low,
        q2: m ? low : high,
        q3: m ? high : low,
        q4: p ? high : low,
        q5: p ? high : low,
        q6: p ? low : high,
        q7: t ? high : low,
        q8: t ? low : high,
        q9: t ? high : low,
      };
      reached.add(scoreTest(answers, contentPack, 1).typeCode);
    }

    expect(reached.size).toBe(8);
    expect([...reached].sort()).toEqual([...getReachableTypeCodes(contentPack)].sort());
    expect([...reached].sort()).toEqual(['EIS', 'EIT', 'EPS', 'EPT', 'MIS', 'MIT', 'MPS', 'MPT']);
  });

  it('응답이 빠졌거나 정의되지 않은 값이면 결과를 만들지 않고 오류를 던진다', () => {
    const missing = { ...ZERO_ANSWERS };
    delete missing.q5;
    expect(() => scoreTest(missing, contentPack, 1)).toThrow(/q5/);

    expect(() => scoreTest({ ...ZERO_ANSWERS, q1: 9 as AnswerValue }, contentPack, 1)).toThrow(
      /q1/,
    );

    expect(() =>
      scoreTest({ ...ZERO_ANSWERS, q9: '2' as unknown as AnswerValue }, contentPack, 1),
    ).toThrow(/q9/);
  });
});

describe('readAxis: 카드에 쓰는 축 문장', () => {
  it('5점 이상은 앞쪽 성향, 4점 이하는 뒤쪽 성향으로 읽고 가까운 쪽 점수와 양쪽 점수를 함께 준다', () => {
    const morningHigh = readAxis('morning', 6, contentPack);
    expect(morningHigh.isHigh).toBe(true);
    expect(morningHigh.text).toBe('아침 쪽 6/9');
    expect(morningHigh.rawText).toBe('아침 6 · 저녁 3');
    expect(morningHigh.leaningScore).toBe(6);
    expect(morningHigh.otherScore).toBe(3);
    expect(morningHigh.leaningLabel).toBe('아침');
    expect(morningHigh.otherLabel).toBe('저녁');

    const morningLow = readAxis('morning', 4, contentPack);
    expect(morningLow.isHigh).toBe(false);
    // 원점수는 4점(아침 기준)이지만, 가까운 쪽은 저녁이므로 저녁에서 센 5/9로 표시한다.
    expect(morningLow.score).toBe(4);
    expect(morningLow.text).toBe('저녁 쪽 5/9');
    expect(morningLow.rawText).toBe('아침 4 · 저녁 5');
    expect(morningLow.leaningScore).toBe(5);
    expect(morningLow.otherScore).toBe(4);
    expect(morningLow.leaningLabel).toBe('저녁');
    expect(morningLow.otherLabel).toBe('아침');

    const together = readAllAxes({ morning: 6, planner: 3, together: 7 }, contentPack);
    expect(together.map((axis) => axis.text)).toEqual([
      '아침 쪽 6/9',
      '즉흥 쪽 6/9',
      '함께 쪽 7/9',
    ]);
    expect(together.map((axis) => axis.rawText)).toEqual([
      '아침 6 · 저녁 3',
      '계획 3 · 즉흥 6',
      '함께 7 · 혼자 2',
    ]);
  });

  it('점수 4와 5 경계에서 가까운 쪽 점수는 각각 5/9로 같고 가까운 쪽 라벨만 바뀐다', () => {
    const four = readAxis('planner', 4, contentPack);
    const five = readAxis('planner', 5, contentPack);
    expect(four.text).toBe('즉흥 쪽 5/9');
    expect(five.text).toBe('계획 쪽 5/9');
    expect(four.rawText).toBe('계획 4 · 즉흥 5');
    expect(five.rawText).toBe('계획 5 · 즉흥 4');
  });

  it('축 점수 범위를 벗어나면 오류를 던진다', () => {
    expect(() => readAxis('planner', 10, contentPack)).toThrow();
    expect(() => readAxis('planner', 4.5, contentPack)).toThrow();
    expect(() => readAxis('planner', -1, contentPack)).toThrow();
  });
});
