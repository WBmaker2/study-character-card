import { afterEach, describe, expect, it } from 'vitest';
import { AppStore } from '../../src/app/store';
import {
  contentPack,
  defaultContentPack,
  isUsingCustomContent,
  resetContentPack,
} from '../../src/domain/content';
import { emptyTypeCounts } from '../../src/domain/distribution';
import {
  MAX_NICKNAME_LENGTH,
  readStoredNickname,
  validateNickname,
} from '../../src/domain/nickname';
import {
  type ClassCounts,
  DEFAULT_SETTINGS,
  type Settings,
  type TestResult,
} from '../../src/domain/types';
import {
  createLocalStore,
  createSessionStore,
  MAX_STORED_RESULTS,
  MemoryStorage,
  normalizeResult,
  sessionKeys,
  storageKeys,
} from '../../src/storage/local';

function makeResult(overrides: Partial<TestResult> = {}): TestResult {
  return {
    typeCode: 'MIT',
    scores: { morning: 6, planner: 3, together: 6 },
    answeredAt: 1_766_000_000_000,
    contentVersion: 1,
    ...overrides,
  };
}

describe('지난 결과 저장', () => {
  it('최근 5개까지만 남기고 최신순으로 정렬한다', () => {
    const store = createLocalStore(new MemoryStorage());
    for (let index = 1; index <= 7; index += 1) {
      store.addResult(
        makeResult({ answeredAt: 1000 + index, typeCode: index % 2 ? 'MPS' : 'EIT' }),
      );
    }
    const results = store.loadResults();
    expect(results).toHaveLength(MAX_STORED_RESULTS);
    expect(results).toHaveLength(5);
    expect(results.map((result) => result.answeredAt)).toEqual([1007, 1006, 1005, 1004, 1003]);
    expect(results[0].typeCode).toBe('MPS');
  });

  it('답변 원문이나 별명은 저장하지 않고 유형 코드·축 점수·날짜만 남긴다', () => {
    const storage = new MemoryStorage();
    const store = createLocalStore(storage);
    const withExtras = {
      ...makeResult(),
      answers: { q1: 3, q2: 2, q3: 2, q4: 1, q5: 2, q6: 3, q7: 2, q8: 1, q9: 2 },
      nickname: '민지',
      rawAnswers: [3, 2, 2],
    } as unknown as TestResult;
    store.addResult(withExtras);

    const raw = storage.getItem(storageKeys.results) ?? '';
    expect(raw).not.toContain('answers');
    expect(raw).not.toContain('nickname');
    expect(raw).not.toContain('민지');
    const parsed = JSON.parse(raw) as Record<string, unknown>[];
    expect(parsed).toHaveLength(1);
    expect(Object.keys(parsed[0]).sort()).toEqual([
      'answeredAt',
      'contentVersion',
      'scores',
      'typeCode',
    ]);
    expect(parsed[0].scores).toEqual({ morning: 6, planner: 3, together: 6 });
  });

  it('같은 answeredAt의 결과는 중복 저장하지 않는다', () => {
    const store = createLocalStore(new MemoryStorage());
    store.addResult(makeResult({ typeCode: 'MIT' }));
    store.addResult(makeResult({ typeCode: 'MPS' }));
    expect(store.loadResults()).toHaveLength(1);
    expect(store.loadResults()[0].typeCode).toBe('MPS');
  });

  it('손상된 저장값과 잘못된 결과는 무시한다', () => {
    const storage = new MemoryStorage();
    storage.setItem(storageKeys.results, '{not json');
    const store = createLocalStore(storage);
    expect(store.loadResults()).toEqual([]);

    expect(normalizeResult(null)).toBeNull();
    expect(normalizeResult({ ...makeResult(), typeCode: 'nope' })).toBeNull();
    expect(
      normalizeResult({ ...makeResult(), scores: { morning: 10, planner: 0, together: 0 } }),
    ).toBeNull();
    // 이전/다른 버전 콘텐츠로 만든 결과도 보존한다. (화면에서 "이전 버전" 안내를 보여 주기 위해)
    expect(normalizeResult({ ...makeResult(), contentVersion: 2 })).toMatchObject({
      contentVersion: 2,
    });
    expect(normalizeResult({ ...makeResult(), contentVersion: 0 })).toBeNull();
    expect(normalizeResult({ ...makeResult(), contentVersion: 1.5 })).toBeNull();
    expect(normalizeResult({ ...makeResult(), contentVersion: '1' })).toBeNull();
    expect(normalizeResult({ ...makeResult(), answeredAt: 0 })).toBeNull();
  });
});

