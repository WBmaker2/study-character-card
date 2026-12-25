import type { AnswerValue, Question } from '../domain/types';

/**
 * 다국어 기반.
 * 새 언어를 추가할 때는
 * 1) src/data/content.<locale>.json 콘텐츠팩을 만들고
 * 2) SUPPORTED_LOCALES와 LOCALE_PROFILES에 언어별 문장 규칙을 등록하고
 * 3) 화면 문구의 t(ko, en) 쌍과 scripts/validate-content.mjs의 LANGUAGE_RULES를 맞춘다.
 */
export const SUPPORTED_LOCALES = ['ko', 'en'] as const;
export type Locale = (typeof SUPPORTED_LOCALES)[number];
export const DEFAULT_LOCALE: Locale = 'ko';

export interface LocaleProfile {
  code: Locale;
  label: string;
  /** <html lang> 값 */
  htmlLang: string;
  /** 팁·문장이 맺음말로 끝나는지 확인하는 언어별 규칙 */
  sentenceEnding: RegExp;
}

export const LOCALE_PROFILES: Record<Locale, LocaleProfile> = {
  ko: { code: 'ko', label: '한국어', htmlLang: 'ko', sentenceEnding: /(요|다)[.!]?$/ },
  en: { code: 'en', label: 'English', htmlLang: 'en', sentenceEnding: /[.!?]["')]?$/ },
};

let activeLocale: Locale = DEFAULT_LOCALE;

export function isSupportedLocale(value: unknown): value is Locale {
  return typeof value === 'string' && (SUPPORTED_LOCALES as readonly string[]).includes(value);
}

export function resolveLocale(value: unknown): Locale {
  return isSupportedLocale(value) ? value : DEFAULT_LOCALE;
}

export function getLocale(): Locale {
  return activeLocale;
}

/** 현재 언어를 바꾸고 <html lang>을 맞춘다. (앱 시작·언어 설정 변경 시 호출) */
export function applyLocale(value: unknown): Locale {
  activeLocale = resolveLocale(value);
  if (typeof document !== 'undefined') {
    document.documentElement.lang = LOCALE_PROFILES[activeLocale].htmlLang;
  }
  return activeLocale;
}

/** 현재 언어에 맞는 문구를 고른다. (한국어 원문, 영어 문구 순서) */
export function t(ko: string, en: string): string {
  return activeLocale === 'en' ? en : ko;
}

/** 문구뿐 아니라 숫자·배열 같은 값도 언어에 맞게 고른다. */
export function pick<T>(ko: T, en: T): T {
  return activeLocale === 'en' ? en : ko;
}

/** 문항 읽어주기(Web Speech API)에 넘길 언어 코드 */
export function speechLang(): string {
  return activeLocale === 'en' ? 'en-US' : 'ko-KR';
}

/** '쉬운 말 문항' 설정이면 easyText를, 아니면 기본 문항 문장을 돌려준다. */
export function questionTextFor(
  question: Pick<Question, 'text' | 'easyText'>,
  options: { easyRead?: boolean } = {},
): string {
  return options.easyRead === true && question.easyText ? question.easyText : question.text;
}

const ANSWER_LABELS: Record<Locale, Record<AnswerValue, string>> = {
  ko: {
    0: '전혀 아니야',
    1: '별로 아니야',
    2: '조금 그래',
    3: '아주 그래',
  },
  en: {
    0: 'Not at all',
    1: 'Not really',
    2: 'A little',
    3: 'Very much',
  },
};

/** 설문 선택지 라벨을 현재 언어로 돌려준다. */
export function answerOptionsFor(
  locale: Locale = activeLocale,
): { value: AnswerValue; label: string }[] {
  const labels = ANSWER_LABELS[locale];
  return ([0, 1, 2, 3] as const).map((value) => ({ value, label: labels[value] }));
}
