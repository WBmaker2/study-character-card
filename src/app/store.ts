import { buildClassBackup, type ClassBackup, type ClassBackupInput } from '../domain/backup';
import {
  CLASS_EXPERIMENT_RESCHEDULE_DAYS,
  createClassExperiment,
  validateClassExperimentText,
} from '../domain/class-experiment';
import {
  type ApplyContentResult,
  applyContentPack,
  resetContentPack,
  validateContentPack,
} from '../domain/content';
import { remainingCapacity, totalParticipants, withClassDelta } from '../domain/distribution';
import {
  createExperimentEntry,
  DAY_MS,
  EXPERIMENT_RESCHEDULE_DAYS,
  validateReflection,
} from '../domain/experiments';
import { validateNickname } from '../domain/nickname';
import type { TestAnswers } from '../domain/scoring';
import { createClassSnapshot } from '../domain/snapshots';
import {
  type ClassCounts,
  type ClassExperiment,
  type ClassSnapshot,
  DEFAULT_SETTINGS,
  type ExperimentEntry,
  type Settings,
  type TestResult,
  type TypeCode,
} from '../domain/types';
import { getLocale, t } from '../i18n';
import { randomToken } from '../realtime/room';
import {
  type ActiveSession,
  createLocalStore,
  createSessionStore,
  getBrowserLocalStorage,
  getBrowserSessionStorage,
  type LiveRoomSession,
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
  classExperiment: ClassExperiment | null;
  snapshots: ClassSnapshot[];
  liveRoom: LiveRoomSession | null;
  liveJoinCode: string | null;
  liveSubmitted: boolean;
}

type Listener = (data: AppData) => void;

export type ExperimentMutationResult =
  { ok: true; entry: ExperimentEntry; entries: ExperimentEntry[] } | { ok: false; message: string };

export type AddToClassResult =
  | { ok: true; added: true; data: ClassCounts }
  | { ok: false; reason: 'no-active' | 'already-added' | 'full' };

export type RemoveFromClassResult =
  { ok: true; added: false; data: ClassCounts } | { ok: false; reason: 'no-active' | 'not-added' };

export type ClassExperimentResult =
  { ok: true; entry: ClassExperiment } | { ok: false; message: string };

export type ClassSnapshotResult =
  | { ok: true; snapshot: ClassSnapshot; snapshots: ClassSnapshot[] }
  | { ok: false; message: string };

interface ClassHistoryEntry {
  classCounts: ClassCounts;
  activeAdded: boolean;
}

const MAX_CLASS_HISTORY = 20;

function cloneCounts(data: ClassCounts): ClassCounts {
  return { counts: { ...data.counts }, total: data.total, updatedAt: data.updatedAt };
}

export class AppStore {
  private data: AppData;
  private listeners = new Set<Listener>();
  private classHistory: ClassHistoryEntry[] = [];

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
      classExperiment: this.local.loadClassExperiment(),
      snapshots: this.local.loadClassSnapshots(),
      liveRoom: this.session.loadLiveRoom(),
      liveJoinCode: this.session.loadLiveJoinCode(),
      liveSubmitted: this.session.loadLiveSubmitted(),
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
    if (!entry)
      return { ok: false, message: t('실험을 찾을 수 없어요.', 'Could not find the experiment.') };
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
    if (!entry)
      return { ok: false, message: t('실험을 찾을 수 없어요.', 'Could not find the experiment.') };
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

  // --- 테스트 진행 초안 (탭 세션 동안만, 새로고침 대비) ---
  loadTestProgress() {
    return this.session.loadTestProgress();
  }

  saveTestProgress(answers: TestAnswers, index: number): void {
    this.session.saveTestProgress(answers, index, this.now());
  }

  clearTestProgress(): void {
    this.session.clearTestProgress();
  }

  // --- 학급 분포 실행 취소 ---
  private pushClassHistory(): void {
    this.classHistory.push({
      classCounts: cloneCounts(this.data.classCounts),
      activeAdded: this.data.activeSession?.added === true,
    });
    if (this.classHistory.length > MAX_CLASS_HISTORY) this.classHistory.shift();
  }

