import { afterEach, describe, expect, it } from 'vitest';
import {
  applyContentPack,
  BANNED_WORDS,
  BANNED_WORDS_EN,
  contentPack,
  defaultContentPack,
  defaultContentPacks,
  getQuestion,
  getReachableTypeCodes,
  getType,
  getTypeCopy,
  getTypeCopyByCode,
  getTypeOrNull,
  isUsingCustomContent,
  resetContentPack,
  setContentLocale,
  validateContentPack,
} from '../../src/domain/content';
import { AXES, TYPE_CODES } from '../../src/domain/types';

function clonePack() {
  return JSON.parse(JSON.stringify(contentPack)) as typeof contentPack;
}

describe('콘텐츠팩 기본 구조', () => {
  it('현재 콘텐츠팩은 모든 검증 규칙을 통과한다', () => {
    expect(validateContentPack(contentPack)).toEqual([]);
  });

  it('version은 1이고 면책 문구에 진단 아님 안내가 있다', () => {
    expect(contentPack.version).toBe(1);
    expect(contentPack.disclaimer).toContain('진단');
  });

  it('문항은 9개, 축별로 정문항 2개와 역문항 1개로 이루어진다', () => {
    expect(contentPack.questions).toHaveLength(9);
    expect(contentPack.questions.map((question) => question.id)).toEqual([
      'q1',
      'q2',
      'q3',
      'q4',
      'q5',
      'q6',
      'q7',
      'q8',
      'q9',
    ]);

    for (const axis of AXES) {
      const questions = contentPack.questions.filter((question) => question.axis === axis);
      expect(questions).toHaveLength(3);
      expect(questions.filter((question) => question.direction === 'positive')).toHaveLength(2);
      expect(questions.filter((question) => question.direction === 'reverse')).toHaveLength(1);
    }
  });

  it('설계 문서에 정한 문항과 역문항 위치가 일치한다', () => {
    const reverseIds = contentPack.questions
      .filter((question) => question.direction === 'reverse')
      .map((question) => question.id);
    expect(reverseIds).toEqual(['q2', 'q6', 'q8']);
    expect(contentPack.questions[0].text).toBe('나는 아침에 일어나면 공부가 더 잘된다.');
    expect(contentPack.questions[8].text).toBe(
      '모둠으로 함께 과제를 하면 아이디어가 더 잘 떠오른다.',
    );
  });

  it('문항 텍스트는 12~45자이며 중복이 없다', () => {
    const texts = new Set<string>();
    for (const question of contentPack.questions) {
      const length = [...question.text].length;
      expect(length).toBeGreaterThanOrEqual(12);
      expect(length).toBeLessThanOrEqual(45);
      expect(question.text.endsWith('?')).toBe(false);
      expect(texts.has(question.text)).toBe(false);
      texts.add(question.text);
    }
  });

  it('유형은 8개이고 코드가 중복되지 않으며 8개 조합을 모두 덮는다', () => {
    expect(contentPack.types).toHaveLength(8);
    const codes = contentPack.types.map((type) => type.code);
    expect(new Set(codes).size).toBe(8);
    expect([...codes].sort()).toEqual([...TYPE_CODES].sort());
    expect([...getReachableTypeCodes(contentPack)].sort()).toEqual([...TYPE_CODES].sort());
  });

  it('모든 유형은 강점 3·주의점 2·팁 3·오늘의 실험·함께 팁을 갖춘다', () => {
    for (const type of contentPack.types) {
      expect(type.name.length).toBeGreaterThanOrEqual(2);
      expect(type.strengths).toHaveLength(3);
      expect(type.watchOuts).toHaveLength(2);
      expect(type.tips).toHaveLength(3);
      expect(type.todayExperiment.length).toBeGreaterThanOrEqual(10);
      expect(type.togetherTip.length).toBeGreaterThanOrEqual(10);
      expect(type.description.length).toBeGreaterThanOrEqual(30);
      expect(type.alias.length).toBeGreaterThanOrEqual(10);
      for (const field of [
        type.name,
        type.alias,
        type.description,
        ...type.strengths,
        ...type.tips,
      ]) {
        expect(field.trim().length).toBeGreaterThan(0);
      }
    }
  });

  it('설명은 2~3문장이고 권유형 팁 문장으로 끝난다', () => {
    for (const type of contentPack.types) {
      const sentences = type.description.match(/[^.!?]+[.!?]/g) ?? [];
      expect(sentences.length).toBeGreaterThanOrEqual(2);
      expect(sentences.length).toBeLessThanOrEqual(3);
      for (const tip of type.tips) expect(tip).toMatch(/(요|다)[.!]?$/);
      for (const strength of type.strengths) expect(strength).toMatch(/(요|다)[.!]?$/);
      for (const watchOut of type.watchOuts) expect(watchOut).toMatch(/(요|다)[.!]?$/);
    }
  });

  it('유형 내용과 문항에 금칙어(비하·성별 고정관념·진단 표현)가 없다', () => {
    for (const type of contentPack.types) {
      const allText = [
        type.name,
        type.alias,
        type.description,
        ...type.strengths,
        ...type.watchOuts,
        ...type.tips,
        type.todayExperiment,
        type.togetherTip,
      ].join(' ');
      for (const word of BANNED_WORDS) {
        expect(allText, `${type.code}에 금칙어 "${word}"`).not.toContain(word);
      }
    }
    for (const question of contentPack.questions) {
      for (const word of BANNED_WORDS) expect(question.text).not.toContain(word);
    }
  });

  it('유형 조회 함수가 동작한다', () => {
    expect(getType('MIT').name).toBe('아침 왁자지껄 러너');
    expect(getType('MPS').name).toBe('고요한 아침 설계자');
    expect(getTypeOrNull('NOPE')).toBeNull();
    expect(getQuestion('q9')?.axis).toBe('together');
    expect(getQuestion('q99')).toBeNull();
  });

  it('모든 유형은 중·고등 말투(senior) 문구를 갖추고 금칙어가 없다', () => {
    for (const type of contentPack.types) {
      expect(type.senior.description.length).toBeGreaterThanOrEqual(30);
      expect(type.senior.description.length).toBeLessThanOrEqual(200);
      expect(type.senior.tips).toHaveLength(3);
      expect(type.senior.tips).not.toEqual(type.tips);
      expect(type.senior.todayExperiment.length).toBeGreaterThanOrEqual(10);
      expect(type.senior.togetherTip.length).toBeGreaterThanOrEqual(10);
      const senior = type.senior;
      const sentences = senior.description.match(/[^.!?]+[.!?]/g) ?? [];
      expect(sentences.length).toBeGreaterThanOrEqual(2);
      expect(sentences.length).toBeLessThanOrEqual(3);
      for (const tip of senior.tips) expect(tip).toMatch(/(요|다)[.!]?$/);
      const allText = [
        senior.description,
        ...senior.tips,
        senior.todayExperiment,
        senior.togetherTip,
      ].join(' ');
      for (const word of BANNED_WORDS) {
        expect(allText, `${type.code}.senior "${word}"`).not.toContain(word);
      }
    }
  });

  it('getTypeCopy는 말투에 따라 설명·팁·실험 문구만 바꾸고 이름·강점은 공통으로 둔다', () => {
    const type = getType('MIT');
    const basic = getTypeCopy(type, 'basic');
    const senior = getTypeCopy(type, 'senior');
    expect(basic.description).toBe(type.description);
    expect(basic.tips).toEqual(type.tips);
    expect(senior.description).toBe(type.senior.description);
    expect(senior.tips).toEqual(type.senior.tips);
    expect(senior.todayExperiment).toBe(type.senior.todayExperiment);
    expect(senior.togetherTip).toBe(type.senior.togetherTip);
    expect(senior.name).toBe(type.name);
    expect(senior.strengths).toEqual(type.strengths);
    expect(senior.watchOuts).toEqual(type.watchOuts);
    expect(getTypeCopyByCode('MIT', 'senior').description).toBe(type.senior.description);
  });
});

