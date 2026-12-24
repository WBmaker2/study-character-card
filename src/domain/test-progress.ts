import { isAnswerValue, type TestAnswers } from './scoring';
import { QUESTION_IDS } from './types';

export const MAX_TEST_INDEX = QUESTION_IDS.length - 1;

/** 테스트 도중 새로고침·탭 복귀에 대비해 sessionStorage에만 잠시 두는 진행 중 답변. */
export interface TestProgress {
  answers: TestAnswers;
  index: number;
  updatedAt: number;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** 아직 답하지 않은 첫 문항의 위치. 모두 답했으면 문항 수(9)를 돌려준다. */
export function firstUnansweredIndex(answers: TestAnswers): number {
  for (let index = 0; index < QUESTION_IDS.length; index += 1) {
    if (answers[QUESTION_IDS[index]] === undefined) return index;
  }
  return QUESTION_IDS.length;
}

/**
 * 저장된 진행 초안을 안전하게 정리한다.
 * - q1~q9의 0~3 정수 응답만 남긴다.
 * - 답이 하나도 없거나 9문항을 모두 답한 초안은 필요 없으므로 null.
 * - index는 0~8 정수로 맞추고, 답하지 않은 문항을 건너뛸 수는 없으므로 첫 미응답 문항을 넘지 않게 보정한다.
 */
export function normalizeTestProgress(
  value: unknown,
  fallbackNow: number = Date.now(),
): TestProgress | null {
  if (!isRecord(value) || !isRecord(value.answers)) return null;
  const answers: TestAnswers = {};
  for (const id of QUESTION_IDS) {
    const answer = value.answers[id];
    if (isAnswerValue(answer)) answers[id] = answer;
  }
  if (Object.keys(answers).length === 0) return null;
  const firstUnanswered = firstUnansweredIndex(answers);
  if (firstUnanswered >= QUESTION_IDS.length) return null;

  const rawIndex = value.index;
  let index =
    typeof rawIndex === 'number' && Number.isInteger(rawIndex)
      ? Math.max(0, Math.min(MAX_TEST_INDEX, rawIndex))
      : 0;
  if (index > firstUnanswered) index = firstUnanswered;

  const updatedAt =
    typeof value.updatedAt === 'number' && Number.isFinite(value.updatedAt) && value.updatedAt > 0
      ? value.updatedAt
      : fallbackNow;
  return { answers, index, updatedAt };
}
