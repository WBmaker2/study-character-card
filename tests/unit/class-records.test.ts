import { describe, expect, it } from 'vitest';
import { buildClassBackup, parseClassBackup, serializeClassBackup } from '../../src/domain/backup';
import {
  CLASS_EXPERIMENT_DAYS,
  createClassExperiment,
  daysUntilClassReview,
  isClassExperimentDue,
  normalizeClassExperiment,
  validateClassExperimentText,
} from '../../src/domain/class-experiment';
import { emptyTypeCounts } from '../../src/domain/distribution';
import { DAY_MS } from '../../src/domain/experiments';
import {
  createClassSnapshot,
  defaultSnapshotLabel,
  MAX_SNAPSHOT_LABEL_LENGTH,
  normalizeClassSnapshot,
  sanitizeSnapshotLabel,
} from '../../src/domain/snapshots';
import type { ClassCounts, ClassSnapshot } from '../../src/domain/types';

const NOW = 1_766_000_000_000;
const LOCAL_NOON = new Date(2026, 11, 24, 12, 0, 0).getTime();

describe('이번 주 우리 반 환경 실험', () => {
  it('문구는 한 줄로 정리하고 2~40자만 허용한다', () => {
    expect(validateClassExperimentText('  조용한  10분\n시간 갖기 ')).toEqual({
      ok: true,
      value: '조용한 10분 시간 갖기',
    });
    expect(validateClassExperimentText('').ok).toBe(false);
    expect(validateClassExperimentText('가').ok).toBe(false);
    expect(validateClassExperimentText('가'.repeat(41)).ok).toBe(false);
    expect(validateClassExperimentText('가'.repeat(40)).ok).toBe(true);
  });

  it('새 환경 실험은 일주일 뒤 돌아보도록 만든다', () => {
    const entry = createClassExperiment('  조용한 10분 시간 갖기  ', NOW);
    expect(entry).toEqual({
      text: '조용한 10분 시간 갖기',
      startedAt: NOW,
      reviewAt: NOW + CLASS_EXPERIMENT_DAYS * DAY_MS,
      status: 'active',
      reflection: '',
      completedAt: null,
    });
    expect(createClassExperiment('가', NOW)).toBeNull();
    expect(createClassExperiment('가'.repeat(41), NOW)).toBeNull();
  });

  it('잘못된 저장값은 버리고 완료 항목의 완료 시각이 없으면 시작 시각으로 채운다', () => {
    const base = createClassExperiment('조용한 10분 시간 갖기', NOW)!;
    expect(normalizeClassExperiment(null)).toBeNull();
    expect(normalizeClassExperiment({ ...base, text: '' })).toBeNull();
    expect(normalizeClassExperiment({ ...base, status: 'weird' })).toBeNull();
    expect(normalizeClassExperiment({ ...base, startedAt: 0 })).toBeNull();
    expect(normalizeClassExperiment({ ...base, reviewAt: NOW - 1 })).toBeNull();
    const normalized = normalizeClassExperiment({
      ...base,
      status: 'done',
      reflection: '첫 줄\n둘째 줄',
      completedAt: null,
    });
    expect(normalized?.status).toBe('done');
    expect(normalized?.completedAt).toBe(NOW);
    expect(normalized?.reflection).toBe('첫 줄 둘째 줄');
  });

  it('reviewAt이 지나야 돌아볼 시간이 되고 남은 날을 계산한다', () => {
    const entry = createClassExperiment('조용한 10분 시간 갖기', NOW)!;
    expect(isClassExperimentDue(entry, entry.reviewAt - 1)).toBe(false);
    expect(isClassExperimentDue(entry, entry.reviewAt)).toBe(true);
    expect(isClassExperimentDue({ ...entry, status: 'done' }, entry.reviewAt + 1)).toBe(false);
    expect(daysUntilClassReview(entry, NOW)).toBe(7);
    expect(daysUntilClassReview(entry, entry.reviewAt - 1000)).toBe(1);
    expect(daysUntilClassReview(entry, entry.reviewAt + DAY_MS)).toBe(-1);
  });
});