describe('콘텐츠팩 검증기: 잘못된 콘텐츠를 걸러 낸다', () => {
  it('문항이 8개면 실패한다', () => {
    const pack = clonePack();
    pack.questions.pop();
    expect(validateContentPack(pack).some((error) => error.includes('9개'))).toBe(true);
  });

  it('축별 정·역 문항 수가 맞지 않으면 실패한다', () => {
    const pack = clonePack();
    pack.questions[0].direction = 'reverse';
    const errors = validateContentPack(pack);
    expect(errors.some((error) => error.includes('morning') && error.includes('정문항 2개'))).toBe(
      true,
    );
  });

  it('유형 코드가 중복되면 실패한다', () => {
    const pack = clonePack();
    pack.types[1].code = pack.types[0].code;
    const errors = validateContentPack(pack);
    expect(errors.some((error) => error.includes('중복'))).toBe(true);
    expect(errors.some((error) => error.includes('MPT'))).toBe(true);
  });

  it('강점·팁 개수가 다르면 실패한다', () => {
    const pack = clonePack();
    pack.types[0].strengths = pack.types[0].strengths.slice(0, 2) as never;
    pack.types[0].tips = [...pack.types[0].tips, '하나 더'] as never;
    const errors = validateContentPack(pack);
    expect(errors.some((error) => error.includes('strengths: 3개'))).toBe(true);
    expect(errors.some((error) => error.includes('tips: 3개'))).toBe(true);
  });

  it('금칙어와 길이 초과를 잡아낸다', () => {
    const pack = clonePack();
    pack.types[0].strengths[0] = '넌 천재니까 아무거나 해도 돼요.';
    pack.questions[0].text = '짧다';
    const errors = validateContentPack(pack);
    expect(errors.some((error) => error.includes('천재'))).toBe(true);
    expect(errors.some((error) => error.includes('길이는 12~45자'))).toBe(true);
  });

  it('설명 문장 수가 2~3문장을 벗어나면 실패한다', () => {
    const pack = clonePack();
    pack.types[0].description = '한 문장만 있어요.';
    const errors = validateContentPack(pack);
    expect(errors.some((error) => error.includes('2~3문장') || error.includes('30~200자'))).toBe(
      true,
    );
  });

  it('8개 조합 중 하나가 빠지면 실패한다', () => {
    const pack = clonePack();
    pack.types[7].code = 'MPS';
    const errors = validateContentPack(pack);
    expect(errors.some((error) => error.includes('EIT'))).toBe(true);
  });

  it('중·고등 말투가 없거나 규칙을 어기면 실패한다', () => {
    const pack = clonePack();
    delete (pack.types[0] as { senior?: unknown }).senior;
    expect(validateContentPack(pack).some((error) => error.includes('senior'))).toBe(true);

    const pack2 = clonePack();
    pack2.types[1].senior.description = '너는 천재니까 그냥 해도 돼요.';
    pack2.types[1].senior.tips = ['하나', '둘', '셋'] as never;
    const errors = validateContentPack(pack2);
    expect(errors.some((error) => error.includes('천재'))).toBe(true);
    expect(errors.some((error) => error.includes('senior.tips'))).toBe(true);
  });

  it('version은 1 이상의 정수여야 한다', () => {
    const pack = clonePack();
    (pack as { version: number }).version = 0;
    expect(validateContentPack(pack).some((error) => error.includes('version'))).toBe(true);
  });

  it('쉬운 말 문항(easyText)이 없거나 원문과 같거나 규칙을 어기면 실패한다', () => {
    const missing = clonePack();
    delete (missing.questions[0] as { easyText?: unknown }).easyText;
    expect(validateContentPack(missing).some((error) => error.includes('easyText'))).toBe(true);

    const same = clonePack();
    same.questions[0].easyText = same.questions[0].text;
    expect(validateContentPack(same).some((error) => error.includes('원문과 다른 쉬운 말'))).toBe(
      true,
    );

    const banned = clonePack();
    banned.questions[1].easyText = '천재는 밤늦게 공부해도 괜찮아요.';
    expect(validateContentPack(banned).some((error) => error.includes('천재'))).toBe(true);

    const question = clonePack();
    question.questions[2].easyText = '이게 더 쉬운 말인가요?';
    expect(validateContentPack(question).some((error) => error.includes('평서문'))).toBe(true);

    const shortText = clonePack();
    shortText.questions[2].easyText = '짧아요.';
    expect(validateContentPack(shortText).some((error) => error.includes('8~45자'))).toBe(true);
  });
});

