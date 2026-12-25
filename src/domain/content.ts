import rawContentEn from '../data/content.en.json';
import rawContent from '../data/content.json';
import { DEFAULT_LOCALE, LOCALE_PROFILES, type Locale } from '../i18n';
import {
  AXES,
  type Axis,
  type CharacterType,
  type ContentPack,
  DIRECTIONS,
  QUESTION_IDS,
  type Tone,
  TYPE_CODES,
  type TypeCode,
} from './types';

interface LanguageRules {
  /** 팁·설명 문장이 맺음말로 끝나는지 확인하는 규칙 */
  sentenceEnding: RegExp;
  bannedWords: readonly string[];
  /** 면책 문구에 반드시 들어가야 하는 '진단 아님' 표현 */
  disclaimerKeyword: RegExp;
  axisLabelMax: number;
  length: {
    question: [number, number];
    easyText: [number, number];
    name: [number, number];
    alias: [number, number];
    description: [number, number];
    strengths: [number, number];
    watchOuts: [number, number];
    tips: [number, number];
    todayExperiment: [number, number];
    togetherTip: [number, number];
    disclaimer: [number, number];
  };
}

export const BANNED_WORDS: readonly string[] = [
  '바보',
  '멍청',
  '천재',
  '문제아',
  '열등',
  '우월',
  '꼴찌',
  '1등',
  '일등',
  '최고',
  '최악',
  '남자답',
  '여자답',
  '남학생은',
  '여학생은',
  '남자는',
  '여자는',
  '공주',
  '왕자',
  '게으',
  '산만',
  '우등생',
  '노력이 부족',
  '열정이 부족',
  '진단',
  '치료',
  '장애',
  '적성',
];

export const BANNED_WORDS_EN: readonly string[] = [
  'stupid',
  'idiot',
  'dumb',
  'genius',
  'loser',
  'inferior',
  'superior',
  'boys are',
  'girls are',
  'lazy',
  'distracted',
  'disorder',
  'therapy',
  'treatment',
  'disability',
  'aptitude',
  'diagnose',
];

/** 언어별 콘텐츠 검증 규칙. 새 언어를 추가할 때는 content.<locale>.json과 함께 이 표에 규칙을 더한다. */
export const LANGUAGE_RULES: Record<Locale, LanguageRules> = {
  ko: {
    sentenceEnding: LOCALE_PROFILES.ko.sentenceEnding,
    bannedWords: BANNED_WORDS,
    disclaimerKeyword: /진단/,
    axisLabelMax: 6,
    length: {
      question: [12, 45],
      easyText: [8, 45],
      name: [2, 16],
      alias: [10, 45],
      description: [30, 200],
      strengths: [8, 60],
      watchOuts: [8, 65],
      tips: [10, 65],
      todayExperiment: [10, 60],
      togetherTip: [10, 65],
      disclaimer: [10, 120],
    },
  },
  en: {
    sentenceEnding: LOCALE_PROFILES.en.sentenceEnding,
    bannedWords: BANNED_WORDS_EN,
    disclaimerKeyword: /diagnosis/i,
    axisLabelMax: 14,
    length: {
      question: [12, 90],
      easyText: [8, 90],
      name: [2, 32],
      alias: [10, 90],
      description: [30, 360],
      strengths: [8, 120],
      watchOuts: [8, 130],
      tips: [10, 130],
      todayExperiment: [10, 130],
      togetherTip: [10, 130],
      disclaimer: [10, 220],
    },
  },
};

const EMOTION_OR_JUDGEMENT_PATTERN = /(진단|치료|장애|적성|우월|열등)/;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

function textLength(value: string): number {
  return [...value.trim()].length;
}

function hasBannedWord(value: string, bannedWords: readonly string[]): string | null {
  const compact = value.replace(/\s+/g, ' ');
  const lower = compact.toLowerCase();
  for (const word of bannedWords) {
    if (compact.includes(word) || lower.includes(word.toLowerCase())) return word;
  }
  return null;
}

function countSentences(value: string): number {
  const matches = value.trim().match(/[^.!?]+[.!?]/g);
  return matches ? matches.length : value.trim() ? 1 : 0;
}