  canUndoClassChange(): boolean {
    return this.classHistory.length > 0;
  }

  classUndoCount(): number {
    return this.classHistory.length;
  }

  /** 직전 학급 분포 변경(집계·인원 수정·초기화·스냅샷 불러오기·백업 복원)을 되돌린다. */
  undoClassChange(): boolean {
    const previous = this.classHistory.pop();
    if (!previous) return false;
    const restored = this.local.saveClassCounts(previous.classCounts);
    let activeSession = this.data.activeSession;
    if (activeSession && activeSession.added !== previous.activeAdded) {
      activeSession = { ...activeSession, added: previous.activeAdded };
      this.session.save(activeSession);
    }
    this.data = { ...this.data, classCounts: restored, activeSession };
    this.emit();
    return true;
  }

  saveClassCounts(data: ClassCounts): ClassCounts {
    this.pushClassHistory();
    const saved = this.local.saveClassCounts(data);
    this.data = { ...this.data, classCounts: saved };
    this.emit();
    return saved;
  }

  /** 실시간 방 집계를 로컬 분포에 반영한다. (실행 취소 기록에는 쌓지 않는다) */
  applyLiveCounts(counts: ClassCounts['counts']): void {
    const current = this.data.classCounts;
    const data: ClassCounts = {
      counts: { ...counts },
      total: current.total,
      updatedAt: this.now(),
    };
    const saved = this.local.saveClassCounts(data);
    this.data = { ...this.data, classCounts: saved };
    this.emit();
  }

  resetClassCounts(): ClassCounts {
    this.pushClassHistory();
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
    this.pushClassHistory();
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
    this.pushClassHistory();
    const data = withClassDelta(this.data.classCounts, active.result.typeCode, -1, this.now());
    const saved = this.local.saveClassCounts(data);
    const activeSession: ActiveSession = { ...active, added: false };
    this.session.save(activeSession);
    this.data = { ...this.data, classCounts: saved, activeSession };
    this.emit();
    return { ok: true, added: false, data: saved };
  }

  // --- 학급 스냅샷 보관함 ---
  saveClassSnapshot(
    label: string,
  ):
    | { ok: true; snapshot: ClassSnapshot; snapshots: ClassSnapshot[] }
    | { ok: false; message: string } {
    const data = this.data.classCounts;
    if (totalParticipants(data.counts) === 0) {
      return {
        ok: false,
        message: t(
          '먼저 분포를 모아 주세요. 참여 인원이 0명이면 저장할 수 없어요.',
          'Collect the distribution first. You cannot save when there are 0 participants.',
        ),
      };
    }
    const now = this.now();
    let id = `snap-${now}`;
    let suffix = 1;
    while (this.data.snapshots.some((snapshot) => snapshot.id === id)) {
      suffix += 1;
      id = `snap-${now}-${suffix}`;
    }
    const snapshot = createClassSnapshot({
      label,
      counts: data.counts,
      total: data.total,
      now,
      id,
    });
    if (!snapshot)
      return {
        ok: false,
        message: t('스냅샷을 만들지 못했어요.', 'Could not create the snapshot.'),
      };
    const snapshots = this.local.saveClassSnapshots([snapshot, ...this.data.snapshots]);
    this.data = { ...this.data, snapshots };
    this.emit();
    return { ok: true, snapshot, snapshots };
  }

  removeClassSnapshot(id: string): ClassSnapshot[] {
    const snapshots = this.local.saveClassSnapshots(
      this.data.snapshots.filter((snapshot) => snapshot.id !== id),
    );
    this.data = { ...this.data, snapshots };
    this.emit();
    return snapshots;
  }

