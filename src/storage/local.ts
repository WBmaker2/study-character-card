import { normalizeClassExperiment } from '../domain/class-experiment';
import { emptyTypeCounts, sanitizeCount } from '../domain/distribution';
import { MAX_EXPERIMENTS, normalizeExperiment } from '../domain/experiments';
import { readStoredNickname } from '../domain/nickname';
import type { TestAnswers } from '../domain/scoring';
import { MAX_CLASS_SNAPSHOTS, normalizeClassSnapshot } from '../domain/snapshots';
import { normalizeTestProgress } from '../domain/test-progress';
import {
  type AxisScores,
  CARD_THEMES,
  type CardTheme,
  type ClassCounts,
  type ClassExperiment,
  type ClassSnapshot,
  DEFAULT_SETTINGS,
  type ExperimentEntry,
  type FontSizeSetting,
  type Settings,
  type TestResult,
  type Tone,
  TYPE_CODES,
  type TypeCode,
} from '../domain/types';
import { isSupportedLocale, type Locale } from '../i18n';
import { isValidRoomCode } from '../realtime/room';

export const STORAGE_NAMESPACE = 'study-character:v1';

/** localStorage 키 (기기에 남는 기록) */
export const storageKeys = {
  results: `${STORAGE_NAMESPACE}:myResults`,
  classCounts: `${STORAGE_NAMESPACE}:classCounts`,
  settings: `${STORAGE_NAMESPACE}:settings`,
  lastNickname: `${STORAGE_NAMESPACE}:lastNickname`,
  experiments: `${STORAGE_NAMESPACE}:experiments`,
  classExperiment: `${STORAGE_NAMESPACE}:classExperiment`,
  classSnapshots: `${STORAGE_NAMESPACE}:classSnapshots`,
  customContent: `${STORAGE_NAMESPACE}:customContent`,
} as const;

/** sessionStorage 키 (탭을 닫으면 사라지는 임시 기록) */
export const sessionKeys = {
  session: `${STORAGE_NAMESPACE}:session`,
  classLocked: `${STORAGE_NAMESPACE}:classLocked`,
  testProgress: `${STORAGE_NAMESPACE}:testProgress`,
  liveRoom: `${STORAGE_NAMESPACE}:liveRoom`,
  liveJoinCode: `${STORAGE_NAMESPACE}:liveJoinCode`,
  liveVoterId: `${STORAGE_NAMESPACE}:liveVoterId`,
  liveSubmitted: `${STORAGE_NAMESPACE}:liveSubmitted`,
} as const;

export const MAX_STORED_RESULTS = 5;

export interface KeyValueStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

/** localStorage를 쓸 수 없는 환경(사생활 보호 모드 등)에서도 앱이 동작하도록 메모리 저장소를 제공한다. */
export class MemoryStorage implements KeyValueStorage {
  private data = new Map<string, string>();

  getItem(key: string): string | null {
    return this.data.has(key) ? (this.data.get(key) ?? null) : null;
  }

  setItem(key: string, value: string): void {
    this.data.set(key, String(value));
  }

  removeItem(key: string): void {
    this.data.delete(key);
  }
}

/** localStorage에 실제로 저장할 수 있는 환경인지 확인한다. (사생활 보호 모드·용량 차단 등 구분) */
export function isPersistentStorageAvailable(): boolean {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return false;
    const probe = `${STORAGE_NAMESPACE}:probe`;
    window.localStorage.setItem(probe, '1');
    window.localStorage.removeItem(probe);
    return true;
  } catch {
    return false;
  }
}

export function getBrowserLocalStorage(): KeyValueStorage {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const probe = `${STORAGE_NAMESPACE}:probe`;
      window.localStorage.setItem(probe, '1');
      window.localStorage.removeItem(probe);
      return window.localStorage;
    }
  } catch {
    // 저장소 접근이 막힌 브라우저에서는 메모리 저장으로 대체한다.
  }
  return new MemoryStorage();
}

export function getBrowserSessionStorage(): KeyValueStorage {
  try {
    if (typeof window !== 'undefined' && window.sessionStorage) {
      const probe = `${STORAGE_NAMESPACE}:probe`;
      window.sessionStorage.setItem(probe, '1');
      window.sessionStorage.removeItem(probe);
      return window.sessionStorage;
    }
  } catch {
    // 무시하고 메모리 저장으로 대체한다.
  }
  return new MemoryStorage();
}