function checkText(
  errors: string[],
  path: string,
  value: unknown,
  min: number,
  max: number,
  rules: LanguageRules,
  options: { allowBanned?: boolean } = {},
): void {
  if (!isNonEmptyString(value)) {
    errors.push(`${path}: 비어 있지 않은 문자열이어야 합니다.`);
    return;
  }
  const length = textLength(value);
  if (length < min || length > max) {
    errors.push(`${path}: 길이는 ${min}~${max}자여야 합니다. (현재 ${length}자)`);
  }
  if (/[\r\n]/.test(value)) {
    errors.push(`${path}: 줄바꿈을 넣을 수 없습니다.`);
  }
  if (options.allowBanned !== true) {
    const banned = hasBannedWord(value, rules.bannedWords);
    if (banned) errors.push(`${path}: 금칙어 "${banned}"가 포함되어 있습니다.`);
  }
}

export function validateContentPack(pack: unknown, locale: Locale = DEFAULT_LOCALE): string[] {
  const rules = LANGUAGE_RULES[locale] ?? LANGUAGE_RULES[DEFAULT_LOCALE];
  const lengths = rules.length;
  const errors: string[] = [];
  if (!isRecord(pack)) return ['콘텐츠팩은 객체여야 합니다.'];

  if (typeof pack.version !== 'number' || !Number.isInteger(pack.version) || pack.version < 1) {
    errors.push('version: 1 이상의 정수여야 합니다.');
  }

  const [disclaimerMin, disclaimerMax] = lengths.disclaimer;
  if (!isNonEmptyString(pack.disclaimer)) {
    errors.push('disclaimer: 면책 문구가 필요합니다.');
  } else if (
    textLength(pack.disclaimer) < disclaimerMin ||
    textLength(pack.disclaimer) > disclaimerMax
  ) {
    errors.push(`disclaimer: 길이는 ${disclaimerMin}~${disclaimerMax}자여야 합니다.`);
  } else if (!rules.disclaimerKeyword.test(pack.disclaimer)) {
    errors.push('disclaimer: "진단 아님" 안내 문구를 포함해야 합니다.');
  }

  // 축 정의
  const axes = pack.axes;
  const axisChars: Record<Axis, { high: string; low: string }> = {
    morning: { high: '', low: '' },
    planner: { high: '', low: '' },
    together: { high: '', low: '' },
  };
  if (!isRecord(axes)) {
    errors.push('axes: 세 축의 정의가 필요합니다.');
  } else {
    for (const axis of AXES) {
      const meta = axes[axis];
      if (!isRecord(meta)) {
        errors.push(`axes.${axis}: 정의가 없습니다.`);
        continue;
      }
      for (const key of ['highLabel', 'lowLabel'] as const) {
        if (!isNonEmptyString(meta[key])) {
          errors.push(`axes.${axis}.${key}: 라벨이 필요합니다.`);
        } else if (textLength(meta[key] as string) > rules.axisLabelMax) {
          errors.push(`axes.${axis}.${key}: 라벨은 ${rules.axisLabelMax}자 이하여야 합니다.`);
        }
      }
      for (const key of ['highChar', 'lowChar'] as const) {
        if (typeof meta[key] !== 'string' || !/^[A-Z]$/.test(meta[key] as string)) {
          errors.push(`axes.${axis}.${key}: 알파벳 대문자 한 글자여야 합니다.`);
        }
      }
      if (isNonEmptyString(meta.highChar) && isNonEmptyString(meta.lowChar)) {
        const high = meta.highChar as string;
        const low = meta.lowChar as string;
        if (high === low) errors.push(`axes.${axis}: 두 코드 문자가 같습니다.`);
        axisChars[axis] = { high, low };
      }
    }
  }

  // 문항
  const questions = pack.questions;
  if (!Array.isArray(questions)) {
    errors.push('questions: 문항 배열이 필요합니다.');
  } else {
    if (questions.length !== 9) errors.push('questions: 문항은 정확히 9개여야 합니다.');
    const perAxis: Record<Axis, { positive: number; reverse: number }> = {
      morning: { positive: 0, reverse: 0 },
      planner: { positive: 0, reverse: 0 },
      together: { positive: 0, reverse: 0 },
    };
    const seenTexts = new Set<string>();
    const seenEasyTexts = new Set<string>();
    questions.forEach((question, index) => {
      const path = `questions[${index}]`;
      if (!isRecord(question)) {
        errors.push(`${path}: 객체여야 합니다.`);
        return;
      }
      if (question.id !== QUESTION_IDS[index]) {
        errors.push(`${path}.id: "${QUESTION_IDS[index]}"여야 합니다.`);
      }
      if (!AXES.includes(question.axis as Axis)) {
        errors.push(`${path}.axis: morning/planner/together 중 하나여야 합니다.`);
      }
      if (!DIRECTIONS.includes(question.direction as (typeof DIRECTIONS)[number])) {
        errors.push(`${path}.direction: positive/reverse 중 하나여야 합니다.`);
      }
      checkText(
        errors,
        `${path}.text`,
        question.text,
        lengths.question[0],
        lengths.question[1],
        rules,
      );
      const normalized =
        typeof question.text === 'string' ? question.text.replace(/\s+/g, ' ').trim() : '';
      if (typeof question.text === 'string') {
        if (seenTexts.has(normalized)) errors.push(`${path}.text: 문항이 중복되었습니다.`);
        seenTexts.add(normalized);
        if (/[?？]$/.test(normalized)) {
          errors.push(`${path}.text: 문항은 질문형보다 평서문으로 씁니다.`);
        }
      }
      // 쉬운 말 문항: 원문과 다른 더 쉬운 평서문이어야 한다.
      checkText(
        errors,
        `${path}.easyText`,
        question.easyText,
        lengths.easyText[0],
        lengths.easyText[1],
        rules,
      );
      if (typeof question.easyText === 'string') {
        const normalizedEasy = question.easyText.replace(/\s+/g, ' ').trim();
        if (normalizedEasy === normalized) {
          errors.push(`${path}.easyText: 원문과 다른 쉬운 말로 써 주세요.`);
        }
        if (seenEasyTexts.has(normalizedEasy)) {
          errors.push(`${path}.easyText: 쉬운 말 문항이 중복되었습니다.`);
        }
        seenEasyTexts.add(normalizedEasy);
        if (/[?？]$/.test(normalizedEasy)) {
          errors.push(`${path}.easyText: 문항은 질문형보다 평서문으로 씁니다.`);
        }
        if (!rules.sentenceEnding.test(normalizedEasy)) {
          errors.push(`${path}.easyText: 문장을 맺음말로 끝내 주세요.`);
        }
      }
      if (
        AXES.includes(question.axis as Axis) &&
        (question.direction === 'positive' || question.direction === 'reverse')
      ) {
        perAxis[question.axis as Axis][question.direction] += 1;
      }
    });
    for (const axis of AXES) {
      const counts = perAxis[axis];
      if (counts.positive !== 2 || counts.reverse !== 1) {
        errors.push(
          `questions: ${axis} 축은 정문항 2개, 역문항 1개여야 합니다. (현재 정 ${counts.positive}, 역 ${counts.reverse})`,
        );
      }
    }
  }

  // 유형
  const types = pack.types;
  if (!Array.isArray(types)) {
    errors.push('types: 유형 배열이 필요합니다.');
  } else {
    if (types.length !== 8) errors.push('types: 유형은 정확히 8개여야 합니다.');
    const seenCodes = new Set<string>();
    const expectedCodes = new Set<string>();
    for (const time of [axisChars.morning.high, axisChars.morning.low]) {
      for (const plan of [axisChars.planner.high, axisChars.planner.low]) {
        for (const env of [axisChars.together.high, axisChars.together.low]) {
          if (time && plan && env) expectedCodes.add(`${time}${plan}${env}`);
        }
      }
    }

    types.forEach((type, index) => {
      const path = `types[${index}]`;
      if (!isRecord(type)) {
        errors.push(`${path}: 객체여야 합니다.`);
        return;
      }
      if (typeof type.code !== 'string' || !/^[A-Z]{3}$/.test(type.code)) {
        errors.push(`${path}.code: 세 글자 대문자 코드여야 합니다.`);
      } else {
        if (seenCodes.has(type.code))
          errors.push(`${path}.code: 코드가 중복되었습니다. (${type.code})`);
        seenCodes.add(type.code);
        if (expectedCodes.size > 0 && !expectedCodes.has(type.code)) {
          errors.push(`${path}.code: 축 조합으로 만들 수 없는 코드입니다. (${type.code})`);
        }
      }

      checkText(errors, `${path}.name`, type.name, lengths.name[0], lengths.name[1], rules);
      checkText(errors, `${path}.alias`, type.alias, lengths.alias[0], lengths.alias[1], rules);
      checkText(
        errors,
        `${path}.description`,
        type.description,
        lengths.description[0],
        lengths.description[1],
        rules,
      );

      if (typeof type.description === 'string') {
        const sentences = countSentences(type.description);
        if (sentences < 2 || sentences > 3) {
          errors.push(`${path}.description: 2~3문장이어야 합니다. (현재 ${sentences}문장)`);
        }
        if (EMOTION_OR_JUDGEMENT_PATTERN.test(type.description)) {
          errors.push(`${path}.description: 진단·평가 표현이 들어 있습니다.`);
        }
      }

      const checkList = (
        container: Record<string, unknown>,
        basePath: string,
        key: 'strengths' | 'watchOuts' | 'tips',
        expected: number,
        min: number,
        max: number,
      ) => {
        const list = container[key];
        if (!Array.isArray(list)) {
          errors.push(`${basePath}.${key}: 배열이어야 합니다.`);
          return;
        }
        if (list.length !== expected) {
          errors.push(`${basePath}.${key}: ${expected}개여야 합니다. (현재 ${list.length}개)`);
        }
        list.forEach((item, itemIndex) => {
          checkText(errors, `${basePath}.${key}[${itemIndex}]`, item, min, max, rules);
          if (typeof item === 'string' && !rules.sentenceEnding.test(item.trim())) {
            errors.push(`${basePath}.${key}[${itemIndex}]: 문장을 맺음말로 끝내 주세요.`);
          }
        });
      };
      checkList(type, path, 'strengths', 3, lengths.strengths[0], lengths.strengths[1]);
      checkList(type, path, 'watchOuts', 2, lengths.watchOuts[0], lengths.watchOuts[1]);
      checkList(type, path, 'tips', 3, lengths.tips[0], lengths.tips[1]);

      checkText(
        errors,
        `${path}.todayExperiment`,
        type.todayExperiment,
        lengths.todayExperiment[0],
        lengths.todayExperiment[1],
        rules,
      );
      checkText(
        errors,
        `${path}.togetherTip`,
        type.togetherTip,
        lengths.togetherTip[0],
        lengths.togetherTip[1],
        rules,
      );

      if (typeof type.themeColor !== 'string' || !/^[a-z][a-z0-9-]*$/.test(type.themeColor)) {
        errors.push(`${path}.themeColor: CSS 색상 토큰 이름이어야 합니다.`);
      }

      // 중·고등 말투: 기본 문구와 같은 규칙으로 검사한다.
      if (!isRecord(type.senior)) {
        errors.push(`${path}.senior: 중·고등 말투 객체가 필요합니다.`);
      } else {
        const seniorPath = `${path}.senior`;
        const senior = type.senior;
        checkText(
          errors,
          `${seniorPath}.description`,
          senior.description,
          lengths.description[0],
          lengths.description[1],
          rules,
        );
        if (typeof senior.description === 'string') {
          const sentences = countSentences(senior.description);
          if (sentences < 2 || sentences > 3) {
            errors.push(`${seniorPath}.description: 2~3문장이어야 합니다. (현재 ${sentences}문장)`);
          }
          if (EMOTION_OR_JUDGEMENT_PATTERN.test(senior.description)) {
            errors.push(`${seniorPath}.description: 진단·평가 표현이 들어 있습니다.`);
          }
        }
        checkList(senior, seniorPath, 'tips', 3, lengths.tips[0], lengths.tips[1]);
        checkText(
          errors,
          `${seniorPath}.todayExperiment`,
          senior.todayExperiment,
          lengths.todayExperiment[0],
          lengths.todayExperiment[1],
          rules,
        );
        checkText(
          errors,
          `${seniorPath}.togetherTip`,
          senior.togetherTip,
          lengths.togetherTip[0],
          lengths.togetherTip[1],
          rules,
        );
      }
    });

    if (seenCodes.size === 8) {
      for (const code of TYPE_CODES) {
        if (!seenCodes.has(code)) errors.push(`types: 유형 코드 ${code}가 없습니다.`);
      }
    }
    if (expectedCodes.size > 0) {
      for (const code of expectedCodes) {
        if (!seenCodes.has(code)) errors.push(`types: 조합 ${code}에 해당하는 유형이 없습니다.`);
      }
    }
  }

  return errors;
}

