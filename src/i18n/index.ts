import type { Question } from '../domain/types';

/**
 * 다국어 기반 정리.
 * 지금은 한국어(ko)만 지원한다. 새 언어를 추가할 때는
 * 1) src/data/content.<locale>.json 콘텐츠팩을 만들고
 * 2) SUPPORTED_LOCALES와 LOCALE_PROFILES에 언어별 문장 규칙을 등록한다.
 * 검증 스크립트(scripts/validate-content.mjs)의 LANGUAGE_RULES도 함께 맞춘다.
 */
export const SUPPORTED_LOCALES = ['ko'] as const;
export type Locale = (typeof SUPPORTED_LOCALES)[number];
export const DEFAULT_LOCALE: Locale = 'ko';

export interface LocaleProfile {
  code: Locale;
  label: string;
  /** 팁·문장이 맺음말로 끝나는지 확인하는 언어별 규칙 */
  sentenceEnding: RegExp;
}

export const LOCALE_PROFILES: Record<Locale, LocaleProfile> = {
  ko: { code: 'ko', label: '한국어', sentenceEnding: /(요|다)[.!]?$/ },
};

export function resolveLocale(value: unknown): Locale {
  return typeof value === 'string' && (SUPPORTED_LOCALES as readonly string[]).includes(value)
    ? (value as Locale)
    : DEFAULT_LOCALE;
}

/** '쉬운 말 문항' 설정이면 easyText를, 아니면 기본 문항 문장을 돌려준다. */
export function questionTextFor(
  question: Pick<Question, 'text' | 'easyText'>,
  options: { easyRead?: boolean } = {},
): string {
  return options.easyRead === true && question.easyText ? question.easyText : question.text;
}
