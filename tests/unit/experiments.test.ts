import { describe, expect, it } from 'vitest';
import {
  createExperimentEntry,
  DAY_MS,
  daysUntilDue,
  EXPERIMENT_REVIEW_DAYS,
  isExperimentDue,
  MAX_REFLECTION_LENGTH,
  normalizeExperiment,
  pickReminderExperiment,
  sanitizeReflection,
  validateReflection,
} from '../../src/domain/experiments';
import type { ExperimentEntry } from '../../src/domain/types';

const NOW = 10_000;

function entry(overrides: Partial<ExperimentEntry> = {}): ExperimentEntry {
  return {
    ...createExperimentEntry({
      typeCode: 'MIT',
      sourceAnsweredAt: 100,
      experiment: '가장 어려운 과목을 아침에 15분 먼저 시작해 보기',
      now: NOW,
    }),
    ...overrides,
  };
}

describe('실험 회고 검증', () => {
  it('줄바꿈과 제어문자를 공백으로 정리하고 80자까지 자른다', () => {
    expect(sanitizeReflection('  첫 줄\n둘째 줄\t셋째  ')).toBe('첫 줄 둘째 줄 셋째');
    expect(sanitizeReflection(null)).toBe('');
    expect([...sanitizeReflection('가'.repeat(120))]).toHaveLength(MAX_REFLECTION_LENGTH);
  });

  it('빈 회고는 허용하고 80자를 넘으면 오류를 돌려준다', () => {
    expect(validateReflection('')).toEqual({ ok: true, value: '' });
    expect(validateReflection('  해냈다!  ')).toEqual({ ok: true, value: '해냈다!' });
    expect(validateReflection('가'.repeat(80)).ok).toBe(true);
    const tooLong = validateReflection('가'.repeat(81));
    expect(tooLong.ok).toBe(false);
    if (!tooLong.ok) expect(tooLong.message).toContain('80자');
    // 줄바꿈은 길이에 포함되지 않고 공백으로 정리된다.
    expect(validateReflection('첫 줄\n둘째 줄')).toEqual({ ok: true, value: '첫 줄 둘째 줄' });
  });
});

describe('실험 항목 생성과 정규화', () => {
  it('새 실험은 3일 뒤 돌아보도록 만들어진다', () => {
    const created = createExperimentEntry({
      typeCode: 'EIS',
      sourceAnsweredAt: 1234,
      experiment: '  실험 문구  ',
      now: NOW,
    });
    expect(created.id).toBe('exp-1234');
    expect(created.experiment).toBe('실험 문구');
    expect(created.status).toBe('active');
    expect(created.dueAt).toBe(NOW + EXPERIMENT_REVIEW_DAYS * DAY_MS);
    expect(created.reflection).toBe('');
    expect(created.completedAt).toBeNull();
  });

  it('잘못된 저장값은 버리고, 완료 항목의 완료 시각이 없으면 저장 시각으로 채운다', () => {
    expect(normalizeExperiment(null)).toBeNull();
    expect(normalizeExperiment({ ...entry(), typeCode: 'NOPE' })).toBeNull();
    expect(normalizeExperiment({ ...entry(), experiment: '' })).toBeNull();
    expect(normalizeExperiment({ ...entry(), dueAt: 1 })).toBeNull();
    const normalized = normalizeExperiment({
      ...entry(),
      status: 'done',
      completedAt: null,
      reflection: '줄\n바꿈',
    });
    expect(normalized?.status).toBe('done');
    expect(normalized?.completedAt).toBe(NOW);
    expect(normalized?.reflection).toBe('줄 바꿈');
  });
});

describe('실험 시기와 홈 리마인더 선택', () => {
  it('dueAt이 지나야 돌아볼 시간이 된다', () => {
    const active = entry();
    expect(isExperimentDue(active, active.dueAt - 1)).toBe(false);
    expect(isExperimentDue(active, active.dueAt)).toBe(true);
    expect(daysUntilDue(active, NOW)).toBe(3);
    expect(daysUntilDue(active, active.dueAt - 1)).toBe(1);
    expect(daysUntilDue(active, active.dueAt + DAY_MS)).toBe(-1);
    expect(isExperimentDue({ ...active, status: 'done' }, active.dueAt + DAY_MS)).toBe(false);
  });

  it('활성 실험이 없으면 null을 돌려준다', () => {
    expect(pickReminderExperiment([], NOW)).toBeNull();
    expect(pickReminderExperiment([{ ...entry(), status: 'done' }], NOW)).toBeNull();
  });

  it('기한이 지난 활성 실험 중 가장 오래된 것을 먼저 고른다', () => {
    const dueOld = entry({ id: 'old', sourceAnsweredAt: 1, dueAt: NOW - 2 * DAY_MS });
    const dueNew = entry({ id: 'new', sourceAnsweredAt: 2, dueAt: NOW - DAY_MS });
    const upcoming = entry({ id: 'soon', sourceAnsweredAt: 3, dueAt: NOW + DAY_MS });
    const picked = pickReminderExperiment([upcoming, dueNew, dueOld], NOW);
    expect(picked?.id).toBe('old');
  });

  it('기한이 지난 실험이 없으면 가장 최근에 저장한 활성 실험을 고른다', () => {
    const first = entry({
      id: 'first',
      sourceAnsweredAt: 1,
      createdAt: 100,
      dueAt: 100 + 3 * DAY_MS,
    });
    const second = entry({
      id: 'second',
      sourceAnsweredAt: 2,
      createdAt: 500,
      dueAt: 500 + 3 * DAY_MS,
    });
    expect(pickReminderExperiment([first, second], 600)?.id).toBe('second');
  });
});
