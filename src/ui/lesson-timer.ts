import { LESSON_FLOWS } from '../data/teacher-content';
import { buildTimerPlan, formatClock, type TimerPlan } from '../domain/lesson-timer';
import { announce, escapeHtml, query } from './dom';
import { icon } from './icons';

export type LessonTimerFlowId = 'short' | 'full';

function flowPlan(id: LessonTimerFlowId): TimerPlan {
  const flow = LESSON_FLOWS.find((item) => item.id === id) ?? LESSON_FLOWS[0];
  return buildTimerPlan(flow);
}

/**
 * 수업 타이머 대화상자.
 * 20~30분/40분 수업 흐름을 단계별 남은 시간(mm:ss)으로 진행하고, 시간이 끝나면 다음 단계로 넘어간다.
 * 타이머 상태는 화면에서만 쓰며 저장하지 않는다.
 */
export function openLessonTimerDialog(initialFlowId: LessonTimerFlowId = 'short'): void {
  if (document.querySelector('dialog.timer-modal[open]')) return;

  const plans: Record<LessonTimerFlowId, TimerPlan> = {
    short: flowPlan('short'),
    full: flowPlan('full'),
  };

  let flowId: LessonTimerFlowId = initialFlowId;
  let stepIndex = 0;
  let remaining = plans[flowId].steps[0]?.seconds ?? 0;
  let running = true;
  let finished = false;
  let deadline = Date.now() + remaining * 1000;
  let ticker: number | null = null;

  const dialog = document.createElement('dialog');
  dialog.className = 'modal timer-modal';
  dialog.setAttribute('aria-labelledby', 'lesson-timer-title');

  dialog.innerHTML = `<div class="modal-card timer-card">
    <div class="modal-head">
      <div>
        <p class="modal-kicker">교사용 · 수업 흐름</p>
        <h2 class="modal-title" id="lesson-timer-title">수업 타이머</h2>
      </div>
      <button type="button" class="icon-close-btn" data-action="close" aria-label="수업 타이머 닫기">${icon('x')}</button>
    </div>

    <div class="segmented timer-flow-switch" role="radiogroup" aria-label="수업 흐름 고르기">
      <label class="segmented-option">
        <input type="radio" name="timer-flow" value="short" data-testid="timer-flow-short" ${initialFlowId === 'short' ? 'checked' : ''} />
        <span>20~30분 수업</span>
      </label>
      <label class="segmented-option">
        <input type="radio" name="timer-flow" value="full" data-testid="timer-flow-full" ${initialFlowId === 'full' ? 'checked' : ''} />
        <span>40분 수업</span>
      </label>
    </div>

    <div class="timer-body" data-timer-body></div>

    <div class="modal-actions timer-actions">
      <button type="button" class="btn btn-secondary" id="timer-restart" data-testid="timer-restart">${icon('refresh')}<span>처음부터</span></button>
      <button type="button" class="btn btn-secondary" id="timer-next" data-testid="timer-next">${icon('arrowRight')}<span>다음 단계</span></button>
      <button type="button" class="btn btn-primary" id="timer-toggle" data-testid="timer-toggle"><span class="timer-toggle-icon">${icon('pause')}</span><span data-toggle-label>일시정지</span></button>
    </div>
    <p class="timer-note">타이머는 이 화면에서만 동작하고 저장되지 않아요. 시간이 끝나면 다음 단계로 넘어가요.</p>
  </div>`;

  const bodyEl = query<HTMLElement>(dialog, '[data-timer-body]');
  const toggleBtn = query<HTMLButtonElement>(dialog, '#timer-toggle');
  const toggleIcon = query<HTMLElement>(dialog, '.timer-toggle-icon');
  const toggleLabel = query<HTMLElement>(dialog, '[data-toggle-label]');
  const nextBtn = query<HTMLButtonElement>(dialog, '#timer-next');
  const restartBtn = query<HTMLButtonElement>(dialog, '#timer-restart');

  const currentPlan = () => plans[flowId];

  const updateClockUi = () => {
    const step = currentPlan().steps[stepIndex];
    const clockEl = bodyEl.querySelector<HTMLElement>('[data-testid="timer-clock"]');
    if (clockEl) clockEl.textContent = formatClock(remaining);
    const fillEl = bodyEl.querySelector<HTMLElement>('[data-timer-fill]');
    if (fillEl) {
      const ratio = step && step.seconds > 0 ? remaining / step.seconds : 0;
      fillEl.style.width = `${Math.max(0, Math.min(100, ratio * 100))}%`;
    }
  };

  const syncControls = () => {
    toggleBtn.disabled = finished;
    nextBtn.disabled = finished;
    toggleBtn.setAttribute('aria-pressed', String(!running && !finished));
    toggleIcon.innerHTML = icon(running && !finished ? 'pause' : 'play');
    toggleLabel.textContent = finished ? '마침' : running ? '일시정지' : '계속';
    dialog.querySelectorAll<HTMLInputElement>('input[name="timer-flow"]').forEach((input) => {
      input.checked = input.value === flowId;
    });
  };

  const renderBody = () => {
    const plan = currentPlan();
    const step = plan.steps[stepIndex];
    if (!step) return;
    const totalMinutes = Math.round(plan.totalSeconds / 60);
    const dots = plan.steps
      .map((_, index) => {
        const state = index < stepIndex ? 'is-done' : index === stepIndex ? 'is-current' : '';
        return `<span class="timer-dot ${state}"></span>`;
      })
      .join('');
    bodyEl.innerHTML = `
      <p class="timer-step-count">${flowId === 'short' ? '20~30분 수업' : '40분 수업'} · ${stepIndex + 1} / ${plan.steps.length} 단계 · 전체 ${totalMinutes}분</p>
      <div class="timer-dots" aria-hidden="true">${dots}</div>
      <h3 class="timer-step-title" data-testid="timer-step-title">${escapeHtml(step.title)}</h3>
      <p class="timer-step-detail">${escapeHtml(step.detail)}</p>
      <p class="timer-clock" data-testid="timer-clock" role="timer" aria-label="남은 시간">${formatClock(remaining)}</p>
      <div class="timer-track" aria-hidden="true"><span class="timer-fill" data-timer-fill></span></div>
      <p class="timer-step-budget">이 단계 ${escapeHtml(step.timeLabel)}${finished ? ' · 수업 흐름을 모두 마쳤어요' : ''}</p>
    `;
    updateClockUi();
  };

  const stopTicker = () => {
    if (ticker !== null) {
      window.clearInterval(ticker);
      ticker = null;
    }
  };

  const startTicker = () => {
    stopTicker();
    if (!running || finished) return;
    ticker = window.setInterval(tick, 250);
  };

  const advance = (auto: boolean) => {
    const plan = currentPlan();
    if (stepIndex < plan.steps.length - 1) {
      stepIndex += 1;
      remaining = plan.steps[stepIndex].seconds;
      deadline = Date.now() + remaining * 1000;
      renderBody();
      announce(
        `${auto ? '시간이 되어 ' : ''}다음 단계로 넘어가요. ${plan.steps[stepIndex].title}, ${plan.steps[stepIndex].timeLabel}이에요.`,
      );
      return;
    }
    remaining = 0;
    finished = true;
    running = false;
    stopTicker();
    renderBody();
    syncControls();
    announce('수업 흐름을 모두 마쳤어요.');
  };

  function tick() {
    if (!running || finished) return;
    const next = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
    remaining = next;
    updateClockUi();
    if (next <= 0) advance(true);
  }

  const restart = () => {
    stepIndex = 0;
    finished = false;
    running = true;
    remaining = currentPlan().steps[0]?.seconds ?? 0;
    deadline = Date.now() + remaining * 1000;
    renderBody();
    syncControls();
    startTicker();
  };

  const togglePause = () => {
    if (finished) return;
    if (running) {
      remaining = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
      running = false;
      stopTicker();
      updateClockUi();
      syncControls();
      return;
    }
    running = true;
    deadline = Date.now() + remaining * 1000;
    syncControls();
    startTicker();
  };

  dialog.addEventListener('click', (event) => {
    const target = event.target;
    if (target === dialog) {
      dialog.close();
      return;
    }
    if (target instanceof Element && target.closest('[data-action="close"]')) dialog.close();
  });

  dialog.addEventListener('change', (event) => {
    const target = event.target;
    if (!(target instanceof HTMLInputElement) || target.name !== 'timer-flow') return;
    if (target.value !== 'short' && target.value !== 'full') return;
    flowId = target.value;
    restart();
    announce(
      `${flowId === 'short' ? '20~30분 수업' : '40분 수업'} 타이머를 처음부터 시작해요. ${currentPlan().steps[0]?.title ?? ''}`,
    );
  });

  toggleBtn.addEventListener('click', togglePause);
  nextBtn.addEventListener('click', () => advance(false));
  restartBtn.addEventListener('click', () => {
    restart();
    announce('타이머를 처음부터 다시 시작해요.');
  });

  dialog.addEventListener('close', () => {
    stopTicker();
    dialog.remove();
  });

  renderBody();
  syncControls();
  startTicker();

  document.body.appendChild(dialog);
  dialog.showModal();
  updateClockUi();
  announce(
    `수업 타이머를 시작해요. ${flowId === 'short' ? '20~30분 수업' : '40분 수업'}, 첫 단계는 ${currentPlan().steps[0]?.title ?? ''}이에요.`,
  );
  dialog.querySelector<HTMLButtonElement>('.icon-close-btn')?.focus();
}