function loadContentPack(raw: unknown, locale: Locale): ContentPack {
  const errors = validateContentPack(raw, locale);
  if (errors.length > 0) {
    throw new Error(`콘텐츠팩 검증 실패:\n- ${errors.join('\n- ')}`);
  }
  return raw as ContentPack;
}

function buildTypeMap(pack: ContentPack): Map<TypeCode, CharacterType> {
  return new Map<TypeCode, CharacterType>(pack.types.map((type) => [type.code, type]));
}

/** 언어별 기본 콘텐츠팩(앱에 포함된 원본). 학급 맞춤 문항을 되돌릴 때 기준이 된다. */
export const defaultContentPacks: Record<Locale, ContentPack> = {
  ko: loadContentPack(rawContent, 'ko'),
  en: loadContentPack(rawContentEn, 'en'),
};

/** 한국어 기본 콘텐츠팩 (기존 코드·테스트 호환용) */
export const defaultContentPack: ContentPack = defaultContentPacks.ko;

/** 현재 활성 콘텐츠팩. 언어 설정 또는 학급 맞춤 문항에 따라 바뀐다. */
export let contentPack: ContentPack = defaultContentPack;
let typeMap = buildTypeMap(contentPack);
let activeContentLocale: Locale = DEFAULT_LOCALE;

