import { t } from '../i18n';
import { contentPack, getTypeOrNull } from './content';
import { AXIS_ORDER } from './scoring';
import type { Axis, AxisScores, TestResult } from './types';

export interface AxisComparison {
  axis: Axis;
  highLabel: string;
  lowLabel: string;
  /** 왼쪽(아침·계획·함께) 성향 기준 원점수 */
  previous: number;
  /** 왼쪽(아침·계획·함께) 성향 기준 원점수 */
  current: number;
  delta: number;
  /** "그대로", "+3 · 계획 쪽", "-2 · 즉흥 쪽" */
  deltaLabel: string;
}

export interface ResultComparison {
  previous: TestResult;
  current: TestResult;
  axes: AxisComparison[];
  previousTypeCode: string;
  previousTypeName: string;
  currentTypeCode: string;
  currentTypeName: string;
  typeChanged: boolean;
}

/** current보다 먼저 만든 결과 중 가장 최근 결과를 고른다. */
export function findPreviousResult(
  current: Pick<TestResult, 'answeredAt'>,
  results: readonly TestResult[],
): TestResult | null {
  const candidates = results
    .filter((item) => item.answeredAt < current.answeredAt)
    .sort((a, b) => b.answeredAt - a.answeredAt);
  return candidates[0] ?? null;
}

export function describeDelta(axis: Axis, delta: number): string {
  if (delta === 0) return t('그대로', 'Same');
  const meta = contentPack.axes[axis];
  if (delta > 0) {
    return t(`+${delta} · ${meta.highLabel} 쪽`, `+${delta} · ${meta.highLabel} side`);
  }
  return t(`${delta} · ${meta.lowLabel} 쪽`, `${delta} · ${meta.lowLabel} side`);
}

/**
 * 두 결과의 3축 원점수(아침·계획·함께 기준 0~9)를 비교한다.
 * 점수 변화는 성장·퇴보가 아니라 그날의 상황 차이일 수 있다는 전제로만 사용한다.
 */
export function compareResults(previous: TestResult, current: TestResult): ResultComparison {
  const axes = AXIS_ORDER.map((axis): AxisComparison => {
    const meta = contentPack.axes[axis];
    const before = (previous.scores as AxisScores)[axis];
    const after = (current.scores as AxisScores)[axis];
    const delta = after - before;
    return {
      axis,
      highLabel: meta.highLabel,
      lowLabel: meta.lowLabel,
      previous: before,
      current: after,
      delta,
      deltaLabel: describeDelta(axis, delta),
    };
  });
  return {
    previous,
    current,
    axes,
    previousTypeCode: previous.typeCode,
    previousTypeName: getTypeOrNull(previous.typeCode)?.name ?? previous.typeCode,
    currentTypeCode: current.typeCode,
    currentTypeName: getTypeOrNull(current.typeCode)?.name ?? current.typeCode,
    typeChanged: previous.typeCode !== current.typeCode,
  };
}
