import { t } from '../i18n';
import { normalizeClassExperiment } from './class-experiment';
import { emptyTypeCounts, sanitizeCount, totalParticipants } from './distribution';
import { MAX_CLASS_SNAPSHOTS, normalizeClassSnapshot } from './snapshots';
import { type ClassCounts, type ClassExperiment, type ClassSnapshot, TYPE_CODES } from './types';

export const BACKUP_APP = 'study-character-card';
export const BACKUP_KIND = 'class-backup';
export const BACKUP_VERSION = 1;

/** 학급 분포·스냅샷·환경 실험을 다른 기기로 옮기는 로컬 JSON 백업. 개인 데이터는 없다. */
export interface ClassBackup {
  app: typeof BACKUP_APP;
  kind: typeof BACKUP_KIND;
  version: number;
  exportedAt: number;
  classCounts: ClassCounts;
  classExperiment: ClassExperiment | null;
  snapshots: ClassSnapshot[];
}

export interface ClassBackupInput {
  classCounts: ClassCounts;
  classExperiment: ClassExperiment | null;
  snapshots: readonly ClassSnapshot[];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function normalizeCounts(rawCounts: unknown, rawTotal: unknown): ClassCounts | null {
  if (!isRecord(rawCounts)) return null;
  const counts = emptyTypeCounts();
  for (const code of TYPE_CODES) counts[code] = sanitizeCount(rawCounts[code]);
  const counted = totalParticipants(counts);
  let total = sanitizeCount(rawTotal);
  // 학급 인원이 집계 인원보다 작으면 집계 인원까지 올려 데이터가 잘리지 않게 한다.
  if (total > 0 && total < counted) total = counted;
  return { counts, total, updatedAt: 0 };
}

export function buildClassBackup(input: ClassBackupInput, now: number = Date.now()): ClassBackup {
  const normalized = normalizeCounts(input.classCounts.counts, input.classCounts.total);
  const classCounts: ClassCounts = normalized
    ? { ...normalized, updatedAt: input.classCounts.updatedAt || now }
    : { counts: emptyTypeCounts(), total: 0, updatedAt: now };
  const snapshots: ClassSnapshot[] = [];
  for (const item of input.snapshots) {
    const snapshot = normalizeClassSnapshot(item, now);
    if (!snapshot) continue;
    if (snapshots.some((existing) => existing.id === snapshot.id)) continue;
    snapshots.push(snapshot);
    if (snapshots.length >= MAX_CLASS_SNAPSHOTS) break;
  }
  return {
    app: BACKUP_APP,
    kind: BACKUP_KIND,
    version: BACKUP_VERSION,
    exportedAt: now,
    classCounts,
    classExperiment: input.classExperiment ? normalizeClassExperiment(input.classExperiment) : null,
    snapshots,
  };
}

export function serializeClassBackup(backup: ClassBackup): string {
  return `${JSON.stringify(backup, null, 2)}\n`;
}

export type ParseBackupResult = { ok: true; backup: ClassBackup } | { ok: false; message: string };

/** 백업 JSON 문자열을 검사하고 안전하게 정리한다. 형식이 다르면 이유를 돌려준다. */
export function parseClassBackup(raw: string, now: number = Date.now()): ParseBackupResult {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return {
      ok: false,
      message: t(
        '백업 파일을 읽지 못했어요. JSON 파일인지 확인해 주세요.',
        'Could not read the backup file. Check that it is a JSON file.',
      ),
    };
  }
  if (!isRecord(parsed)) {
    return {
      ok: false,
      message: t(
        '공부 캐릭터 카드 학급 분포 백업 파일이 아니에요.',
        'This is not a Study Character Card class distribution backup file.',
      ),
    };
  }
  if (parsed.app !== BACKUP_APP || parsed.kind !== BACKUP_KIND) {
    return {
      ok: false,
      message: t(
        '공부 캐릭터 카드 학급 분포 백업 파일이 아니에요.',
        'This is not a Study Character Card class distribution backup file.',
      ),
    };
  }
  if (parsed.version !== BACKUP_VERSION) {
    return {
      ok: false,
      message: t(
        '지원하지 않는 백업 파일 버전이에요.',
        'This backup file version is not supported.',
      ),
    };
  }
  if (!isRecord(parsed.classCounts) || !isRecord(parsed.classCounts.counts)) {
    return {
      ok: false,
      message: t('백업 파일에 학급 분포가 없어요.', 'The backup file has no class distribution.'),
    };
  }
  const normalized = normalizeCounts(parsed.classCounts.counts, parsed.classCounts.total);
  if (!normalized)
    return {
      ok: false,
      message: t(
        '백업 파일의 학급 분포를 읽지 못했어요.',
        'Could not read the class distribution in the backup file.',
      ),
    };
  const updatedAt =
    typeof parsed.classCounts.updatedAt === 'number' &&
    Number.isFinite(parsed.classCounts.updatedAt) &&
    parsed.classCounts.updatedAt > 0
      ? parsed.classCounts.updatedAt
      : now;

  const snapshots: ClassSnapshot[] = [];
  if (Array.isArray(parsed.snapshots)) {
    for (const item of parsed.snapshots) {
      const snapshot = normalizeClassSnapshot(item, now);
      if (!snapshot) continue;
      if (snapshots.some((existing) => existing.id === snapshot.id)) continue;
      snapshots.push(snapshot);
      if (snapshots.length >= MAX_CLASS_SNAPSHOTS) break;
    }
  }

  return {
    ok: true,
    backup: {
      app: BACKUP_APP,
      kind: BACKUP_KIND,
      version: BACKUP_VERSION,
      exportedAt:
        typeof parsed.exportedAt === 'number' && Number.isFinite(parsed.exportedAt)
          ? parsed.exportedAt
          : now,
      classCounts: { ...normalized, updatedAt },
      classExperiment: normalizeClassExperiment(parsed.classExperiment),
      snapshots,
    },
  };
}

export function backupFileName(now: number = Date.now()): string {
  const date = new Date(now);
  const pad = (value: number) => String(value).padStart(2, '0');
  return `study-character-class-backup_${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}.json`;
}