export type ApplyContentResult = { ok: true } | { ok: false; errors: string[] };

/** 현재 언어의 기본 콘텐츠팩으로 바꾼다. (학급 맞춤 문항은 별도로 적용) */
export function setContentLocale(locale: Locale): void {
  activeContentLocale = locale;
  contentPack = defaultContentPacks[locale] ?? defaultContentPacks[DEFAULT_LOCALE];
  typeMap = buildTypeMap(contentPack);
}

/** 검증을 통과한 콘텐츠팩을 활성 팩으로 적용한다. 실패하면 기존 팩을 유지한다. */
export function applyContentPack(
  pack: unknown,
  locale: Locale = activeContentLocale,
): ApplyContentResult {
  const errors = validateContentPack(pack, locale);
  if (errors.length > 0) return { ok: false, errors };
  contentPack = pack as ContentPack;
  typeMap = buildTypeMap(contentPack);
  return { ok: true };
}

/** 활성 콘텐츠팩을 현재 언어의 기본 팩으로 되돌린다. */
export function resetContentPack(): void {
  contentPack = defaultContentPacks[activeContentLocale] ?? defaultContentPacks[DEFAULT_LOCALE];
  typeMap = buildTypeMap(contentPack);
}

/** 이 기기에 학급 맞춤 콘텐츠가 적용되어 있는지. */
export function isUsingCustomContent(): boolean {
  return contentPack !== defaultContentPacks.ko && contentPack !== defaultContentPacks.en;
}