function parseJson(raw: string | null): unknown {
  if (raw === null) return null;
  try {
    return JSON.parse(raw) as unknown;
  } catch {
    return null;
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isScore(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= 9;
}

/** 저장된 결과에서 유형 코드·축 점수·날짜만 꺼낸다. 답변 원문 등 다른 필드는 버린다. */
export function normalizeResult(value: unknown): TestResult | null {
  if (!isRecord(value)) return null;
  const { typeCode, scores, answeredAt, contentVersion } = value;
  if (typeof typeCode !== 'string' || !/^[A-Z]{3}$/.test(typeCode)) return null;
  if (!isRecord(scores)) return null;
  const { morning, planner, together } = scores;
  if (!isScore(morning) || !isScore(planner) || !isScore(together)) return null;
  if (typeof answeredAt !== 'number' || !Number.isFinite(answeredAt) || answeredAt <= 0)
    return null;
  // 이전 버전 콘텐츠로 만든 결과도 보존한다. 화면에서 "이전 버전" 안내를 보여 줄 수 있도록 숫자만 확인한다.
  if (typeof contentVersion !== 'number' || !Number.isInteger(contentVersion) || contentVersion < 1)
    return null;
  return {
    typeCode: typeCode as TypeCode,
    scores: { morning, planner, together } satisfies AxisScores,
    answeredAt,
    contentVersion,
  };
}

export function normalizeClassCounts(
  value: unknown,
  fallbackNow: number = Date.now(),
): ClassCounts {
  if (!isRecord(value) || !isRecord(value.counts)) {
    return { counts: emptyTypeCounts(), total: 0, updatedAt: fallbackNow };
  }
  const counts = emptyTypeCounts();
  for (const code of TYPE_CODES) {
    counts[code] = sanitizeCount(value.counts[code]);
  }
  const total = sanitizeCount(value.total);
  const updatedAt =
    typeof value.updatedAt === 'number' && Number.isFinite(value.updatedAt) && value.updatedAt > 0
      ? value.updatedAt
      : fallbackNow;
  return { counts, total, updatedAt };
}

function normalizeSettings(value: unknown): Settings {
  const next: Settings = { ...DEFAULT_SETTINGS };
  if (!isRecord(value)) return next;
  if (CARD_THEMES.includes(value.theme as CardTheme)) next.theme = value.theme as CardTheme;
  if (value.fontSize === 'md' || value.fontSize === 'lg') {
    next.fontSize = value.fontSize as FontSizeSetting;
  }
  if (typeof value.reducedMotion === 'boolean') next.reducedMotion = value.reducedMotion;
  if (value.tone === 'basic' || value.tone === 'senior') next.tone = value.tone as Tone;
  if (typeof value.easyRead === 'boolean') next.easyRead = value.easyRead;
  if (isSupportedLocale(value.locale)) next.locale = value.locale as Locale;
  if (typeof value.autoRead === 'boolean') next.autoRead = value.autoRead;
  next.nickname = readStoredNickname(value.nickname);
  return next;
}

export interface ActiveSession {
  result: TestResult;
  added: boolean;
}

export interface LocalStoreOptions {
  /** localStorage에 실제 저장되는 환경인지. MemoryStorage 폴백이면 false. */
  persistent?: boolean;
}

export function createLocalStore(storage: KeyValueStorage, options: LocalStoreOptions = {}) {
  const persistent = options.persistent ?? !(storage instanceof MemoryStorage);

  const readResults = (): TestResult[] => {
    const parsed = parseJson(storage.getItem(storageKeys.results));
    if (!Array.isArray(parsed)) return [];
    const results: TestResult[] = [];
    for (const item of parsed) {
      const normalized = normalizeResult(item);
      if (!normalized) continue;
      if (results.some((result) => result.answeredAt === normalized.answeredAt)) continue;
      results.push(normalized);
      if (results.length >= MAX_STORED_RESULTS) break;
    }
    return results;
  };

  const writeResults = (results: TestResult[]): TestResult[] => {
    const limited = results.slice(0, MAX_STORED_RESULTS);
    try {
      storage.setItem(storageKeys.results, JSON.stringify(limited));
    } catch {
      // 저장 공간이 가득 차도 앱은 계속 동작한다.
    }
    return limited;
  };

  const readExperiments = (): ExperimentEntry[] => {
    const parsed = parseJson(storage.getItem(storageKeys.experiments));
    if (!Array.isArray(parsed)) return [];
    const entries: ExperimentEntry[] = [];
    const seen = new Set<string>();
    for (const item of parsed) {
      const normalized = normalizeExperiment(item);
      if (!normalized) continue;
      if (
        seen.has(normalized.id) ||
        entries.some((entry) => entry.sourceAnsweredAt === normalized.sourceAnsweredAt)
      ) {
        continue;
      }
      seen.add(normalized.id);
      entries.push(normalized);
      if (entries.length >= MAX_EXPERIMENTS) break;
    }
    return entries.sort((a, b) => b.createdAt - a.createdAt);
  };

  const writeExperiments = (entries: ExperimentEntry[]): ExperimentEntry[] => {
    const limited = [...entries]
      .sort((a, b) => b.createdAt - a.createdAt)
      .slice(0, MAX_EXPERIMENTS);
    try {
      storage.setItem(storageKeys.experiments, JSON.stringify(limited));
    } catch {
      // 무시
    }
    return limited;
  };

  return {
    persistent,

    loadResults(): TestResult[] {
      return readResults();
    },

    addResult(result: TestResult): TestResult[] {
      const normalized = normalizeResult(result);
      if (!normalized) return readResults();
      const existing = readResults().filter((item) => item.answeredAt !== normalized.answeredAt);
      // 최신 결과가 항상 앞에 오고, 최대 5개만 남긴다. 답변 원문은 저장하지 않는다.
      const next = [normalized, ...existing]
        .sort((a, b) => b.answeredAt - a.answeredAt)
        .slice(0, MAX_STORED_RESULTS);
      return writeResults(next);
    },

    /** 지난 결과 하나를 삭제한다. */
    removeResult(answeredAt: number): TestResult[] {
      const next = readResults().filter((item) => item.answeredAt !== answeredAt);
      return writeResults(next);
    },

    loadClassCounts(now: number = Date.now()): ClassCounts {
      return normalizeClassCounts(parseJson(storage.getItem(storageKeys.classCounts)), now);
    },

    saveClassCounts(data: ClassCounts): ClassCounts {
      const normalized: ClassCounts = {
        counts: { ...emptyTypeCounts(), ...data.counts },
        total: sanitizeCount(data.total),
        updatedAt:
          typeof data.updatedAt === 'number' && Number.isFinite(data.updatedAt)
            ? data.updatedAt
            : Date.now(),
      };
      for (const code of TYPE_CODES) normalized.counts[code] = sanitizeCount(data.counts[code]);
      try {
        storage.setItem(storageKeys.classCounts, JSON.stringify(normalized));
      } catch {
        // 무시
      }
      return normalized;
    },

    /** 분포 초기화: 유형 카운트와 학급 인원을 모두 0으로 되돌린다. */
    resetClassCounts(now: number = Date.now()): ClassCounts {
      const empty: ClassCounts = { counts: emptyTypeCounts(), total: 0, updatedAt: now };
      try {
        storage.setItem(storageKeys.classCounts, JSON.stringify(empty));
      } catch {
        // 무시
      }
      return empty;
    },

    loadSettings(): Settings {
      const parsed = parseJson(storage.getItem(storageKeys.settings));
      if (!isRecord(parsed)) {
        // settings가 없으면 :lastNickname에 남은 별명만 복구한다.
        const settings = normalizeSettings(null);
        settings.nickname = readStoredNickname(
          parseJson(storage.getItem(storageKeys.lastNickname)),
        );
        return settings;
      }
      return normalizeSettings(parsed);
    },

    saveSettings(settings: Settings): Settings {
      const normalized = normalizeSettings(settings);
      try {
        storage.setItem(storageKeys.settings, JSON.stringify(normalized));
        if (normalized.nickname)
          storage.setItem(storageKeys.lastNickname, JSON.stringify(normalized.nickname));
        else storage.removeItem(storageKeys.lastNickname);
      } catch {
        // 무시
      }
      return normalized;
    },

    loadExperiments(): ExperimentEntry[] {
      return readExperiments();
    },

    /** 실험을 저장하거나(새 항목) 같은 id의 항목을 바꾼다. sourceAnsweredAt 중복은 새로 넣지 않는다. */
    saveExperiment(entry: ExperimentEntry): ExperimentEntry[] {
      const normalized = normalizeExperiment(entry);
      if (!normalized) return readExperiments();
      const existing = readExperiments();
      const duplicate = existing.find(
        (item) =>
          item.id === normalized.id ||
          (item.sourceAnsweredAt === normalized.sourceAnsweredAt && item.id !== normalized.id),
      );
      const without = existing.filter(
        (item) =>
          item.id !== normalized.id && item.sourceAnsweredAt !== normalized.sourceAnsweredAt,
      );
      const saved =
        duplicate && duplicate.id !== normalized.id
          ? { ...normalized, id: duplicate.id }
          : normalized;
      return writeExperiments([saved, ...without]);
    },

    deleteExperiment(id: string): ExperimentEntry[] {
      return writeExperiments(readExperiments().filter((entry) => entry.id !== id));
    },

    loadClassExperiment(): ClassExperiment | null {
      return normalizeClassExperiment(parseJson(storage.getItem(storageKeys.classExperiment)));
    },

    saveClassExperiment(entry: ClassExperiment | null): ClassExperiment | null {
      const normalized = entry ? normalizeClassExperiment(entry) : null;
      try {
        if (normalized) {
          storage.setItem(storageKeys.classExperiment, JSON.stringify(normalized));
        } else {
          storage.removeItem(storageKeys.classExperiment);
        }
      } catch {
        // 무시
      }
      return normalized;
    },

    loadClassSnapshots(): ClassSnapshot[] {
      const parsed = parseJson(storage.getItem(storageKeys.classSnapshots));
      if (!Array.isArray(parsed)) return [];
      const snapshots: ClassSnapshot[] = [];
      for (const item of parsed) {
        const normalized = normalizeClassSnapshot(item);
        if (!normalized) continue;
        if (snapshots.some((existing) => existing.id === normalized.id)) continue;
        snapshots.push(normalized);
        if (snapshots.length >= MAX_CLASS_SNAPSHOTS) break;
      }
      return snapshots.sort((a, b) => b.savedAt - a.savedAt);
    },

    saveClassSnapshots(snapshots: readonly ClassSnapshot[]): ClassSnapshot[] {
      const normalized: ClassSnapshot[] = [];
      for (const snapshot of [...snapshots].sort((a, b) => b.savedAt - a.savedAt)) {
        const item = normalizeClassSnapshot(snapshot);
        if (!item) continue;
        if (normalized.some((existing) => existing.id === item.id)) continue;
        normalized.push(item);
        if (normalized.length >= MAX_CLASS_SNAPSHOTS) break;
      }
      try {
        storage.setItem(storageKeys.classSnapshots, JSON.stringify(normalized));
      } catch {
        // 무시
      }
      return normalized;
    },

    /** 학급 맞춤 콘텐츠팩 원본 JSON. 검증은 적용하는 쪽(store/content)에서 한다. */
    loadCustomContent(): unknown {
      return parseJson(storage.getItem(storageKeys.customContent));
    },

    hasCustomContent(): boolean {
      return storage.getItem(storageKeys.customContent) !== null;
    },

    saveCustomContent(pack: unknown): void {
      try {
        storage.setItem(storageKeys.customContent, JSON.stringify(pack));
      } catch {
        // 무시
      }
    },

    removeCustomContent(): void {
      try {
        storage.removeItem(storageKeys.customContent);
      } catch {
        // 무시
      }
    },

    clearAllData(): void {
      for (const key of Object.values(storageKeys)) {
        try {
          storage.removeItem(key);
        } catch {
          // 무시
        }
      }
    },
  };
}

export interface LiveRoomSession {
  code: string;
  hostToken: string;
  expiresAt: string | null;
}

export function createSessionStore(storage: KeyValueStorage) {
  return {
    load(): ActiveSession | null {
      const parsed = parseJson(storage.getItem(sessionKeys.session));
      if (!isRecord(parsed)) return null;
      const result = normalizeResult(parsed.result);
      if (!result) return null;
      return { result, added: parsed.added === true };
    },
    save(session: ActiveSession): void {
      const normalized = normalizeResult(session.result);
      if (!normalized) return;
      try {
        storage.setItem(
          sessionKeys.session,
          JSON.stringify({ result: normalized, added: session.added === true }),
        );
      } catch {
        // 무시
      }
    },
    clear(): void {
      try {
        storage.removeItem(sessionKeys.session);
      } catch {
        // 무시
      }
    },
    loadClassLocked(): boolean {
      return storage.getItem(sessionKeys.classLocked) === '1';
    },
    saveClassLocked(locked: boolean): void {
      try {
        if (locked) storage.setItem(sessionKeys.classLocked, '1');
        else storage.removeItem(sessionKeys.classLocked);
      } catch {
        // 무시
      }
    },

    // --- 테스트 진행 초안(탭 세션 동안만) ---
    loadTestProgress() {
      return normalizeTestProgress(parseJson(storage.getItem(sessionKeys.testProgress)));
    },
    saveTestProgress(answers: TestAnswers, index: number, now: number = Date.now()): void {
      const normalized = normalizeTestProgress({ answers, index, updatedAt: now }, now);
      try {
        if (normalized) {
          storage.setItem(sessionKeys.testProgress, JSON.stringify(normalized));
        } else {
          storage.removeItem(sessionKeys.testProgress);
        }
      } catch {
        // 무시
      }
    },
    clearTestProgress(): void {
      try {
        storage.removeItem(sessionKeys.testProgress);
      } catch {
        // 무시
      }
    },

    // --- 실시간 방(교사·학생 공통, 탭 세션 동안만) ---
    loadLiveRoom(): LiveRoomSession | null {
      const parsed = parseJson(storage.getItem(sessionKeys.liveRoom));
      if (!isRecord(parsed)) return null;
      if (!isValidRoomCode(parsed.code)) return null;
      if (typeof parsed.hostToken !== 'string' || !/^[a-z0-9]{16,128}$/.test(parsed.hostToken)) {
        return null;
      }
      return {
        code: parsed.code,
        hostToken: parsed.hostToken,
        expiresAt: typeof parsed.expiresAt === 'string' ? parsed.expiresAt : null,
      };
    },
    saveLiveRoom(room: LiveRoomSession | null): void {
      try {
        if (!room) {
          storage.removeItem(sessionKeys.liveRoom);
          return;
        }
        storage.setItem(sessionKeys.liveRoom, JSON.stringify(room));
      } catch {
        // 무시
      }
    },
    loadLiveJoinCode(): string | null {
      const code = storage.getItem(sessionKeys.liveJoinCode);
      return isValidRoomCode(code) ? code : null;
    },
    saveLiveJoinCode(code: string | null): void {
      try {
        if (code && isValidRoomCode(code)) storage.setItem(sessionKeys.liveJoinCode, code);
        else storage.removeItem(sessionKeys.liveJoinCode);
      } catch {
        // 무시
      }
    },
    loadLiveVoterId(): string | null {
      const id = storage.getItem(sessionKeys.liveVoterId);
      return typeof id === 'string' && /^[a-f0-9]{8,64}$/.test(id) ? id : null;
    },
    saveLiveVoterId(id: string): void {
      try {
        if (/^[a-f0-9]{8,64}$/.test(id)) storage.setItem(sessionKeys.liveVoterId, id);
      } catch {
        // 무시
      }
    },
    loadLiveSubmitted(): boolean {
      return storage.getItem(sessionKeys.liveSubmitted) === '1';
    },
    saveLiveSubmitted(submitted: boolean): void {
      try {
        if (submitted) storage.setItem(sessionKeys.liveSubmitted, '1');
        else storage.removeItem(sessionKeys.liveSubmitted);
      } catch {
        // 무시
      }
    },
    /** 다음 학생을 위해 익명 투표자 ID와 제출 표시를 새로 시작한다. */
    resetLiveVoter(): void {
      try {
        storage.removeItem(sessionKeys.liveVoterId);
        storage.removeItem(sessionKeys.liveSubmitted);
      } catch {
        // 무시
      }
    },

    clearAll(): void {
      for (const key of Object.values(sessionKeys)) {
        try {
          storage.removeItem(key);
        } catch {
          // 무시
        }
      }
    },
  };
}

export type LocalStore = ReturnType<typeof createLocalStore>;
export type SessionStore = ReturnType<typeof createSessionStore>;