  loadClassSnapshot(id: string): { ok: true; data: ClassCounts } | { ok: false } {
    const snapshot = this.data.snapshots.find((item) => item.id === id);
    if (!snapshot) return { ok: false };
    this.pushClassHistory();
    const counted = totalParticipants(snapshot.counts);
    const total = snapshot.total > 0 ? Math.max(snapshot.total, counted) : 0;
    const saved = this.local.saveClassCounts({
      counts: { ...snapshot.counts },
      total,
      updatedAt: this.now(),
    });
    this.data = { ...this.data, classCounts: saved };
    this.emit();
    return { ok: true, data: saved };
  }

  // --- 이번 주 우리 반 환경 실험 ---
  setClassExperiment(
    text: string,
  ): { ok: true; entry: ClassExperiment; created: boolean } | { ok: false; message: string } {
    const checked = validateClassExperimentText(text);
    if (!checked.ok) return { ok: false, message: checked.message };
    const existing = this.data.classExperiment;
    if (existing && existing.status === 'active' && existing.text === checked.value) {
      return { ok: true, entry: existing, created: false };
    }
    const entry = createClassExperiment(checked.value, this.now());
    if (!entry)
      return {
        ok: false,
        message: t('환경 실험을 저장하지 못했어요.', 'Could not save the class experiment.'),
      };
    const saved = this.local.saveClassExperiment(entry);
    if (!saved)
      return {
        ok: false,
        message: t('환경 실험을 저장하지 못했어요.', 'Could not save the class experiment.'),
      };
    this.data = { ...this.data, classExperiment: saved };
    this.emit();
    return { ok: true, entry: saved, created: true };
  }

  completeClassExperiment(rawReflection: string): ClassExperimentResult {
    const checked = validateReflection(rawReflection);
    if (!checked.ok) return { ok: false, message: checked.message };
    const entry = this.data.classExperiment;
    if (!entry)
      return {
        ok: false,
        message: t(
          '먼저 이번 주 환경 실험을 정해 주세요.',
          "Please set this week's class experiment first.",
        ),
      };
    if (entry.status === 'done') {
      return {
        ok: false,
        message: t(
          '이미 해낸 실험으로 기록되어 있어요.',
          'This experiment is already recorded as done.',
        ),
      };
    }
    const updated: ClassExperiment = {
      ...entry,
      status: 'done',
      reflection: checked.value,
      completedAt: this.now(),
    };
    const saved = this.local.saveClassExperiment(updated);
    if (!saved)
      return {
        ok: false,
        message: t('환경 실험을 저장하지 못했어요.', 'Could not save the class experiment.'),
      };
    this.data = { ...this.data, classExperiment: saved };
    this.emit();
    return { ok: true, entry: saved };
  }

  rescheduleClassExperiment(rawReflection: string): ClassExperimentResult {
    const checked = validateReflection(rawReflection);
    if (!checked.ok) return { ok: false, message: checked.message };
    const entry = this.data.classExperiment;
    if (!entry)
      return {
        ok: false,
        message: t(
          '먼저 이번 주 환경 실험을 정해 주세요.',
          "Please set this week's class experiment first.",
        ),
      };
    if (entry.status === 'done') {
      return {
        ok: false,
        message: t(
          '이미 해낸 실험은 다시 예약할 수 없어요.',
          'An experiment already done cannot be rescheduled.',
        ),
      };
    }
    const updated: ClassExperiment = {
      ...entry,
      reviewAt: this.now() + CLASS_EXPERIMENT_RESCHEDULE_DAYS * DAY_MS,
      reflection: checked.value,
    };
    const saved = this.local.saveClassExperiment(updated);
    if (!saved)
      return {
        ok: false,
        message: t('환경 실험을 저장하지 못했어요.', 'Could not save the class experiment.'),
      };
    this.data = { ...this.data, classExperiment: saved };
    this.emit();
    return { ok: true, entry: saved };
  }

  clearClassExperiment(): void {
    this.local.saveClassExperiment(null);
    this.data = { ...this.data, classExperiment: null };
    this.emit();
  }

  // --- 분포 백업/복원 ---
  classBackupInput(): ClassBackupInput {
    return {
      classCounts: this.data.classCounts,
      classExperiment: this.data.classExperiment,
      snapshots: this.data.snapshots,
    };
  }