export function isTypeCode(value: unknown): value is TypeCode {
  return typeof value === 'string' && TYPE_CODES.includes(value as TypeCode);
}

export function getType(code: TypeCode): CharacterType {
  const type = typeMap.get(code);
  if (!type) throw new Error(`알 수 없는 유형 코드입니다: ${code}`);
  return type;
}

export function getTypeOrNull(code: unknown): CharacterType | null {
  if (!isTypeCode(code)) return null;
  return typeMap.get(code) ?? null;
}

export function getQuestion(id: string) {
  return contentPack.questions.find((question) => question.id === id) ?? null;
}

export function getTypes(): CharacterType[] {
  return contentPack.types;
}

/** 말투(기본/중·고등)에 맞는 설명·팁·실험 문구를 돌려준다. 이름·강점·주의점은 공통이다. */
export type TypeCopy = Omit<CharacterType, 'senior'>;

export function getTypeCopy(type: CharacterType, tone: Tone): TypeCopy {
  const { senior, ...base } = type;
  if (tone !== 'senior') return base;
  return {
    ...base,
    description: senior.description,
    tips: senior.tips,
    todayExperiment: senior.todayExperiment,
    togetherTip: senior.togetherTip,
  };
}

export function getTypeCopyByCode(code: TypeCode, tone: Tone): TypeCopy {
  return getTypeCopy(getType(code), tone);
}

/** 축 코드 조합으로 도달 가능한 8개 유형 코드 (MPS, MPT, ...) */
export function getReachableTypeCodes(pack: ContentPack = contentPack): TypeCode[] {
  const codes: TypeCode[] = [];
  const { morning, planner, together } = pack.axes;
  for (const m of [morning.highChar, morning.lowChar]) {
    for (const p of [planner.highChar, planner.lowChar]) {
      for (const t of [together.highChar, together.lowChar]) {
        codes.push(`${m}${p}${t}` as TypeCode);
      }
    }
  }
  return codes;
}
