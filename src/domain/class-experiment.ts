import { t } from '../i18n';
import { DAY_MS, sanitizeReflection } from './experiments';
import type { ClassExperiment } from './types';

export const CLASS_EXPERIMENT_DAYS = 7;
export const CLASS_EXPERIMENT_RESCHEDULE_DAYS = 7;
export const CLASS_EXPERIMENT_TEXT_MIN = 2;
export const CLASS_EXPERIMENT_TEXT_MAX = 40;

export type ClassExperimentTextValidation =
  { ok: true; value: string } | { ok: false; message: string };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** 환경 실험 문구를 한 줄로 정리하고 2~40자 범위인지 확인한다. */
export function validateClassExperimentText(raw: string): ClassExperimentTextValidation {
  if (typeof raw !== 'string') {
    return {
      ok: false,
      message: t(
        '환경 실험 문구를 다시 확인해 주세요.',
        'Please check the class experiment text again.',
      ),
    };
  }
  const cleaned = raw.replace(/\s+/g, ' ').trim();
  const length = [...cleaned].length;
  if (length < CLASS_EXPERIMENT_TEXT_MIN) {
    return {
      ok: false,
      message: t(
        `환경 실험은 ${CLASS_EXPERIMENT_TEXT_MIN}자 이상 적어 주세요.`,
        `Write at least ${CLASS_EXPERIMENT_TEXT_MIN} characters for the class experiment.`,
      ),
    };
  }
  if (length > CLASS_EXPERIMENT_TEXT_MAX) {
    return {
      ok: false,
      message: t(
        `환경 실험은 ${CLASS_EXPERIMENT_TEXT_MAX}자까지 쓸 수 있어요.`,
        `The class experiment can be up to ${CLASS_EXPERIMENT_TEXT_MAX} characters.`,
      ),
    };
  }
  return { ok: true, value: cleaned };
}

export function createClassExperiment(
  text: string,
  now: number = Date.now(),
): ClassExperiment | null {
  const checked = validateClassExperimentText(text);
  if (!checked.ok) return null;
  return {
    text: checked.value,
    startedAt: now,
    reviewAt: now + CLASS_EXPERIMENT_DAYS * DAY_MS,
    status: 'active',
    reflection: '',
    completedAt: null,
  };
}

export function normalizeClassExperiment(value: unknown): ClassExperiment | null {
  if (!isRecord(value)) return null;
  const { text, startedAt, reviewAt, status, reflection, completedAt } = value;
  if (typeof text !== 'string') return null;
  const checked = validateClassExperimentText(text);
  if (!checked.ok) return null;
  if (typeof startedAt !== 'number' || !Number.isFinite(startedAt) || startedAt <= 0) return null;
  if (typeof reviewAt !== 'number' || !Number.isFinite(reviewAt) || reviewAt < startedAt)
    return null;
  if (status !== 'active' && status !== 'done') return null;
  const normalizedCompletedAt =
    typeof completedAt === 'number' && Number.isFinite(completedAt) && completedAt > 0
      ? completedAt
      : null;
  return {
    text: checked.value,
    startedAt,
    reviewAt,
    status,
    reflection: sanitizeReflection(reflection),
    completedAt: status === 'done' ? (normalizedCompletedAt ?? startedAt) : normalizedCompletedAt,
  };
}

export function isClassExperimentDue(
  entry: Pick<ClassExperiment, 'status' | 'reviewAt'>,
  now: number = Date.now(),
): boolean {
  return entry.status === 'active' && now >= entry.reviewAt;
}

/** reviewAt까지 남은 날. 이미 지났으면 0 이하. */
export function daysUntilClassReview(
  entry: Pick<ClassExperiment, 'reviewAt'>,
  now: number = Date.now(),
): number {
  return Math.ceil((entry.reviewAt - now) / DAY_MS);
}