describe('학급 분포 저장', () => {
  it('초기값은 모두 0이고 학급 인원 미설정(0)이다', () => {
    const store = createLocalStore(new MemoryStorage());
    const data = store.loadClassCounts(12345);
    expect(data.counts).toEqual(emptyTypeCounts());
    expect(data.total).toBe(0);
    expect(data.updatedAt).toBe(12345);
  });

  it('유형 카운트와 학급 인원을 저장하고 불러온다', () => {
    const store = createLocalStore(new MemoryStorage());
    const data: ClassCounts = {
      counts: { ...emptyTypeCounts(), MPS: 3, MIT: 2, EIS: 1 },
      total: 20,
      updatedAt: 555,
    };
    store.saveClassCounts(data);
    expect(store.loadClassCounts()).toEqual(data);
  });

  it('분포 초기화는 유형 카운트와 학급 인원을 모두 0으로 되돌린다', () => {
    const store = createLocalStore(new MemoryStorage());
    store.saveClassCounts({
      counts: { ...emptyTypeCounts(), MPS: 4, EIT: 2 },
      total: 24,
      updatedAt: 777,
    });
    const reset = store.resetClassCounts(999);
    expect(reset.counts).toEqual(emptyTypeCounts());
    expect(reset.total).toBe(0);
    expect(reset.updatedAt).toBe(999);
    expect(store.loadClassCounts()).toEqual(reset);
  });

  it('저장된 카운트의 음수·소수·누락을 안전하게 정리한다', () => {
    const storage = new MemoryStorage();
    storage.setItem(
      storageKeys.classCounts,
      JSON.stringify({ counts: { MPS: -2, MIT: 2.8, EIT: 'x' }, total: -5, updatedAt: 0 }),
    );
    const store = createLocalStore(storage);
    const data = store.loadClassCounts(42);
    expect(data.counts.MPS).toBe(0);
    expect(data.counts.MIT).toBe(2);
    expect(data.counts.EIT).toBe(0);
    expect(data.total).toBe(0);
    expect(data.updatedAt).toBe(42);
  });
});