  exportClassBackup(): ClassBackup {
    return buildClassBackup(this.classBackupInput(), this.now());
  }

  restoreClassBackup(backup: ClassBackup): void {
    this.pushClassHistory();
    const classCounts = this.local.saveClassCounts(backup.classCounts);
    const classExperiment = this.local.saveClassExperiment(backup.classExperiment);
    const snapshots = this.local.saveClassSnapshots(backup.snapshots);
    this.data = { ...this.data, classCounts, classExperiment, snapshots };
    this.emit();
  }

  // --- 학급 맞춤 콘텐츠(로컬) ---
  /** 앱 시작 시 저장된 학급 맞춤 콘텐츠를 검증해 적용한다. 실패하면 그 기록을 지운다. */
  restoreCustomContent(): boolean {
    const raw = this.local.loadCustomContent();
    if (raw === null || raw === undefined) {
      // 내용이 깨져 JSON으로 읽히지 않는 기록도 남기지 않는다.
      if (this.local.hasCustomContent()) this.local.removeCustomContent();
      resetContentPack();
      return false;
    }
    const locale = getLocale();
    const outcome = applyContentPack(raw, locale);
    if (outcome.ok) return true;
    // 다른 언어 기준으로 유효한 맞춤 콘텐츠면 지우지 않고 보관한다. (그 언어로 돌아오면 다시 적용)
    const other = locale === 'ko' ? 'en' : 'ko';
    if (validateContentPack(raw, other).length === 0) {
      resetContentPack();
      return false;
    }
    this.local.removeCustomContent();
    resetContentPack();
    return false;
  }

  applyCustomContent(pack: unknown): ApplyContentResult {
    const outcome = applyContentPack(pack, getLocale());
    if (!outcome.ok) return outcome;
    this.local.saveCustomContent(pack);
    this.emit();
    return { ok: true };
  }

  clearCustomContent(): void {
    this.local.removeCustomContent();
    resetContentPack();
    this.emit();
  }

  // --- 실시간 방(설정 빌드에서만) ---
  saveLiveRoom(room: LiveRoomSession | null): void {
    this.session.saveLiveRoom(room);
    this.data = { ...this.data, liveRoom: room };
    this.emit();
  }

  saveLiveJoinCode(code: string | null): void {
    this.session.saveLiveJoinCode(code);
    this.data = { ...this.data, liveJoinCode: this.session.loadLiveJoinCode() };
    this.emit();
  }

  getOrCreateLiveVoterId(): string {
    const existing = this.session.loadLiveVoterId();
    if (existing) return existing;
    const id = randomToken();
    this.session.saveLiveVoterId(id);
    return id;
  }

  markLiveSubmitted(submitted: boolean): void {
    this.session.saveLiveSubmitted(submitted);
    this.data = { ...this.data, liveSubmitted: submitted };
    this.emit();
  }

  resetLiveVoter(): void {
    this.session.resetLiveVoter();
    this.data = { ...this.data, liveSubmitted: false };
    this.emit();
  }

  /** 설정의 '데이터 초기화': 지난 결과·학급 분포·실험·설정·현재 세션·잠금·맞춤 콘텐츠를 모두 지운다. */
  clearAllData(): void {
    this.local.clearAllData();
    this.session.clearAll();
    this.classHistory = [];
    resetContentPack();
    this.data = {
      settings: { ...DEFAULT_SETTINGS },
      results: [],
      classCounts: this.local.loadClassCounts(this.now()),
      activeSession: null,
      experiments: [],
      classLocked: false,
      classExperiment: null,
      snapshots: [],
      liveRoom: null,
      liveJoinCode: null,
      liveSubmitted: false,
    };
    this.emit();
  }
}

export const localStore = createLocalStore(getBrowserLocalStorage());
export const sessionStore = createSessionStore(getBrowserSessionStorage());
export const store = new AppStore(localStore, sessionStore);
