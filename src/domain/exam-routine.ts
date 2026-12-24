import { DEFAULT_LOCALE, LOCALE_PROFILES } from '../i18n';
import { BANNED_WORDS } from './content';
import { TYPE_CODES, type TypeCode } from './types';

export const EXAM_ROUTINE_PHASES = [
  {
    id: 'd3',
    label: '시험 3일 전',
    hint: '가장 어려운 과목부터 조금씩, 계획을 세워요.',
  },
  {
    id: 'd1',
    label: '시험 하루 전',
    hint: '새로운 건 줄이고, 정리와 준비에 집중해요.',
  },
  {
    id: 'day',
    label: '시험 당일',
    hint: '긴장을 낮추고, 내 리듬대로 차분히 풀어요.',
  },
] as const;

export type ExamRoutinePhaseId = (typeof EXAM_ROUTINE_PHASES)[number]['id'];

export interface ExamRoutine {
  code: TypeCode;
  d3: [string, string, string];
  d1: [string, string, string];
  day: [string, string, string];
}

export const EXAM_ROUTINE_ITEM_MIN = 10;
export const EXAM_ROUTINE_ITEM_MAX = 70;
const SENTENCE_ENDING = LOCALE_PROFILES[DEFAULT_LOCALE].sentenceEnding;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** 시험 기간 루틴 콘텐츠 검증: 8유형 모두, 단계마다 3개, 길이·맺음말·금칙어 규칙. */
export function validateExamRoutines(value: unknown): string[] {
  const errors: string[] = [];
  if (!isRecord(value)) return ['exam-routine: 유형별 루틴 객체가 필요합니다.'];
  for (const code of TYPE_CODES) {
    const routine = value[code];
    if (!isRecord(routine)) {
      errors.push(`exam-routine.${code}: 루틴이 없습니다.`);
      continue;
    }
    if (routine.code !== code) {
      errors.push(`exam-routine.${code}.code: "${code}"여야 합니다.`);
    }
    for (const phase of EXAM_ROUTINE_PHASES) {
      const items = routine[phase.id];
      if (!Array.isArray(items) || items.length !== 3) {
        errors.push(`exam-routine.${code}.${phase.id}: 3개 항목이어야 합니다.`);
        continue;
      }
      items.forEach((item, index) => {
        const path = `exam-routine.${code}.${phase.id}[${index}]`;
        if (typeof item !== 'string' || !item.trim()) {
          errors.push(`${path}: 비어 있지 않은 문자열이어야 합니다.`);
          return;
        }
        const length = [...item.trim()].length;
        if (length < EXAM_ROUTINE_ITEM_MIN || length > EXAM_ROUTINE_ITEM_MAX) {
          errors.push(
            `${path}: 길이는 ${EXAM_ROUTINE_ITEM_MIN}~${EXAM_ROUTINE_ITEM_MAX}자여야 합니다.`,
          );
        }
        if (/[\r\n]/.test(item)) errors.push(`${path}: 줄바꿈을 넣을 수 없습니다.`);
        if (!SENTENCE_ENDING.test(item.trim())) {
          errors.push(`${path}: 문장을 맺음말로 끝내 주세요.`);
        }
        for (const word of BANNED_WORDS) {
          if (item.includes(word)) errors.push(`${path}: 금칙어 "${word}"가 포함되어 있습니다.`);
        }
      });
    }
  }
  return errors;
}