describe('학급 맞춤 콘텐츠 적용', () => {
  afterEach(() => resetContentPack());

  it('모든 문항은 기본 문장과 다른 쉬운 말 문항을 갖는다', () => {
    for (const question of contentPack.questions) {
      expect(question.easyText.trim().length).toBeGreaterThanOrEqual(8);
      expect(question.easyText).not.toBe(question.text);
      expect(question.easyText).toMatch(/(요|다)[.!]?$/);
    }
  });

  it('검증을 통과한 콘텐츠를 적용하면 조회 결과가 바뀌고 기본으로 되돌린다', () => {
    const pack = clonePack();
    pack.questions[0].text = '나는 아침에 눈을 뜨면 공부가 더 잘된다.';
    pack.types[0].name = '차분한 아침 설계자';
    expect(isUsingCustomContent()).toBe(false);
    expect(applyContentPack(pack)).toEqual({ ok: true });
    expect(isUsingCustomContent()).toBe(true);
    expect(contentPack.questions[0].text).toBe('나는 아침에 눈을 뜨면 공부가 더 잘된다.');
    expect(getType('MPS').name).toBe('차분한 아침 설계자');
    expect(getTypeOrNull('MPS')?.name).toBe('차분한 아침 설계자');
    resetContentPack();
    expect(isUsingCustomContent()).toBe(false);
    expect(contentPack).toBe(defaultContentPack);
    expect(getType('MPS').name).toBe('고요한 아침 설계자');
  });

  it('검증에 실패하면 기존 콘텐츠를 유지하고 오류를 돌려준다', () => {
    const pack = clonePack();
    pack.questions.pop();
    const outcome = applyContentPack(pack);
    expect(outcome.ok).toBe(false);
    if (!outcome.ok) expect(outcome.errors.some((error) => error.includes('9개'))).toBe(true);
    expect(isUsingCustomContent()).toBe(false);
    expect(contentPack).toBe(defaultContentPack);
  });

  it('잘못된 값은 오류 목록을 돌려주고 콘텐츠를 바꾸지 않는다', () => {
    const outcome = applyContentPack(null);
    expect(outcome.ok).toBe(false);
    if (!outcome.ok) expect(outcome.errors.length).toBeGreaterThan(0);
    expect(contentPack).toBe(defaultContentPack);
  });
});

