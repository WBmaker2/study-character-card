import { t } from '../i18n';
import {
  ANSWER_VALUES,
  type AnswerValue,
  AXES,
  type Axis,
  type AxisScores,
  type ContentPack,
  type Direction,
  type QuestionId,
  type TestResult,
  type TypeCode,
} from './types';

export const AXIS_ORDER: readonly Axis[] = AXES;
export const THRESHOLD = 5; // 5~9: 앞쪽 성향, 0~4: 뒤쪽 성향
export const MAX_AXIS_SCORE = 9;

export type TestAnswers = Partial<Record<QuestionId, AnswerValue>>;

export function isAnswerValue(value: unknown): value is AnswerValue {
  return typeof value === 'number' && (ANSWER_VALUES as readonly number[]).includes(value);
}

/**
 * 문항 방향에 따라 0~3 응답을 점수로 바꾼다.
 * 역문항은 3 - v로 뒤집는다. (0↔3, 1↔2)
 */
export function itemScore(direction: Direction, answer: AnswerValue): number {
  if (direction !== 'positive' && direction !== 'reverse') {
    throw new Error(`알 수 없는 문항 방향입니다: ${String(direction)}`);
  }
  if (!isAnswerValue(answer)) {
    throw new Error(`응답은 0, 1, 2, 3 중 하나여야 합니다: ${String(answer)}`);
  }
  return direction === 'positive' ? answer : 3 - answer;
}

/**
 * 9문항 응답을 3축 점수(0~9)와 유형 코드로 계산한다.
 * 순수 함수이며, 문항이 빠졌거나 응답값이 잘못되면 결과를 만들지 않고 오류를 던진다.
 */
export function scoreTest(
  answers: TestAnswers,
  pack: ContentPack,
  now: number = Date.now(),
): TestResult {
  const scores: AxisScores = { morning: 0, planner: 0, together: 0 };

  for (const question of pack.questions) {
    const answer = answers[question.id];
    if (answer === undefined) {
      throw new Error(`문항 ${question.id}의 응답이 없습니다.`);
    }
    if (!isAnswerValue(answer)) {
      throw new Error(`문항 ${question.id}의 응답이 올바르지 않습니다: ${String(answer)}`);
    }
    scores[question.axis] += itemScore(question.direction, answer);
  }

  const typeCode = [
    scores.morning >= THRESHOLD ? pack.axes.morning.highChar : pack.axes.morning.lowChar,
    scores.planner >= THRESHOLD ? pack.axes.planner.highChar : pack.axes.planner.lowChar,
    scores.together >= THRESHOLD ? pack.axes.together.highChar : pack.axes.together.lowChar,
  ].join('') as TypeCode;

  return {
    typeCode,
    scores,
    answeredAt: now,
    contentVersion: pack.version,
  };
}

export interface AxisReading {
  axis: Axis;
  /** 왼쪽(아침·계획·함께) 성향 기준 원점수 0~9. 계산·저장·비교에 쓴다. */
  score: number;
  isHigh: boolean;
  highLabel: string;
  lowLabel: string;
  /** 가까운 쪽 라벨 (아침/저녁 등) */
  leaningLabel: string;
  /** 반대쪽 라벨 */
  otherLabel: string;
  /** 가까운 쪽에서 센 점수. 막대의 가까운 쪽 끝에서 잰 거리와 같다. */
  leaningScore: number;
  /** 반대쪽에서 센 점수 */
  otherScore: number;
  /** 카드 대표 문장. 예: "아침 쪽 6/9", "즉흥 쪽 6/9" */
  text: string;
  /** 양쪽 점수 병기. 예: "아침 6 · 저녁 3", "계획 3 · 즉흥 6" */
  rawText: string;
}

export function readAxis(axis: Axis, score: number, pack: ContentPack): AxisReading {
  if (!Number.isInteger(score) || score < 0 || score > MAX_AXIS_SCORE) {
    throw new Error(`축 점수는 0~9 정수여야 합니다: ${String(score)}`);
  }
  const meta = pack.axes[axis];
  const isHigh = score >= THRESHOLD;
  const leaningLabel = isHigh ? meta.highLabel : meta.lowLabel;
  const otherLabel = isHigh ? meta.lowLabel : meta.highLabel;
  const leaningScore = isHigh ? score : MAX_AXIS_SCORE - score;
  return {
    axis,
    score,
    isHigh,
    highLabel: meta.highLabel,
    lowLabel: meta.lowLabel,
    leaningLabel,
    otherLabel,
    leaningScore,
    otherScore: MAX_AXIS_SCORE - leaningScore,
    text: t(`${leaningLabel} 쪽 ${leaningScore}/9`, `${leaningLabel} side ${leaningScore}/9`),
    rawText: `${meta.highLabel} ${score} · ${meta.lowLabel} ${MAX_AXIS_SCORE - score}`,
  };
}

export function readAllAxes(scores: AxisScores, pack: ContentPack): AxisReading[] {
  return AXIS_ORDER.map((axis) => readAxis(axis, scores[axis], pack));
}

/** 0~9 정수만 나오므로 4.5 동점은 존재하지 않는다. */
export function isTieImpossible(score: number): boolean {
  return Number.isInteger(score);
}