describe('학급 분포 스냅샷', () => {
  it('참여 인원이 0명이면 스냅샷을 만들지 않는다', () => {
    expect(
      createClassSnapshot({ label: '', counts: emptyTypeCounts(), total: 0, now: NOW }),
    ).toBeNull();
  });

  it('이름을 비우면 날짜 기본 이름으로 저장하고 30자까지 자른다', () => {
    const counts = { ...emptyTypeCounts(), MPS: 2, MIT: 1 };
    const snapshot = createClassSnapshot({ label: '', counts, total: 20, now: LOCAL_NOON });
    expect(snapshot).toMatchObject({
      id: `snap-${LOCAL_NOON}`,
      label: defaultSnapshotLabel(LOCAL_NOON),
      savedAt: LOCAL_NOON,
      total: 20,
    });
    expect(snapshot?.label).toBe('12. 24. 분포');
    expect(snapshot?.counts.MPS).toBe(2);
    expect(sanitizeSnapshotLabel('  가'.repeat(40)).length).toBe(MAX_SNAPSHOT_LABEL_LENGTH);
    expect(sanitizeSnapshotLabel('봄\n학기\u0007 분포')).toBe('봄 학기 분포');
  });

  it('저장된 스냅샷을 정규화하고 잘못된 값은 버린다', () => {
    expect(normalizeClassSnapshot(null)).toBeNull();
    expect(
      normalizeClassSnapshot({ id: 'a', savedAt: NOW, counts: emptyTypeCounts(), total: 0 }),
    ).toBeNull();
    expect(normalizeClassSnapshot({ id: '', savedAt: NOW, counts: { MPS: 1 } })).toBeNull();
    const normalized = normalizeClassSnapshot({
      id: ' snap-1 ',
      label: ' 3월 첫째 주 ',
      savedAt: NOW,
      counts: { MPS: 2.9, MIT: -1, EIT: 'x' },
      total: 30,
      extra: 'ignored',
    });
    expect(normalized).toMatchObject({ id: 'snap-1', label: '3월 첫째 주', total: 30 });
    expect(normalized?.counts.MPS).toBe(2);
    expect(normalized?.counts.MIT).toBe(0);
  });
});

describe('학급 분포 백업(JSON)', () => {
  const classCounts: ClassCounts = {
    counts: { ...emptyTypeCounts(), MPS: 4, MIT: 3, EIT: 1 },
    total: 20,
    updatedAt: NOW,
  };
  const experiment = createClassExperiment('조용한 10분 시간 갖기', NOW);
  const snapshot: ClassSnapshot = createClassSnapshot({
    id: 'snap-1',
    label: '3월',
    counts: classCounts.counts,
    total: 20,
    now: NOW,
  })!;

  it('만들고 직렬화한 뒤 다시 읽으면 같은 내용이 된다', () => {
    const backup = buildClassBackup(
      { classCounts, classExperiment: experiment, snapshots: [snapshot] },
      NOW,
    );
    expect(backup).toMatchObject({
      app: 'study-character-card',
      kind: 'class-backup',
      version: 1,
      exportedAt: NOW,
    });
    const parsed = parseClassBackup(serializeClassBackup(backup), NOW + 1);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.backup.classCounts).toEqual(classCounts);
    expect(parsed.backup.classExperiment).toEqual(experiment);
    expect(parsed.backup.snapshots).toEqual([snapshot]);
  });

  it('학급 인원이 집계 인원보다 작으면 집계 인원으로 올리고 같은 id 중복을 버린다', () => {
    const backup = buildClassBackup(
      {
        classCounts: { ...classCounts, total: 2 },
        classExperiment: null,
        snapshots: [snapshot, snapshot, { ...snapshot, id: 'snap-bad', counts: emptyTypeCounts() }],
      },
      NOW,
    );
    expect(backup.classCounts.total).toBe(8);
    expect(backup.snapshots).toHaveLength(1);
    // 저장 파일을 손으로 고쳐 total을 줄여도 복원 시 집계 인원 밑으로 내려가지 않는다.
    const raw = JSON.parse(serializeClassBackup(backup)) as Record<string, unknown>;
    (raw.classCounts as { total: number }).total = 3;
    const parsed = parseClassBackup(JSON.stringify(raw), NOW);
    expect(parsed.ok).toBe(true);
    if (parsed.ok) expect(parsed.backup.classCounts.total).toBe(8);
  });

  it('JSON이 아니거나 다른 파일이면 이유를 돌려준다', () => {
    const notJson = parseClassBackup('{broken');
    expect(notJson.ok).toBe(false);
    if (!notJson.ok) expect(notJson.message).toContain('JSON');
    const wrongApp = parseClassBackup(JSON.stringify({ app: 'other', kind: 'x', version: 1 }));
    expect(wrongApp.ok).toBe(false);
    if (!wrongApp.ok) expect(wrongApp.message).toContain('백업 파일이 아니에요');
    const wrongVersion = parseClassBackup(
      JSON.stringify({ app: 'study-character-card', kind: 'class-backup', version: 2 }),
    );
    expect(wrongVersion.ok).toBe(false);
    const noCounts = parseClassBackup(
      JSON.stringify({ app: 'study-character-card', kind: 'class-backup', version: 1 }),
    );
    expect(noCounts.ok).toBe(false);
    const badCounts = parseClassBackup(
      JSON.stringify({
        app: 'study-character-card',
        kind: 'class-backup',
        version: 1,
        classCounts: { counts: 'nope' },
      }),
    );
    expect(badCounts.ok).toBe(false);
  });

  it('스냅샷은 최대 10개까지만 복원한다', () => {
    const many = Array.from({ length: 14 }, (_, index) => ({
      ...snapshot,
      id: `snap-${index}`,
      savedAt: NOW + index,
    }));
    const parsed = parseClassBackup(
      JSON.stringify({
        app: 'study-character-card',
        kind: 'class-backup',
        version: 1,
        classCounts,
        snapshots: many,
      }),
      NOW,
    );
    expect(parsed.ok).toBe(true);
    if (parsed.ok) expect(parsed.backup.snapshots).toHaveLength(10);
  });
});