describe('영어 콘텐츠팩(content.en.json)', () => {
  afterEach(() => {
    setContentLocale('ko');
  });

  it('영어 규칙으로 검증을 통과하고 9문항·8유형·중·고등 말투를 갖춘다', () => {
    const pack = defaultContentPacks.en;
    expect(validateContentPack(pack, 'en')).toEqual([]);
    expect(pack.version).toBe(1);
    expect(pack.disclaimer).toMatch(/diagnosis/i);
    expect(pack.questions).toHaveLength(9);
    expect(pack.types).toHaveLength(8);
    expect([...getReachableTypeCodes(pack)].sort()).toEqual([...TYPE_CODES].sort());
    expect(pack.questions[0].text).toBe('When I wake up in the morning, I study better.');
    for (const question of pack.questions) {
      expect(question.text.endsWith('?')).toBe(false);
      expect(question.easyText).not.toBe(question.text);
      expect(question.easyText.length).toBeGreaterThanOrEqual(8);
    }
    for (const type of pack.types) {
      expect(type.name.length).toBeGreaterThanOrEqual(2);
      expect(type.alias.length).toBeGreaterThanOrEqual(10);
      expect(type.strengths).toHaveLength(3);
      expect(type.watchOuts).toHaveLength(2);
      expect(type.tips).toHaveLength(3);
      expect(type.senior.description.split(/[.!?]/).filter(Boolean).length).toBeGreaterThanOrEqual(
        2,
      );
      expect(type.senior.tips).toHaveLength(3);
      for (const word of BANNED_WORDS_EN) {
        const all = [
          type.name,
          type.alias,
          type.description,
          ...type.strengths,
          ...type.watchOuts,
          ...type.tips,
          type.todayExperiment,
          type.togetherTip,
        ].join(' ');
        expect(all.toLowerCase(), `${type.code} has banned word ${word}`).not.toContain(
          word.toLowerCase(),
        );
      }
    }
  });

  it('영어 규칙에 맞지 않는 콘텐츠는 거부한다', () => {
    const pack = JSON.parse(
      JSON.stringify(defaultContentPacks.en),
    ) as typeof defaultContentPacks.en;
    pack.disclaimer = 'A playful study-habit hint.';
    expect(validateContentPack(pack, 'en').some((error) => error.includes('disclaimer'))).toBe(
      true,
    );

    const banned = JSON.parse(
      JSON.stringify(defaultContentPacks.en),
    ) as typeof defaultContentPacks.en;
    banned.types[0].tips[0] = 'You are a genius at studying.';
    expect(validateContentPack(banned, 'en').some((error) => error.includes('genius'))).toBe(true);

    const question = JSON.parse(
      JSON.stringify(defaultContentPacks.en),
    ) as typeof defaultContentPacks.en;
    question.questions[0].text = 'Do I study better in the morning?';
    expect(validateContentPack(question, 'en').some((error) => error.includes('평서문'))).toBe(
      true,
    );
  });

  it('setContentLocale로 활성 팩을 바꾸고 기본 팩으로 되돌린다', () => {
    setContentLocale('en');
    expect(contentPack).toBe(defaultContentPacks.en);
    expect(getType('MIT').name).toBe('Morning Chatter Runner');
    expect(getQuestion('q1')?.easyText).toBe('I study better in the morning.');
    expect(isUsingCustomContent()).toBe(false);
    resetContentPack();
    expect(contentPack).toBe(defaultContentPacks.en);
    setContentLocale('ko');
    expect(contentPack).toBe(defaultContentPacks.ko);
    expect(getType('MIT').name).toBe('아침 왁자지껄 러너');
  });
});