describe('설정과 별명', () => {
  it('설정이 없으면 기본값을 돌려준다', () => {
    const store = createLocalStore(new MemoryStorage());
    expect(store.loadSettings()).toEqual(DEFAULT_SETTINGS);
    expect(store.loadSettings()).toEqual({
      theme: 'basic',
      fontSize: 'md',
      reducedMotion: false,
      nickname: '',
      tone: 'basic',
      easyRead: false,
      locale: 'ko',
      autoRead: true,
    });
  });

  it('설정의 언어(locale)와 자동 읽어주기(autoRead)를 저장하고 잘못된 값은 기본값으로 되돌린다', () => {
    const storage = new MemoryStorage();
    const store = createLocalStore(storage);
    expect(store.loadSettings().locale).toBe('ko');
    expect(store.loadSettings().autoRead).toBe(true);

    const saved = store.saveSettings({ ...store.loadSettings(), locale: 'en', autoRead: false });
    expect(saved.locale).toBe('en');
    expect(saved.autoRead).toBe(false);
    expect(store.loadSettings().locale).toBe('en');
    expect(store.loadSettings().autoRead).toBe(false);

    storage.setItem(storageKeys.settings, JSON.stringify({ locale: 'jp', autoRead: 'yes' }));
    const fallback = store.loadSettings();
    expect(fallback.locale).toBe('ko');
    expect(fallback.autoRead).toBe(true);
  });

  it('설정을 저장하면 별명이 :lastNickname에도 함께 저장되고 말투·쉬운 말 문항도 보존된다', () => {
    const storage = new MemoryStorage();
    const store = createLocalStore(storage);
    store.saveSettings({
      theme: 'sunset',
      fontSize: 'lg',
      reducedMotion: true,
      nickname: '민지',
      tone: 'senior',
      easyRead: true,
      locale: 'ko',
      autoRead: true,
    });
    expect(store.loadSettings()).toEqual({
      theme: 'sunset',
      fontSize: 'lg',
      reducedMotion: true,
      nickname: '민지',
      tone: 'senior',
      easyRead: true,
      locale: 'ko',
      autoRead: true,
    });
    expect(JSON.parse(storage.getItem(storageKeys.lastNickname) ?? 'null')).toBe('민지');

    // 별명을 지우면 :lastNickname도 지워진다.
    store.saveSettings({ ...store.loadSettings(), nickname: '' });
    expect(storage.getItem(storageKeys.lastNickname)).toBeNull();
    expect(store.loadSettings().nickname).toBe('');
  });

  it(':settings가 없고 :lastNickname만 있으면 별명을 복구한다', () => {
    const storage = new MemoryStorage();
    storage.setItem(storageKeys.lastNickname, JSON.stringify('하늘'));
    const store = createLocalStore(storage);
    expect(store.loadSettings().nickname).toBe('하늘');
  });

  it('저장된 설정의 잘못된 값은 기본값으로 되돌린다', () => {
    const storage = new MemoryStorage();
    storage.setItem(
      storageKeys.settings,
      JSON.stringify({
        theme: 'neon',
        fontSize: 'xl',
        reducedMotion: 'yes',
        nickname: '😀',
        tone: 'weird',
      }),
    );
    const settings = createLocalStore(storage).loadSettings();
    expect(settings).toEqual({ ...DEFAULT_SETTINGS, nickname: '' });
  });

  it('clearAllData는 지난 결과·학급 분포·설정·별명을 모두 지운다', () => {
    const storage = new MemoryStorage();
    const store = createLocalStore(storage);
    store.addResult(makeResult());
    store.saveClassCounts({ counts: { ...emptyTypeCounts(), MPS: 1 }, total: 10, updatedAt: 1 });
    store.saveSettings({
      theme: 'forest',
      fontSize: 'lg',
      reducedMotion: true,
      nickname: '별',
      tone: 'senior',
      easyRead: true,
      locale: 'en',
      autoRead: false,
    });

    store.clearAllData();
    expect(store.loadResults()).toEqual([]);
    expect(store.loadClassCounts().total).toBe(0);
    expect(store.loadSettings()).toEqual(DEFAULT_SETTINGS);
    for (const key of Object.values(storageKeys)) expect(storage.getItem(key)).toBeNull();
  });

  it('별명 검증: 최대 8자, 이모지·줄바꿈 불가, 앞뒤 공백 정리', () => {
    expect(MAX_NICKNAME_LENGTH).toBe(8);
    expect(validateNickname('')).toEqual({ ok: true, value: '' });
    expect(validateNickname('  민지  ')).toEqual({ ok: true, value: '민지' });
    expect(validateNickname('공부왕')).toEqual({ ok: true, value: '공부왕' });
    expect(validateNickname('가나다라마바사아')).toEqual({ ok: true, value: '가나다라마바사아' });
    expect(validateNickname('가나다라마바사아자').ok).toBe(false);
    expect(validateNickname('민지😀').ok).toBe(false);
    expect(validateNickname('민지\n하늘').ok).toBe(false);
    expect(validateNickname('민지\r하늘').ok).toBe(false);
    expect(validateNickname('<b>민지</b>').ok).toBe(false);
    expect(readStoredNickname(123)).toBe('');
    expect(readStoredNickname('하늘')).toBe('하늘');
  });
});

describe('현재 결과 세션 저장', () => {
  it('현재 결과와 학급 추가 여부를 저장하고 지운다', () => {
    const storage = new MemoryStorage();
    const session = createSessionStore(storage);
    expect(session.load()).toBeNull();
    const result = makeResult();
    session.save({ result, added: false });
    expect(session.load()).toEqual({ result, added: false });
    session.save({ result, added: true });
    expect(session.load()?.added).toBe(true);
    session.clear();
    expect(session.load()).toBeNull();
  });
});

