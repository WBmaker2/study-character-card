import { afterEach, describe, expect, it } from 'vitest';
import { contentPack } from '../../src/domain/content';
import {
  answerOptionsFor,
  applyLocale,
  DEFAULT_LOCALE,
  getLocale,
  LOCALE_PROFILES,
  pick,
  questionTextFor,
  resolveLocale,
  SUPPORTED_LOCALES,
  speechLang,
  t,
} from '../../src/i18n';

afterEach(() => {
  applyLocale(DEFAULT_LOCALE);
});

describe('다국어 기반(i18n)', () => {
  it('한국어와 영어를 지원하고 잘못된 값은 기본 언어(한국어)로 맞춘다', () => {
    expect(SUPPORTED_LOCALES).toEqual(['ko', 'en']);
    expect(DEFAULT_LOCALE).toBe('ko');
    expect(resolveLocale('ko')).toBe('ko');
    expect(resolveLocale('en')).toBe('en');
    expect(resolveLocale('jp')).toBe('ko');
    expect(resolveLocale(null)).toBe('ko');
    expect(resolveLocale(123)).toBe('ko');
  });

  it('언어별 문장 맺음말 규칙으로 팁 문장을 검사할 수 있다', () => {
    const koEnding = LOCALE_PROFILES.ko.sentenceEnding;
    expect(koEnding.test('천천히 해 보세요.')).toBe(true);
    expect(koEnding.test('꼭 지킨다.')).toBe(true);
    expect(koEnding.test('그냥 해')).toBe(false);

    const enEnding = LOCALE_PROFILES.en.sentenceEnding;
    expect(enEnding.test('Take a short break.')).toBe(true);
    expect(enEnding.test('Try this first!')).toBe(true);
    expect(enEnding.test('Just try')).toBe(false);
  });

  it('언어를 바꾸면 t·pick·선택지·읽어주기 언어가 함께 바뀐다', () => {
    expect(getLocale()).toBe('ko');
    expect(t('안녕', 'Hello')).toBe('안녕');
    expect(pick('한국어', 'English')).toBe('한국어');
    expect(speechLang()).toBe('ko-KR');
    expect(answerOptionsFor().map((option) => option.label)).toEqual([
      '전혀 아니야',
      '별로 아니야',
      '조금 그래',
      '아주 그래',
    ]);

    applyLocale('en');
    expect(getLocale()).toBe('en');
    expect(t('안녕', 'Hello')).toBe('Hello');
    expect(pick('한국어', 'English')).toBe('English');
    expect(speechLang()).toBe('en-US');
    expect(answerOptionsFor().map((option) => option.label)).toEqual([
      'Not at all',
      'Not really',
      'A little',
      'Very much',
    ]);
  });

  it('쉬운 말 문항 설정이면 easyText를, 아니면 기본 문장을 돌려준다', () => {
    const question = contentPack.questions[0];
    expect(questionTextFor(question)).toBe(question.text);
    expect(questionTextFor(question, { easyRead: false })).toBe(question.text);
    expect(questionTextFor(question, { easyRead: true })).toBe(question.easyText);
    expect(question.easyText).not.toBe(question.text);
  });
});
