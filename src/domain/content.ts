import rawContent from '../data/content.json';
import { DEFAULT_LOCALE, LOCALE_PROFILES } from '../i18n';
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

const SENTENCE_ENDING = LOCALE_PROFILES[DEFAULT_LOCALE].sentenceEnding;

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

const MIN_QUESTION_LENGTH = 12;
const MAX_QUESTION_LENGTH = 45;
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

function hasBannedWord(value: string): string | null {
  const compact = value.replace(/\s+/g, ' ');
  for (const word of BANNED_WORDS) {
    if (compact.includes(word)) return word;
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
    const banned = hasBannedWord(value);
    if (banned) errors.push(`${path}: 금칙어 "${banned}"가 포함되어 있습니다.`);
  }
}

export function validateContentPack(pack: unknown): string[] {
  const errors: string[] = [];
  if (!isRecord(pack)) return ['콘텐츠팩은 객체여야 합니다.'];

  if (typeof pack.version !== 'number' || !Number.isInteger(pack.version) || pack.version < 1) {
    errors.push('version: 1 이상의 정수여야 합니다.');
  }

  if (!isNonEmptyString(pack.disclaimer)) {
    errors.push('disclaimer: 면책 문구가 필요합니다.');
  } else if (textLength(pack.disclaimer) < 10 || textLength(pack.disclaimer) > 120) {
    errors.push('disclaimer: 길이는 10~120자여야 합니다.');
  } else if (!pack.disclaimer.includes('진단')) {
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
        } else if (textLength(meta[key] as string) > 6) {
          errors.push(`axes.${axis}.${key}: 라벨은 6자 이하여야 합니다.`);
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
      checkText(errors, `${path}.text`, question.text, MIN_QUESTION_LENGTH, MAX_QUESTION_LENGTH);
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
      checkText(errors, `${path}.easyText`, question.easyText, 8, MAX_QUESTION_LENGTH);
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
        if (!SENTENCE_ENDING.test(normalizedEasy)) {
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

      checkText(errors, `${path}.name`, type.name, 2, 16);
      checkText(errors, `${path}.alias`, type.alias, 10, 45);
      checkText(errors, `${path}.description`, type.description, 30, 200);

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
          checkText(errors, `${basePath}.${key}[${itemIndex}]`, item, min, max);
          if (typeof item === 'string' && !SENTENCE_ENDING.test(item.trim())) {
            errors.push(`${basePath}.${key}[${itemIndex}]: 문장을 맺음말로 끝내 주세요.`);
          }
        });
      };
      checkList(type, path, 'strengths', 3, 8, 60);
      checkList(type, path, 'watchOuts', 2, 8, 65);
      checkList(type, path, 'tips', 3, 10, 65);

      checkText(errors, `${path}.todayExperiment`, type.todayExperiment, 10, 60);
      checkText(errors, `${path}.togetherTip`, type.togetherTip, 10, 65);

      if (typeof type.themeColor !== 'string' || !/^[a-z][a-z0-9-]*$/.test(type.themeColor)) {
        errors.push(`${path}.themeColor: CSS 색상 토큰 이름이어야 합니다.`);
      }

      // 중·고등 말투: 기본 문구와 같은 규칙으로 검사한다.
      if (!isRecord(type.senior)) {
        errors.push(`${path}.senior: 중·고등 말투 객체가 필요합니다.`);
      } else {
        const seniorPath = `${path}.senior`;
        const senior = type.senior;
        checkText(errors, `${seniorPath}.description`, senior.description, 30, 200);
        if (typeof senior.description === 'string') {
          const sentences = countSentences(senior.description);
          if (sentences < 2 || sentences > 3) {
            errors.push(`${seniorPath}.description: 2~3문장이어야 합니다. (현재 ${sentences}문장)`);
          }
          if (EMOTION_OR_JUDGEMENT_PATTERN.test(senior.description)) {
            errors.push(`${seniorPath}.description: 진단·평가 표현이 들어 있습니다.`);
          }
        }
        checkList(senior, seniorPath, 'tips', 3, 10, 65);
        checkText(errors, `${seniorPath}.todayExperiment`, senior.todayExperiment, 10, 60);
        checkText(errors, `${seniorPath}.togetherTip`, senior.togetherTip, 10, 65);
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

function loadContentPack(raw: unknown): ContentPack {
  const errors = validateContentPack(raw);
  if (errors.length > 0) {
    throw new Error(`콘텐츠팩 검증 실패:\n- ${errors.join('\n- ')}`);
  }
  return raw as ContentPack;
}

function buildTypeMap(pack: ContentPack): Map<TypeCode, CharacterType> {
  return new Map<TypeCode, CharacterType>(pack.types.map((type) => [type.code, type]));
}

/** 기본 콘텐츠팩(앱에 포함된 원본). 학급 맞춤 문항을 되돌릴 때 기준이 된다. */
export const defaultContentPack: ContentPack = loadContentPack(rawContent);

/** 현재 활성 콘텐츠팩. 교사가 이 기기에서 학급 맞춤 문항을 적용하면 바뀐다. */
export let contentPack: ContentPack = defaultContentPack;
let typeMap = buildTypeMap(contentPack);

export type ApplyContentResult = { ok: true } | { ok: false; errors: string[] };

/** 검증을 통과한 콘텐츠팩을 활성 팩으로 적용한다. 실패하면 기존 팩을 유지한다. */
export function applyContentPack(pack: unknown): ApplyContentResult {
  const errors = validateContentPack(pack);
  if (errors.length > 0) return { ok: false, errors };
  contentPack = pack as ContentPack;
  typeMap = buildTypeMap(contentPack);
  return { ok: true };
}

/** 활성 콘텐츠팩을 기본 팩으로 되돌린다. */
export function resetContentPack(): void {
  contentPack = defaultContentPack;
  typeMap = buildTypeMap(contentPack);
}

/** 이 기기에 학급 맞춤 콘텐츠가 적용되어 있는지. */
export function isUsingCustomContent(): boolean {
  return contentPack !== defaultContentPack;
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