describe('AppStore: 학급 분포 익명 추가와 취소', () => {
  function makeStore(now = () => 5000) {
    const local = createLocalStore(new MemoryStorage());
    const session = createSessionStore(new MemoryStorage());
    return new AppStore(local, session, now);
  }

  it('현재 결과를 한 번만 추가할 수 있고, 다시 누르면 취소된다', () => {
    const store = makeStore();
    const result = store.addResult(makeResult())[0];
    store.setActiveResult(result, false);

    const first = store.addActiveResultToClass();
    expect(first.ok).toBe(true);
    expect(store.get().classCounts.counts.MIT).toBe(1);
    expect(store.get().activeSession?.added).toBe(true);

    const again = store.addActiveResultToClass();
    expect(again).toEqual({ ok: false, reason: 'already-added' });
    expect(store.get().classCounts.counts.MIT).toBe(1);

    const removed = store.removeActiveResultFromClass();
    expect(removed.ok).toBe(true);
    expect(store.get().classCounts.counts.MIT).toBe(0);
    expect(store.get().activeSession?.added).toBe(false);
  });

  it('학급 인원이 가득 차면 추가하지 않고 full을 돌려준다', () => {
    const store = makeStore();
    store.saveClassCounts({
      counts: { ...emptyTypeCounts(), MPS: 2 },
      total: 2,
      updatedAt: 1,
    });
    store.setActiveResult(makeResult({ typeCode: 'MIT' }), false);
    const outcome = store.addActiveResultToClass();
    expect(outcome).toEqual({ ok: false, reason: 'full' });
    expect(store.get().classCounts.counts.MIT).toBe(0);
    expect(store.get().activeSession?.added).toBe(false);
  });

  it('현재 결과 세션이 없으면 추가할 수 없다', () => {
    const store = makeStore();
    expect(store.addActiveResultToClass()).toEqual({ ok: false, reason: 'no-active' });
    expect(store.removeActiveResultFromClass()).toEqual({ ok: false, reason: 'no-active' });
  });

  it('updateSettings는 잘못된 별명을 거부하고 저장소를 바꾸지 않는다', () => {
    const store = makeStore();
    expect(() => store.updateSettings({ nickname: '민지😀' })).toThrow();
    expect(store.get().settings.nickname).toBe('');
    expect(store.updateSettings({ nickname: '민지', theme: 'forest' }).nickname).toBe('민지');
    expect(store.get().settings.theme).toBe('forest');
  });

  it('분포를 초기화하면 현재 결과의 추가됨 상태도 함께 풀린다', () => {
    const store = makeStore();
    const result = store.addResult(makeResult())[0];
    store.setActiveResult(result, false);
    expect(store.addActiveResultToClass().ok).toBe(true);
    expect(store.get().activeSession?.added).toBe(true);

    const reset = store.resetClassCounts();
    expect(reset.counts).toEqual(emptyTypeCounts());
    expect(reset.total).toBe(0);
    expect(store.get().activeSession?.added).toBe(false);
    // 초기화 뒤에는 같은 카드를 다시 한 번 추가할 수 있다.
    expect(store.addActiveResultToClass().ok).toBe(true);
    expect(store.get().classCounts.counts.MIT).toBe(1);
  });

  it('clearAllData는 세션과 저장 데이터를 모두 비운다', () => {
    const store = makeStore();
    const result = store.addResult(makeResult())[0];
    store.setActiveResult(result, true);
    store.addActiveResultToClass();
    store.updateSettings({
      nickname: '민지',
      fontSize: 'lg',
      theme: 'sunset',
      reducedMotion: true,
    });

    store.clearAllData();
    expect(store.get().results).toEqual([]);
    expect(store.get().activeSession).toBeNull();
    expect(store.get().classCounts).toEqual({
      counts: emptyTypeCounts(),
      total: 0,
      updatedAt: 5000,
    });
    expect(store.get().settings).toEqual(DEFAULT_SETTINGS);
  });
});

