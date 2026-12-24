export interface TimerFlowInput {
  id: string;
  label: string;
  steps: readonly { time: string; title: string; detail: string }[];
}

export interface TimerStep {
  title: string;
  detail: string;
  timeLabel: string;
  seconds: number;
}

export interface TimerPlan {
  id: string;
  label: string;
  totalSeconds: number;
  steps: TimerStep[];
}

/** "5분" 같은 단계 시간 라벨을 초로 바꾼다. 읽지 못하면 0. */
export function parseStepMinutes(timeLabel: string): number {
  const match = /(\d+)\s*분/.exec(timeLabel);
  return match ? Number(match[1]) * 60 : 0;
}

export function buildTimerPlan(flow: TimerFlowInput): TimerPlan {
  const steps: TimerStep[] = flow.steps.map((step) => ({
    title: step.title,
    detail: step.detail,
    timeLabel: step.time,
    seconds: parseStepMinutes(step.time),
  }));
  return {
    id: flow.id,
    label: flow.label,
    steps,
    totalSeconds: steps.reduce((sum, step) => sum + step.seconds, 0),
  };
}

/** 남은 초를 mm:ss로. 음수는 00:00. 1시간 이상이면 60분을 넘겨 mm이 그대로 늘어난다. */
export function formatClock(totalSeconds: number): string {
  const clamped = Math.max(0, Math.floor(totalSeconds));
  const minutes = Math.floor(clamped / 60);
  const seconds = clamped % 60;
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}
