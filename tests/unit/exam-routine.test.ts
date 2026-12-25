import { describe, expect, it } from 'vitest';
import { EXAM_ROUTINES, EXAM_ROUTINES_EN } from '../../src/data/exam-routine';
import {
  EXAM_ROUTINE_PHASES,
  examRoutinePhasesFor,
  validateExamRoutines,
} from '../../src/domain/exam-routine';
import { TYPE_CODES } from '../../src/domain/types';

function cloneRoutines() {
  return JSON.parse(JSON.stringify(EXAM_ROUTINES)) as typeof EXAM_ROUTINES;
}

describe('시험 기간 루틴 카드 콘텐츠', () => {
  it('8유형 × 3단계 × 3개 루틴이 검증 규칙을 통과한다', () => {
    expect(validateExamRoutines(EXAM_ROUTINES)).toEqual([]);
    expect(EXAM_ROUTINE_PHASES.map((phase) => phase.id)).toEqual(['d3', 'd1', 'day']);
    for (const code of TYPE_CODES) {
      for (const phase of EXAM_ROUTINE_PHASES) {
        expect(EXAM_ROUTINES[code][phase.id]).toHaveLength(3);
      }
    }
  });

  it('빠진 유형·항목 수·길이·금칙어·맺음말 위반을 잡아낸다', () => {
    const routines = cloneRoutines();
    delete (routines as Record<string, unknown>).MPS;
    expect(validateExamRoutines(routines).some((error) => error.includes('MPS'))).toBe(true);

    const shortItems = cloneRoutines();
    shortItems.MIT.d3 = ['하나만 있어요.'] as never;
    expect(validateExamRoutines(shortItems).some((error) => error.includes('MIT.d3'))).toBe(true);

    const banned = cloneRoutines();
    banned.EIT.day[0] = '너는 천재니까 시험 당일엔 아무 준비나 해도 돼요.';
    const bannedErrors = validateExamRoutines(banned);
    expect(bannedErrors.some((error) => error.includes('천재'))).toBe(true);

    const long = cloneRoutines();
    long.MPT.d1[0] = `${'가'.repeat(70)}요.`;
    expect(validateExamRoutines(long).some((error) => error.includes('길이는'))).toBe(true);

    const ending = cloneRoutines();
    ending.EPS.day[0] = '시험 당일엔 천천히 시작';
    expect(validateExamRoutines(ending).some((error) => error.includes('맺음말'))).toBe(true);

    expect(validateExamRoutines(null)).toEqual(['exam-routine: 유형별 루틴 객체가 필요합니다.']);
  });
});

describe('시험 기간 루틴 카드 영어 콘텐츠', () => {
  it('영어 루틴 8유형 × 3단계 × 3개가 영어 검증 규칙을 통과한다', () => {
    expect(validateExamRoutines(EXAM_ROUTINES_EN, 'en')).toEqual([]);
    for (const code of TYPE_CODES) {
      for (const phase of EXAM_ROUTINE_PHASES) {
        expect(EXAM_ROUTINES_EN[code][phase.id]).toHaveLength(3);
        for (const item of EXAM_ROUTINES_EN[code][phase.id]) {
          expect(item.length).toBeGreaterThanOrEqual(10);
          expect(item.length).toBeLessThanOrEqual(130);
          expect(item).toMatch(/[.!]["')]?$/);
        }
      }
    }
    expect(examRoutinePhasesFor('en').map((phase) => phase.label)).toEqual([
      '3 days before the test',
      'The day before',
      'Test day',
    ]);
    expect(examRoutinePhasesFor('ko').map((phase) => phase.label)).toEqual([
      '시험 3일 전',
      '시험 하루 전',
      '시험 당일',
    ]);
  });

  it('영어 규칙에서 금칙어·맺음말 위반을 잡아낸다', () => {
    const banned = JSON.parse(JSON.stringify(EXAM_ROUTINES_EN)) as typeof EXAM_ROUTINES_EN;
    banned.MIT.d3[0] = 'You are a genius, so you do not need to prepare.';
    expect(
      validateExamRoutines(banned, 'en').some((error) => error.toLowerCase().includes('genius')),
    ).toBe(true);
    const ending = JSON.parse(JSON.stringify(EXAM_ROUTINES_EN)) as typeof EXAM_ROUTINES_EN;
    ending.EPS.day[0] = 'Start slowly on test day';
    expect(validateExamRoutines(ending, 'en').some((error) => error.includes('맺음말'))).toBe(true);
  });
});
