import {
  remainingCapacity,
  withClassDelta,
} from '../domain/distribution';
import { validateNickname } from '../domain/nickname';
import {
  DEFAULT_SETTINGS,
  type ClassCounts,
  type Settings,
  type TestResult,
} from '../domain/types';
import {
  createLocalStore,
  createSessionStore,
  getBrowserLocalStorage,
  getBrowserSessionStorage,
  type ActiveSession,
  type LocalStore,
  type SessionStore,
} from '../storage/local';

export interface AppData {
  settings: Settings;
  results: TestResult[];
  classCounts: ClassCounts;
  activeSession: ActiveSession | null;
}

type Listener = (data: AppData) => void;

export type AddToClassResult =
  | { ok: true; added: true; data: ClassCounts }
  | { ok: false; reason: 'no-active' | 'already-added' | 'full' };

export type RemoveFromClassResult =
  | { ok: true; added: false; data: ClassCounts }
  | { ok: false; reason: 'no-active' | 'not-added' };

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
    const data = withClassDelta(
      this.data.classCounts,
      active.result.typeCode,
      1,
      this.now(),
    );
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
    const data = withClassDelta(
      this.data.classCounts,
      active.result.typeCode,
      -1,
      this.now(),
    );
    const saved = this.local.saveClassCounts(data);
    const activeSession: ActiveSession = { ...active, added: false };
    this.session.save(activeSession);
    this.data = { ...this.data, classCounts: saved, activeSession };
    this.emit();
    return { ok: true, added: false, data: saved };
  }

  /** 설정의 '데이터 초기화': 지난 결과·학급 분포·설정·현재 세션을 모두 지운다. */
  clearAllData(): void {
    this.local.clearAllData();
    this.session.clear();
    this.data = {
      settings: { ...DEFAULT_SETTINGS },
      results: [],
      classCounts: this.local.loadClassCounts(this.now()),
      activeSession: null,
    };
    this.emit();
  }
}

export const localStore = createLocalStore(getBrowserLocalStorage());
export const sessionStore = createSessionStore(getBrowserSessionStorage());
export const store = new AppStore(localStore, sessionStore);