describe('v1.1.0 저장소: 결과 삭제·실험 노트·잠금·지속 저장', () => {
  function makeFullStore() {
    const local = createLocalStore(new MemoryStorage(), { persistent: true });
    const session = createSessionStore(new MemoryStorage());
    return { local, session, store: new AppStore(local, session, () => 10_000) };
  }

  it('removeResult는 해당 결과만 지우고 최신순을 유지한다', () => {
    const { store } = makeFullStore();
    store.addResult(makeResult({ answeredAt: 100 }));
    store.addResult(makeResult({ answeredAt: 300 }));
    store.addResult(makeResult({ answeredAt: 200 }));
    const next = store.removeResult(300);
    expect(next.map((item) => item.answeredAt)).toEqual([200, 100]);
    expect(store.removeResult(999).map((item) => item.answeredAt)).toEqual([200, 100]);
    expect(store.get().results).toHaveLength(2);
  });

  it('실험 추가는 같은 결과 카드에서 한 번만 저장되고 최대 10개까지 유지한다', () => {
    const { store } = makeFullStore();
    const first = store.addExperiment({
      typeCode: 'MIT',
      sourceAnsweredAt: 100,
      experiment: '실험 A',
    });
    expect(first.created).toBe(true);
    expect(first.entry.status).toBe('active');
    expect(first.entry.reflection).toBe('');
    expect(first.entry.completedAt).toBeNull();
    expect(first.entry.dueAt - first.entry.createdAt).toBe(3 * 24 * 60 * 60 * 1000);

    const again = store.addExperiment({
      typeCode: 'MIT',
      sourceAnsweredAt: 100,
      experiment: '다른 문구',
    });
    expect(again.created).toBe(false);
    expect(again.entry.experiment).toBe('실험 A');
    expect(store.get().experiments).toHaveLength(1);

    for (let index = 0; index < 12; index += 1) {
      store.addExperiment({
        typeCode: 'MPS',
        sourceAnsweredAt: 200 + index,
        experiment: `실험 ${index}`,
      });
    }
    expect(store.get().experiments).toHaveLength(10);
  });

  it('실험 완료·재예약·삭제와 회고 검증이 동작한다', () => {
    const { store } = makeFullStore();
    const { entry } = store.addExperiment({
      typeCode: 'EIS',
      sourceAnsweredAt: 100,
      experiment: '실험 A',
    });

    const rescheduled = store.rescheduleExperiment(entry.id, '  조금 더 해볼래요  ');
    expect(rescheduled.ok).toBe(true);
    if (rescheduled.ok) {
      expect(rescheduled.entry.reflection).toBe('조금 더 해볼래요');
      expect(rescheduled.entry.dueAt).toBe(10_000 + 2 * 24 * 60 * 60 * 1000);
      expect(rescheduled.entry.status).toBe('active');
    }

    const completed = store.completeExperiment(entry.id, '아침에 하니 좋았어요');
    expect(completed.ok).toBe(true);
    if (completed.ok) {
      expect(completed.entry.status).toBe('done');
      expect(completed.entry.reflection).toBe('아침에 하니 좋았어요');
      expect(completed.entry.completedAt).toBe(10_000);
    }

    const tooLong = '가'.repeat(81);
    expect(store.completeExperiment(entry.id, tooLong).ok).toBe(false);
    expect(store.completeExperiment('missing', '').ok).toBe(false);

    expect(store.removeExperiment(entry.id)).toEqual([]);
    expect(store.get().experiments).toEqual([]);
  });

  it('실험 저장소는 손상된 항목을 버리고 줄바꿈을 공백으로 정리한다', () => {
    const storage = new MemoryStorage();
    const store = createLocalStore(storage);
    storage.setItem(
      storageKeys.experiments,
      JSON.stringify([
        {
          id: 'exp-1',
          typeCode: 'MIT',
          sourceAnsweredAt: 100,
          experiment: '실험 A',
          createdAt: 1000,
          dueAt: 2000,
          status: 'done',
          reflection: '첫 줄\n둘째 줄',
          completedAt: 1500,
        },
        { id: 'bad', typeCode: 'NOPE' },
        null,
      ]),
    );
    const entries = store.loadExperiments();
    expect(entries).toHaveLength(1);
    expect(entries[0].reflection).toBe('첫 줄 둘째 줄');
  });

  it('탭 세션 잠금과 데이터 초기화', () => {
    const { store, session } = makeFullStore();
    expect(store.get().classLocked).toBe(false);
    store.setClassLocked(true);
    expect(session.loadClassLocked()).toBe(true);
    expect(store.get().classLocked).toBe(true);
    store.clearActiveSession();
    // 현재 결과 세션만 지울 때는 잠금이 유지된다.
    expect(session.loadClassLocked()).toBe(true);

    store.addExperiment({ typeCode: 'MIT', sourceAnsweredAt: 100, experiment: '실험 A' });
    store.updateSettings({ tone: 'senior' });
    store.clearAllData();
    expect(store.get().classLocked).toBe(false);
    expect(session.loadClassLocked()).toBe(false);
    expect(store.get().experiments).toEqual([]);
    expect(store.get().settings.tone).toBe('basic');
  });

  it('지속 저장 가능 여부를 옵션에 따라 구분한다', () => {
    expect(createLocalStore(new MemoryStorage()).persistent).toBe(false);
    expect(createLocalStore(new MemoryStorage(), { persistent: true }).persistent).toBe(true);
  });
});

