import { describe, expect, it } from 'vitest';
import { contentPack } from '../../src/domain/content';
import {
  DEFAULT_LOCALE,
  LOCALE_PROFILES,
  questionTextFor,
  resolveLocale,
  SUPPORTED_LOCALES,
} from '../../src/i18n';

describe('다국어 기반(i18n)', () => {
  it('지원하지 않는 언어 값은 기본 언어(한국어)로 맞춘다', () => {
    expect(SUPPORTED_LOCALES).toEqual(['ko']);
    expect(DEFAULT_LOCALE).toBe('ko');
    expect(resolveLocale('ko')).toBe('ko');
    expect(resolveLocale('en')).toBe('ko');
    expect(resolveLocale(null)).toBe('ko');
    expect(resolveLocale(123)).toBe('ko');
  });

  it('언어별 문장 맺음말 규칙으로 팁 문장을 검사할 수 있다', () => {
    const ending = LOCALE_PROFILES.ko.sentenceEnding;
    expect(ending.test('천천히 해 보세요.')).toBe(true);
    expect(ending.test('꼭 지킨다.')).toBe(true);
    expect(ending.test('그냥 해')).toBe(false);
  });

  it('쉬운 말 문항 설정이면 easyText를, 아니면 기본 문장을 돌려준다', () => {
    const question = contentPack.questions[0];
    expect(questionTextFor(question)).toBe(question.text);
    expect(questionTextFor(question, { easyRead: false })).toBe(question.text);
    expect(questionTextFor(question, { easyRead: true })).toBe(question.easyText);
    expect(question.easyText).not.toBe(question.text);
  });
});
