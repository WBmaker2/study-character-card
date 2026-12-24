import { remainingCapacity, withClassDelta } from '../domain/distribution';
import {
  createExperimentEntry,
  DAY_MS,
  EXPERIMENT_RESCHEDULE_DAYS,
  validateReflection,
} from '../domain/experiments';
import { validateNickname } from '../domain/nickname';
import {
  type ClassCounts,
  DEFAULT_SETTINGS,
  type ExperimentEntry,
  type Settings,
  type TestResult,
  type TypeCode,
} from '../domain/types';
import {
  type ActiveSession,
  createLocalStore,
  createSessionStore,
  getBrowserLocalStorage,
  getBrowserSessionStorage,
  type LocalStore,
  type SessionStore,
} from '../storage/local';

export interface AppData {
  settings: Settings;
  results: TestResult[];
  classCounts: ClassCounts;
  activeSession: ActiveSession | null;
  experiments: ExperimentEntry[];
  classLocked: boolean;
}

type Listener = (data: AppData) => void;

export type ExperimentMutationResult =
  { ok: true; entry: ExperimentEntry; entries: ExperimentEntry[] } | { ok: false; message: string };

export type AddToClassResult =
  | { ok: true; added: true; data: ClassCounts }
  | { ok: false; reason: 'no-active' | 'already-added' | 'full' };

export type RemoveFromClassResult =
  { ok: true; added: false; data: ClassCounts } | { ok: false; reason: 'no-active' | 'not-added' };

export class AppStore {
  private data: AppData;
  private listeners = new Set<Listener>();

  constructor(
    private readonly local: LocalStore,
    private readonly session: SessionStore,
    private readonly now: () => number = () => Date.now(),
  ) {
    this.data = {
      settings: this.local.loadSettings(),
      results: this.local.loadResults(),
      classCounts: this.local.loadClassCounts(this.now()),
      activeSession: this.session.load(),
      experiments: this.local.loadExperiments(),
      classLocked: this.session.loadClassLocked(),
    };
  }

  get(): AppData {
    return this.data;
  }

  subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private emit(): void {
    for (const listener of this.listeners) listener(this.data);
  }

  updateSettings(patch: Partial<Settings>): Settings {
    const candidate: Settings = { ...this.data.settings, ...patch };
    // 별명은 여기서도 한 번 더 검사한다. 잘못된 값이면 이전 값을 유지한다.
    const checked = validateNickname(candidate.nickname);
    if (!checked.ok) throw new Error(checked.message);
    candidate.nickname = checked.value;
    const saved = this.local.saveSettings(candidate);
    this.data = { ...this.data, settings: saved };
    this.emit();
    return saved;
  }

  addResult(result: TestResult): TestResult[] {
    const results = this.local.addResult(result);
    this.data = { ...this.data, results };
    this.emit();
    return results;
  }

  /** 지난 결과 하나를 삭제한다. (현재 결과 세션이 있어도 지난 결과 목록에서만 지운다) */
  removeResult(answeredAt: number): TestResult[] {
    const results = this.local.removeResult(answeredAt);
    this.data = { ...this.data, results };
    this.emit();
    return results;
  }

  /** 카드의 실험을 실험 노트에 저장한다. 같은 결과 카드에서는 한 번만 저장된다. */
  addExperiment(input: { typeCode: TypeCode; sourceAnsweredAt: number; experiment: string }): {
    created: boolean;
    entry: ExperimentEntry;
    entries: ExperimentEntry[];
  } {
    const existing = this.data.experiments.find(
      (entry) => entry.sourceAnsweredAt === input.sourceAnsweredAt,
    );
    if (existing) return { created: false, entry: existing, entries: this.data.experiments };
    const entry = createExperimentEntry({ ...input, now: this.now() });
    const entries = this.local.saveExperiment(entry);
    this.data = { ...this.data, experiments: entries };
    this.emit();
    return { created: true, entry, entries };
  }

  /** 한 줄 돌아보기를 저장하고 실험을 완료로 표시한다. */
  completeExperiment(id: string, rawReflection: string): ExperimentMutationResult {
    const checked = validateReflection(rawReflection);
    if (!checked.ok) return { ok: false, message: checked.message };
    const entry = this.data.experiments.find((item) => item.id === id);
    if (!entry) return { ok: false, message: '실험을 찾을 수 없어요.' };
    const updated: ExperimentEntry = {
      ...entry,
      status: 'done',
      reflection: checked.value,
      completedAt: this.now(),
    };
    const entries = this.local.saveExperiment(updated);
    this.data = { ...this.data, experiments: entries };
    this.emit();
    return { ok: true, entry: updated, entries };
  }

