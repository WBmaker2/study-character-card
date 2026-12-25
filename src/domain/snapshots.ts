import { t } from '../i18n';
import { emptyTypeCounts, sanitizeCount, totalParticipants } from './distribution';
import { type ClassSnapshot, TYPE_CODES } from './types';

export const MAX_CLASS_SNAPSHOTS = 10;
export const MAX_SNAPSHOT_LABEL_LENGTH = 30;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function stripControls(raw: string): string {
  let out = '';
  for (const char of raw) {
    const code = char.codePointAt(0) ?? 0;
    out += code < 0x20 || code === 0x7f ? ' ' : char;
  }
  return out;
}

/** 스냅샷 이름을 한 줄로 정리하고 30자까지 자른다. */
export function sanitizeSnapshotLabel(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const cleaned = stripControls(raw).replace(/\s+/g, ' ').trim();
  return [...cleaned].slice(0, MAX_SNAPSHOT_LABEL_LENGTH).join('');
}

/** 이름을 비워 두면 날짜로 기본 이름을 만든다. 예: "12. 24. 분포" */
export function defaultSnapshotLabel(timestamp: number): string {
  const date = new Date(timestamp);
  return t(
    `${date.getMonth() + 1}. ${date.getDate()}. 분포`,
    `Distribution ${date.getMonth() + 1}.${date.getDate()}`,
  );
}

export interface CreateSnapshotInput {
  label: string;
  counts: Record<string, unknown>;
  total: number;
  now?: number;
  id?: string;
}

/** 현재 분포로 스냅샷을 만든다. 참여 인원이 0명이면 저장하지 않는다(null). */
export function createClassSnapshot(input: CreateSnapshotInput): ClassSnapshot | null {
  const counts = emptyTypeCounts();
  for (const code of TYPE_CODES) counts[code] = sanitizeCount(input.counts?.[code]);
  if (totalParticipants(counts) === 0) return null;
  const savedAt = input.now ?? Date.now();
  const label = sanitizeSnapshotLabel(input.label) || defaultSnapshotLabel(savedAt);
  return {
    id: input.id ?? `snap-${savedAt}`,
    label,
    savedAt,
    counts,
    total: sanitizeCount(input.total),
  };
}

export function normalizeClassSnapshot(
  value: unknown,
  fallbackNow: number = Date.now(),
): ClassSnapshot | null {
  if (!isRecord(value)) return null;
  const { id, savedAt, counts, total } = value;
  if (typeof id !== 'string' || !id.trim() || id.length > 80) return null;
  if (!isRecord(counts)) return null;
  if (typeof savedAt !== 'number' || !Number.isFinite(savedAt) || savedAt <= 0) return null;
  const normalizedCounts = emptyTypeCounts();
  for (const code of TYPE_CODES) normalizedCounts[code] = sanitizeCount(counts[code]);
  if (totalParticipants(normalizedCounts) === 0) return null;
  return {
    id: id.trim(),
    label: sanitizeSnapshotLabel(value.label) || defaultSnapshotLabel(savedAt || fallbackNow),
    savedAt,
    counts: normalizedCounts,
    total: sanitizeCount(total),
  };
}
