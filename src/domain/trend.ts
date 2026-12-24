import { contentPack } from './content';
import { AXIS_ORDER, readAxis } from './scoring';
import type { Axis, ContentPack, TestResult } from './types';

export interface TrendPoint {
  answeredAt: number;
  /** 왼쪽(아침·계획·함께) 기준 원점수 0~9 */
  score: number;
  /** 가까운 쪽에서 센 점수 */
  leaningScore: number;
  leaningLabel: string;
  text: string;
}

export interface AxisTrend {
  axis: Axis;
  highLabel: string;
  lowLabel: string;
  points: TrendPoint[];
}

/**
 * 최근 결과들의 3축 점수 변화를 오래된 순서로 만든다.
 * 현재 콘텐츠 버전의 결과만 사용하고, 점이 2개 미만이면 null.
 */
export function buildScoreTrend(
  results: readonly TestResult[],
  pack: ContentPack = contentPack,
): AxisTrend[] | null {
  const knownCodes = new Set(pack.types.map((type) => type.code));
  const valid = results
    .filter((result) => result.contentVersion === pack.version && knownCodes.has(result.typeCode))
    .sort((a, b) => a.answeredAt - b.answeredAt)
    .slice(-5);
  if (valid.length < 2) return null;

  return AXIS_ORDER.map((axis) => ({
    axis,
    highLabel: pack.axes[axis].highLabel,
    lowLabel: pack.axes[axis].lowLabel,
    points: valid.map((result) => {
      const reading = readAxis(axis, result.scores[axis], pack);
      return {
        answeredAt: result.answeredAt,
        score: reading.score,
        leaningScore: reading.leaningScore,
        leaningLabel: reading.leaningLabel,
        text: reading.text,
      };
    }),
  }));
}
