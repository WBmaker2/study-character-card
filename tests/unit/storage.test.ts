import { describe, expect, it } from 'vitest';
import { AppStore } from '../../src/app/store';
import { emptyTypeCounts } from '../../src/domain/distribution';
import {
  MAX_NICKNAME_LENGTH,
  readStoredNickname,
  validateNickname,
} from '../../src/domain/nickname';
import { type ClassCounts, DEFAULT_SETTINGS, type TestResult } from '../../src/domain/types';
import {
  createLocalStore,
  createSessionStore,
  MAX_STORED_RESULTS,
  MemoryStorage,
  normalizeResult,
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
    });
  });

  it('설정을 저장하면 별명이 :lastNickname에도 함께 저장되고 말투도 보존된다', () => {
    const storage = new MemoryStorage();
    const store = createLocalStore(storage);
    store.saveSettings({
      theme: 'sunset',
      fontSize: 'lg',
      reducedMotion: true,
      nickname: '민지',
      tone: 'senior',
    });
    expect(store.loadSettings()).toEqual({
      theme: 'sunset',
      fontSize: 'lg',
      reducedMotion: true,
      nickname: '민지',
      tone: 'senior',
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
