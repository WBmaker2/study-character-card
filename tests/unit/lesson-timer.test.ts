import { describe, expect, it } from 'vitest';
import { LESSON_FLOWS } from '../../src/data/teacher-content';
import { buildTimerPlan, formatClock, parseStepMinutes } from '../../src/domain/lesson-timer';

describe('수업 타이머 계산', () => {
  it('"5분" 같은 단계 시간을 초로 바꾼다', () => {
    expect(parseStepMinutes('5분')).toBe(300);
    expect(parseStepMinutes('10분')).toBe(600);
    expect(parseStepMinutes('약 5분')).toBe(300);
    expect(parseStepMinutes('잠깐')).toBe(0);
  });

  it('수업 흐름에서 단계별 계획과 전체 시간을 만든다', () => {
    const shortFlow = LESSON_FLOWS.find((flow) => flow.id === 'short')!;
    const short = buildTimerPlan(shortFlow);
    expect(short.steps.map((step) => step.title)).toEqual([
      '테스트하기',
      '짝과 카드 소개',
      '분포 보기 · 토론',
      '환경 실험 정하기',
    ]);
    expect(short.steps.map((step) => step.seconds)).toEqual([300, 300, 600, 300]);
    expect(short.totalSeconds).toBe(1500);

    const fullFlow = LESSON_FLOWS.find((flow) => flow.id === 'full')!;
    const full = buildTimerPlan(fullFlow);
    expect(full.steps).toHaveLength(5);
    expect(full.totalSeconds).toBe(2400);
  });

  it('남은 초를 mm:ss로 표시한다', () => {
    expect(formatClock(0)).toBe('00:00');
    expect(formatClock(65)).toBe('01:05');
    expect(formatClock(600)).toBe('10:00');
    expect(formatClock(-5)).toBe('00:00');
    expect(formatClock(3599.9)).toBe('59:59');
  });
});