describe('v1.2.0 저장소: 진행 초안·실행 취소·스냅샷·환경 실험·백업·맞춤 문항·실시간 세션', () => {
  const LOCAL_NOON = new Date(2026, 11, 24, 12, 0, 0).getTime();

  function makeHarness(now = 10_000) {
    const localRaw = new MemoryStorage();
    const sessionRaw = new MemoryStorage();
    const makeStore = () =>
      new AppStore(
        createLocalStore(localRaw, { persistent: true }),
        createSessionStore(sessionRaw),
        () => now,
      );
    return { localRaw, sessionRaw, store: makeStore(), makeStore };
  }

  function fullCounts(): ClassCounts {
    return {
      counts: { ...emptyTypeCounts(), MPS: 3, MIT: 2 },
      total: 20,
      updatedAt: 1,
    };
  }

  afterEach(() => resetContentPack());

  it('테스트 진행 초안은 탭 세션에만 저장하고 지우거나 데이터 초기화로 삭제한다', () => {
    const { store, sessionRaw } = makeHarness();
    expect(store.loadTestProgress()).toBeNull();
    store.saveTestProgress({ q1: 3, q2: 1 }, 1);
    expect(store.loadTestProgress()).toMatchObject({ answers: { q1: 3, q2: 1 }, index: 1 });
    expect(sessionRaw.getItem(sessionKeys.testProgress)).toContain('"q1":3');
    // 답이 없으면 초안을 지운다.
    store.saveTestProgress({}, 0);
    expect(store.loadTestProgress()).toBeNull();

    store.saveTestProgress({ q1: 3 }, 1);
    store.saveTestProgress({ q1: 3, q2: 2, q3: 2, q4: 2, q5: 2, q6: 2, q7: 2, q8: 2, q9: 2 }, 8);
    expect(store.loadTestProgress()).toBeNull();

    store.saveTestProgress({ q1: 3 }, 1);
    store.clearTestProgress();
    expect(store.loadTestProgress()).toBeNull();
  });

  it('학급 분포 변경을 실행 취소하면 카운트·인원·결과 추가 상태가 함께 되돌아간다', () => {
    const { store } = makeHarness();
    expect(store.canUndoClassChange()).toBe(false);
    expect(store.undoClassChange()).toBe(false);

    const result = store.addResult(makeResult())[0];
    store.setActiveResult(result, false);
    const added = store.addActiveResultToClass();
    expect(added.ok).toBe(true);
    expect(store.get().classCounts.counts.MIT).toBe(1);
    expect(store.get().activeSession?.added).toBe(true);
    expect(store.classUndoCount()).toBe(1);

    expect(store.undoClassChange()).toBe(true);
    expect(store.get().classCounts.counts.MIT).toBe(0);
    expect(store.get().activeSession?.added).toBe(false);
    expect(store.canUndoClassChange()).toBe(false);

    // 인원 수정·초기화도 되돌릴 수 있다.
    store.saveClassCounts(fullCounts());
    expect(store.get().classCounts.total).toBe(20);
    store.resetClassCounts();
    expect(store.get().classCounts.counts.MPS).toBe(0);
    expect(store.undoClassChange()).toBe(true);
    expect(store.get().classCounts.counts.MPS).toBe(3);
    expect(store.get().classCounts.total).toBe(20);
  });

  it('실시간 집계 반영(applyLiveCounts)은 실행 취소 기록에 쌓지 않고 인원 설정은 유지한다', () => {
    const { store } = makeHarness();
    store.saveClassCounts(fullCounts());
    const before = store.classUndoCount();
    store.applyLiveCounts({ ...emptyTypeCounts(), EIS: 4 });
    expect(store.get().classCounts.counts.EIS).toBe(4);
    expect(store.get().classCounts.total).toBe(20);
    expect(store.classUndoCount()).toBe(before);
  });

  it('스냅샷을 저장·불러오기·삭제하고 이름이 비면 날짜 기본 이름을 쓴다', () => {
    const { store } = makeHarness(LOCAL_NOON);
    expect(store.saveClassSnapshot('3월').ok).toBe(false);

    store.saveClassCounts(fullCounts());
    const first = store.saveClassSnapshot(' 3월 첫째 주 ');
    expect(first.ok).toBe(true);
    if (!first.ok) return;
    expect(first.snapshot).toMatchObject({
      label: '3월 첫째 주',
      total: 20,
      id: `snap-${LOCAL_NOON}`,
    });

    const second = store.saveClassSnapshot('');
    expect(second.ok).toBe(true);
    if (!second.ok) return;
    // 같은 시각에도 id가 겹치지 않는다.
    expect(second.snapshot.id).not.toBe(first.snapshot.id);
    expect(second.snapshot.label).toBe('12. 24. 분포');
    expect(store.get().snapshots).toHaveLength(2);

    store.resetClassCounts();
    const loaded = store.loadClassSnapshot(first.snapshot.id);
    expect(loaded.ok).toBe(true);
    expect(store.get().classCounts.counts.MPS).toBe(3);
    expect(store.get().classCounts.total).toBe(20);
    expect(store.canUndoClassChange()).toBe(true);
    expect(store.undoClassChange()).toBe(true);
    expect(store.get().classCounts.counts.MPS).toBe(0);

    store.removeClassSnapshot(first.snapshot.id);
    expect(store.get().snapshots.map((item) => item.id)).toEqual([second.snapshot.id]);
    expect(store.loadClassSnapshot('missing').ok).toBe(false);
  });

  it('스냅샷은 최대 10개까지만 보관한다', () => {
    let tick = 1000;
    const localRaw = new MemoryStorage();
    const store = new AppStore(
      createLocalStore(localRaw, { persistent: true }),
      createSessionStore(new MemoryStorage()),
      () => {
        tick += 1;
        return tick;
      },
    );
    store.saveClassCounts(fullCounts());
    for (let index = 0; index < 12; index += 1) store.saveClassSnapshot(`스냅샷 ${index}`);
    expect(store.get().snapshots).toHaveLength(10);
  });

  it('환경 실험을 정하고 같은 문구는 유지하며 해냄·일주일 연기·지우기를 한다', () => {
    const { store } = makeHarness();
    expect(store.setClassExperiment('가').ok).toBe(false);
    expect(store.completeClassExperiment('').ok).toBe(false);

    const created = store.setClassExperiment('  조용한 10분 시간 갖기 ');
    expect(created.ok).toBe(true);
    if (!created.ok) return;
    expect(created.created).toBe(true);
    expect(created.entry.reviewAt).toBe(10_000 + 7 * 24 * 60 * 60 * 1000);
    expect(created.entry.text).toBe('조용한 10분 시간 갖기');

    const same = store.setClassExperiment('조용한 10분 시간 갖기');
    expect(same.ok).toBe(true);
    if (same.ok) expect(same.created).toBe(false);

    const rescheduled = store.rescheduleClassExperiment('아직 더 해볼래요');
    expect(rescheduled.ok).toBe(true);
    if (rescheduled.ok) {
      expect(rescheduled.entry.reflection).toBe('아직 더 해볼래요');
      expect(rescheduled.entry.reviewAt).toBe(10_000 + 7 * 24 * 60 * 60 * 1000);
    }

    const tooLong = store.completeClassExperiment('가'.repeat(81));
    expect(tooLong.ok).toBe(false);
    const completed = store.completeClassExperiment('조용한 10분이 좋았어요');
    expect(completed.ok).toBe(true);
    if (completed.ok) {
      expect(completed.entry.status).toBe('done');
      expect(completed.entry.completedAt).toBe(10_000);
    }
    expect(store.rescheduleClassExperiment('').ok).toBe(false);
    expect(store.completeClassExperiment('다시').ok).toBe(false);

    const next = store.setClassExperiment('자리 바꿔 앉아 보기');
    expect(next.ok).toBe(true);
    if (next.ok) expect(next.created).toBe(true);

    store.clearClassExperiment();
    expect(store.get().classExperiment).toBeNull();
  });

  it('백업 내보내기와 복원은 분포·스냅샷·환경 실험을 한 번에 옮기고 실행 취소할 수 있다', () => {
    const { store } = makeHarness();
    store.saveClassCounts(fullCounts());
    store.setClassExperiment('조용한 10분 시간 갖기');
    store.saveClassSnapshot('3월');
    const backup = store.exportClassBackup();
    expect(backup.classCounts.counts.MPS).toBe(3);
    expect(backup.snapshots).toHaveLength(1);
    expect(backup.classExperiment?.text).toBe('조용한 10분 시간 갖기');

    store.resetClassCounts();
    store.clearClassExperiment();
    store.removeClassSnapshot(store.get().snapshots[0].id);
    expect(store.get().classCounts.counts.MPS).toBe(0);

    store.restoreClassBackup(backup);
    expect(store.get().classCounts.counts.MPS).toBe(3);
    expect(store.get().classCounts.total).toBe(20);
    expect(store.get().snapshots).toHaveLength(1);
    expect(store.get().classExperiment?.text).toBe('조용한 10분 시간 갖기');

    expect(store.undoClassChange()).toBe(true);
    expect(store.get().classCounts.counts.MPS).toBe(0);
  });

  it('학급 맞춤 문항을 검증해 저장하고 새 저장소에서 복원하며 초기화·되돌리기로 지운다', () => {
    const { store, localRaw, makeStore } = makeHarness();
    const custom = JSON.parse(JSON.stringify(contentPack)) as typeof contentPack;
    custom.questions[0].text = '나는 아침에 눈을 뜨면 공부가 더 잘된다.';

    const invalid = JSON.parse(JSON.stringify(contentPack)) as typeof contentPack;
    invalid.questions.pop();
    const failed = store.applyCustomContent(invalid);
    expect(failed.ok).toBe(false);
    expect(localRaw.getItem(storageKeys.customContent)).toBeNull();
    expect(isUsingCustomContent()).toBe(false);

    expect(store.applyCustomContent(custom)).toEqual({ ok: true });
    expect(isUsingCustomContent()).toBe(true);
    expect(contentPack.questions[0].text).toBe('나는 아침에 눈을 뜨면 공부가 더 잘된다.');
    expect(localRaw.getItem(storageKeys.customContent)).toContain('아침에 눈을 뜨면');

    // 앱을 다시 열면 저장된 맞춤 문항을 검증해 적용한다.
    resetContentPack();
    const reopened = makeStore();
    expect(reopened.restoreCustomContent()).toBe(true);
    expect(isUsingCustomContent()).toBe(true);

    // 손상된 저장값은 무시하고 지운다.
    store.clearCustomContent();
    expect(isUsingCustomContent()).toBe(false);
    localRaw.setItem(storageKeys.customContent, '{broken');
    const reopened2 = makeStore();
    expect(reopened2.restoreCustomContent()).toBe(false);
    expect(isUsingCustomContent()).toBe(false);
    expect(localRaw.getItem(storageKeys.customContent)).toBeNull();
    expect(contentPack).toBe(defaultContentPack);
  });

  it('실시간 방·참여 코드·익명 ID는 탭 세션에 저장하고 다음 학생 때 ID를 새로 발급한다', () => {
    const { store, makeStore, sessionRaw } = makeHarness();
    expect(store.get().liveRoom).toBeNull();
    store.saveLiveRoom({ code: 'ABC234', hostToken: 'a'.repeat(32), expiresAt: null });
    expect(store.get().liveRoom?.code).toBe('ABC234');
    expect(makeStore().get().liveRoom?.code).toBe('ABC234');
    store.saveLiveJoinCode('XYZ789');
    expect(store.get().liveJoinCode).toBe('XYZ789');
    store.saveLiveJoinCode('<bad>');
    expect(store.get().liveJoinCode).toBeNull();

    const firstVoter = store.getOrCreateLiveVoterId();
    expect(firstVoter).toMatch(/^[a-f0-9]{32}$/);
    expect(store.getOrCreateLiveVoterId()).toBe(firstVoter);
    store.markLiveSubmitted(true);
    expect(store.get().liveSubmitted).toBe(true);

    store.resetLiveVoter();
    expect(store.get().liveSubmitted).toBe(false);
    const secondVoter = store.getOrCreateLiveVoterId();
    expect(secondVoter).not.toBe(firstVoter);

    // 잘못된 방 코드·토큰은 무시한다.
    sessionRaw.setItem(
      sessionKeys.liveRoom,
      JSON.stringify({ code: 'bad', hostToken: 'a'.repeat(32), expiresAt: null }),
    );
    expect(makeStore().get().liveRoom).toBeNull();
    sessionRaw.setItem(
      sessionKeys.liveRoom,
      JSON.stringify({ code: 'ABC234', hostToken: 'short', expiresAt: null }),
    );
    expect(makeStore().get().liveRoom).toBeNull();
  });

  it('데이터 초기화는 새 로컬·세션 키와 맞춤 문항을 모두 지운다', () => {
    const { store, localRaw, sessionRaw } = makeHarness();
    const custom = JSON.parse(JSON.stringify(contentPack)) as typeof contentPack;
    custom.questions[0].text = '나는 아침에 눈을 뜨면 공부가 더 잘된다.';
    store.applyCustomContent(custom);
    expect(isUsingCustomContent()).toBe(true);
    store.saveClassCounts(fullCounts());
    store.setClassExperiment('조용한 10분 시간 갖기');
    store.saveClassSnapshot('3월');
    store.saveTestProgress({ q1: 3 }, 1);
    store.saveLiveRoom({ code: 'ABC234', hostToken: 'a'.repeat(32), expiresAt: null });
    store.saveLiveJoinCode('XYZ789');
    store.markLiveSubmitted(true);

    store.clearAllData();
    expect(store.get()).toMatchObject({
      results: [],
      activeSession: null,
      experiments: [],
      classExperiment: null,
      snapshots: [],
      liveRoom: null,
      liveJoinCode: null,
      liveSubmitted: false,
      classLocked: false,
    });
    expect(store.get().classCounts.counts).toEqual(emptyTypeCounts());
    expect(store.canUndoClassChange()).toBe(false);
    expect(isUsingCustomContent()).toBe(false);
    expect(contentPack).toBe(defaultContentPack);
    for (const key of Object.values(storageKeys)) expect(localRaw.getItem(key)).toBeNull();
    for (const key of Object.values(sessionKeys)) expect(sessionRaw.getItem(key)).toBeNull();
  });

  it('설정의 쉬운 말 문항(easyRead)을 저장하고 잘못된 값은 기본값으로 되돌린다', () => {
    const { store } = makeHarness();
    const settings: Settings = { ...DEFAULT_SETTINGS, easyRead: true };
    store.updateSettings(settings);
    expect(store.get().settings.easyRead).toBe(true);
    store.updateSettings({ easyRead: false });
    expect(store.get().settings.easyRead).toBe(false);

    const storage = new MemoryStorage();
    storage.setItem(storageKeys.settings, JSON.stringify({ easyRead: 'yes' }));
    expect(createLocalStore(storage).loadSettings().easyRead).toBe(false);
  });
});