  /** 실험을 조금 더 이어서 해 볼 수 있게 돌아보는 날을 미룬다. (2일 뒤) */
  rescheduleExperiment(id: string, rawReflection: string): ExperimentMutationResult {
    const checked = validateReflection(rawReflection);
    if (!checked.ok) return { ok: false, message: checked.message };
    const entry = this.data.experiments.find((item) => item.id === id);
    if (!entry) return { ok: false, message: '실험을 찾을 수 없어요.' };
    const now = this.now();
    const updated: ExperimentEntry = {
      ...entry,
      dueAt: now + EXPERIMENT_RESCHEDULE_DAYS * DAY_MS,
      reflection: checked.value,
    };
    const entries = this.local.saveExperiment(updated);
    this.data = { ...this.data, experiments: entries };
    this.emit();
    return { ok: true, entry: updated, entries };
  }

  removeExperiment(id: string): ExperimentEntry[] {
    const entries = this.local.deleteExperiment(id);
    this.data = { ...this.data, experiments: entries };
    this.emit();
    return entries;
  }

  /** 학급 분포 편집 잠금 (실수 방지용, 탭 세션 동안 유지) */
  setClassLocked(locked: boolean): void {
    this.session.saveClassLocked(locked);
    this.data = { ...this.data, classLocked: locked };
    this.emit();
  }

  setActiveResult(result: TestResult, added = false): void {
    const activeSession: ActiveSession = { result, added };
    this.session.save(activeSession);
    this.data = { ...this.data, activeSession };
    this.emit();
  }

  setActiveAdded(added: boolean): void {
    if (!this.data.activeSession) return;
    const activeSession: ActiveSession = { ...this.data.activeSession, added };
    this.session.save(activeSession);
    this.data = { ...this.data, activeSession };
    this.emit();
  }

  clearActiveSession(): void {
    this.session.clear();
    this.data = { ...this.data, activeSession: null };
    this.emit();
  }

  saveClassCounts(data: ClassCounts): ClassCounts {
    const saved = this.local.saveClassCounts(data);
    this.data = { ...this.data, classCounts: saved };
    this.emit();
    return saved;
  }

  resetClassCounts(): ClassCounts {
    const reset = this.local.resetClassCounts(this.now());
    // 분포를 초기화하면 현재 결과의 '추가됨' 상태도 함께 푼다. (집계 0명인데 추가됨으로 보이지 않도록)
    let activeSession = this.data.activeSession;
    if (activeSession?.added) {
      activeSession = { ...activeSession, added: false };
      this.session.save(activeSession);
    }
    this.data = { ...this.data, classCounts: reset, activeSession };
    this.emit();
    return reset;
  }

  /** 현재 결과를 학급 분포에 익명으로 1명 추가한다. 같은 결과는 한 번만 추가할 수 있다. */
  addActiveResultToClass(): AddToClassResult {
    const active = this.data.activeSession;
    if (!active) return { ok: false, reason: 'no-active' };
    if (active.added) return { ok: false, reason: 'already-added' };
    if (remainingCapacity(this.data.classCounts) === 0) return { ok: false, reason: 'full' };
    const data = withClassDelta(this.data.classCounts, active.result.typeCode, 1, this.now());
    const saved = this.local.saveClassCounts(data);
    const activeSession: ActiveSession = { ...active, added: true };
    this.session.save(activeSession);
    this.data = { ...this.data, classCounts: saved, activeSession };
    this.emit();
    return { ok: true, added: true, data: saved };
  }

  /** 이 결과로 추가했던 1명을 취소한다. */
  removeActiveResultFromClass(): RemoveFromClassResult {
    const active = this.data.activeSession;
    if (!active) return { ok: false, reason: 'no-active' };
    if (!active.added) return { ok: false, reason: 'not-added' };
    const data = withClassDelta(this.data.classCounts, active.result.typeCode, -1, this.now());
    const saved = this.local.saveClassCounts(data);
    const activeSession: ActiveSession = { ...active, added: false };
    this.session.save(activeSession);
    this.data = { ...this.data, classCounts: saved, activeSession };
    this.emit();
    return { ok: true, added: false, data: saved };
  }

  /** 설정의 '데이터 초기화': 지난 결과·학급 분포·실험·설정·현재 세션·잠금을 모두 지운다. */
  clearAllData(): void {
    this.local.clearAllData();
    this.session.clearAll();
    this.data = {
      settings: { ...DEFAULT_SETTINGS },
      results: [],
      classCounts: this.local.loadClassCounts(this.now()),
      activeSession: null,
      experiments: [],
      classLocked: false,
    };
    this.emit();
  }
}

export const localStore = createLocalStore(getBrowserLocalStorage());
export const sessionStore = createSessionStore(getBrowserSessionStorage());
export const store = new AppStore(localStore, sessionStore);
