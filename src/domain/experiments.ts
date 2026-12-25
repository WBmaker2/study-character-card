import { t } from '../i18n';
import { isTypeCode } from './content';
import type { ExperimentEntry, TypeCode } from './types';

export const DAY_MS = 24 * 60 * 60 * 1000;
export const EXPERIMENT_REVIEW_DAYS = 3;
export const EXPERIMENT_RESCHEDULE_DAYS = 2;
export const MAX_EXPERIMENTS = 10;
export const MAX_REFLECTION_LENGTH = 80;

export type ReflectionValidation = { ok: true; value: string } | { ok: false; message: string };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** 저장소에 남은 회고 문자열을 안전하게 정리한다. (줄바꿈·제어문자 제거, 80자 제한) */
export function sanitizeReflection(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  let withoutControls = '';
  for (const char of raw) {
    const code = char.codePointAt(0) ?? 0;
    withoutControls += code < 0x20 || code === 0x7f ? ' ' : char;
  }
  const cleaned = withoutControls.replace(/\s+/g, ' ').trim();
  return [...cleaned].slice(0, MAX_REFLECTION_LENGTH).join('');
}

/** 사용자가 입력한 한 줄 돌아보기를 검사한다. (선택 입력, 최대 80자) */
export function validateReflection(raw: string): ReflectionValidation {
  if (typeof raw !== 'string') {
    return {
      ok: false,
      message: t('돌아보기 내용을 다시 확인해 주세요.', 'Please check your reflection again.'),
    };
  }
  const value = sanitizeReflection(raw);
  if ([...raw.replace(/\s+/g, ' ').trim()].length > MAX_REFLECTION_LENGTH) {
    return {
      ok: false,
      message: t(
        `돌아보기는 ${MAX_REFLECTION_LENGTH}자까지 쓸 수 있어요.`,
        `Your reflection can be up to ${MAX_REFLECTION_LENGTH} characters.`,
      ),
    };
  }
  return { ok: true, value };
}

export function createExperimentEntry(input: {
  typeCode: TypeCode;
  sourceAnsweredAt: number;
  experiment: string;
  now?: number;
}): ExperimentEntry {
  const now = input.now ?? Date.now();
  return {
    id: `exp-${input.sourceAnsweredAt}`,
    typeCode: input.typeCode,
    sourceAnsweredAt: input.sourceAnsweredAt,
    experiment: input.experiment.trim(),
    createdAt: now,
    dueAt: now + EXPERIMENT_REVIEW_DAYS * DAY_MS,
    status: 'active',
    reflection: '',
    completedAt: null,
  };
}

export function normalizeExperiment(value: unknown): ExperimentEntry | null {
  if (!isRecord(value)) return null;
  const {
    id,
    typeCode,
    sourceAnsweredAt,
    experiment,
    createdAt,
    dueAt,
    status,
    reflection,
    completedAt,
  } = value;
  if (typeof id !== 'string' || !id.trim()) return null;
  if (!isTypeCode(typeCode)) return null;
  if (
    typeof sourceAnsweredAt !== 'number' ||
    !Number.isFinite(sourceAnsweredAt) ||
    sourceAnsweredAt <= 0
  )
    return null;
  if (typeof experiment !== 'string' || !experiment.trim() || experiment.length > 120) return null;
  if (typeof createdAt !== 'number' || !Number.isFinite(createdAt) || createdAt <= 0) return null;
  if (typeof dueAt !== 'number' || !Number.isFinite(dueAt) || dueAt < createdAt) return null;
  if (status !== 'active' && status !== 'done') return null;
  const normalizedCompletedAt =
    typeof completedAt === 'number' && Number.isFinite(completedAt) && completedAt > 0
      ? completedAt
      : null;
  return {
    id: id.trim(),
    typeCode,
    sourceAnsweredAt,
    experiment: experiment.trim(),
    createdAt,
    dueAt,
    status,
    reflection: sanitizeReflection(reflection),
    completedAt: status === 'done' ? (normalizedCompletedAt ?? createdAt) : normalizedCompletedAt,
  };
}

export function isExperimentDue(
  entry: Pick<ExperimentEntry, 'status' | 'dueAt'>,
  now: number = Date.now(),
): boolean {
  return entry.status === 'active' && now >= entry.dueAt;
}

/** dueAt까지 남은 날. 이미 지났으면 0 이하. */
export function daysUntilDue(
  entry: Pick<ExperimentEntry, 'dueAt'>,
  now: number = Date.now(),
): number {
  return Math.ceil((entry.dueAt - now) / DAY_MS);
}

/**
 * 홈 화면에 보여 줄 실험 하나를 고른다.
 * 기한이 지난 활성 실험 중 가장 오래된 것 → 없으면 가장 최근에 저장한 활성 실험.
 */
export function pickReminderExperiment(
  entries: readonly ExperimentEntry[],
  now: number = Date.now(),
): ExperimentEntry | null {
  const active = entries.filter((entry) => entry.status === 'active');
  if (active.length === 0) return null;
  const due = active.filter((entry) => now >= entry.dueAt).sort((a, b) => a.dueAt - b.dueAt);
  if (due.length > 0) return due[0];
  return [...active].sort((a, b) => b.createdAt - a.createdAt)[0];
}
