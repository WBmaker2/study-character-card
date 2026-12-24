import {
  ANONYMOUS_TIPS,
  CONVERSATION_AVOID,
  CONVERSATION_GOOD,
  LESSON_FLOWS,
  QUICK_START_STEPS,
} from '../data/teacher-content';
import { escapeHtml, query } from './dom';
import { icon } from './icons';
import { openLessonTimerDialog } from './lesson-timer';

export interface TeacherGuideCallbacks {
  onOpenPrintMaterials: () => void;
  onStartBoardMode: () => void;
}

/** 교사용 수업 가이드: 30초 안내, 익명 손들기 팁, 20~30분/40분 수업 흐름, 대화 문장. */
export function openTeacherGuideDialog(callbacks: TeacherGuideCallbacks): void {
  const dialog = document.createElement('dialog');
  dialog.className = 'modal guide-modal';
  dialog.setAttribute('aria-labelledby', 'teacher-guide-title');

  const quickSteps = QUICK_START_STEPS.map(
    (step, index) => `<li class="quick-step">
      <span class="quick-step-num" aria-hidden="true">${index + 1}</span>
      <div><strong>${escapeHtml(step.title)}</strong><p>${escapeHtml(step.detail)}</p></div>
    </li>`,
  ).join('');

  const tips = ANONYMOUS_TIPS.map((tip) => `<li>${escapeHtml(tip)}</li>`).join('');

  const flows = LESSON_FLOWS.map(
    (flow) => `<article class="lesson-flow" data-testid="lesson-flow-${flow.id}">
      <header class="lesson-flow-head">
        <div class="lesson-flow-heading">
          <h4>${escapeHtml(flow.label)}</h4>
          <span class="lesson-flow-total">${escapeHtml(flow.total)}</span>
        </div>
        <button type="button" class="btn btn-secondary btn-sm lesson-flow-timer-btn" data-timer-flow="${flow.id}" data-testid="timer-flow-${flow.id}" aria-label="${escapeHtml(flow.label)} 수업 타이머 시작">${icon('timer')}<span>타이머</span></button>
      </header>
      <p class="lesson-flow-summary">${escapeHtml(flow.summary)}</p>
      <ol class="lesson-steps">
        ${flow.steps
          .map(
            (step) => `<li class="lesson-step">
              <span class="lesson-step-time">${escapeHtml(step.time)}</span>
              <div><strong>${escapeHtml(step.title)}</strong><p>${escapeHtml(step.detail)}</p></div>
            </li>`,
          )
          .join('')}
      </ol>
    </article>`,
  ).join('');

  const good = CONVERSATION_GOOD.map((line) => `<li>${escapeHtml(line)}</li>`).join('');
  const avoid = CONVERSATION_AVOID.map((line) => `<li>${escapeHtml(line)}</li>`).join('');

  dialog.innerHTML = `<div class="modal-card guide-card">
    <div class="modal-head">
      <div>
        <p class="modal-kicker">교사용 · 학급활동</p>
        <h2 class="modal-title" id="teacher-guide-title" tabindex="-1">수업 가이드</h2>
      </div>
      <button type="button" class="icon-close-btn" data-action="close" aria-label="수업 가이드 닫기">${icon('x')}</button>
    </div>
    <p class="modal-message">처음 진행하신다면 30초 안내만 먼저 읽어 보세요. 준비물 없이 20~30분 수업을 바로 시작할 수 있어요. 수업 흐름 옆의 <strong>타이머</strong> 버튼으로 단계별 남은 시간을 띄워 둘 수 있어요.</p>

    <section class="guide-section" aria-labelledby="guide-quick-title">
      <h3 class="guide-section-title" id="guide-quick-title">${icon('compass')}<span>30초 안내</span></h3>
      <ol class="quick-steps">${quickSteps}</ol>
    </section>

    <section class="guide-section" aria-labelledby="guide-anon-title">
      <div class="guide-tip">
        <h3 class="guide-section-title" id="guide-anon-title">${icon('lock')}<span>익명 손들기, 이렇게 해요</span></h3>
        <ul class="guide-tip-list">${tips}</ul>
      </div>
    </section>

    <section class="guide-section" aria-labelledby="guide-flow-title">
      <h3 class="guide-section-title" id="guide-flow-title">${icon('clock')}<span>수업 흐름</span></h3>
      <div class="lesson-flow-grid">${flows}</div>
    </section>

    <section class="guide-section" aria-labelledby="guide-talk-title">
      <h3 class="guide-section-title" id="guide-talk-title">${icon('message')}<span>결과를 대화로 잇기</span></h3>
      <div class="conversation-grid">
        <div class="conversation-box conversation-box--good">
          <h4>${icon('check')}<span>이렇게 물어보면 좋아요</span></h4>
          <ul>${good}</ul>
        </div>
        <div class="conversation-box conversation-box--avoid">
          <h4>${icon('info')}<span>이렇게 말하면 조심해요</span></h4>
          <ul>${avoid}</ul>
        </div>
      </div>
      <p class="guide-footnote">결과는 학생의 성적·행동 평가·상담 기록에 넣지 않아요. 어떤 유형도 더 낫거나 못한 유형이 아니에요.</p>
    </section>

    <div class="modal-actions guide-actions">
      <button type="button" class="btn btn-secondary" data-action="print">${icon('printer')}<span>인쇄 자료 보기</span></button>
      <button type="button" class="btn btn-secondary" data-action="board">${icon('presentation')}<span>칠판 모드로 시작</span></button>
      <button type="button" class="btn btn-primary" data-action="close">닫기</button>
    </div>
  </div>`;

  document.body.appendChild(dialog);

  const close = () => dialog.close();
  dialog.addEventListener('click', (event) => {
    const target = event.target;
    if (target === dialog) {
      close();
      return;
    }
    if (!(target instanceof Element)) return;
    const timerEl = target.closest<HTMLElement>('[data-timer-flow]');
    if (timerEl) {
      const flow = timerEl.dataset.timerFlow === 'full' ? 'full' : 'short';
      close();
      openLessonTimerDialog(flow);
      return;
    }
    const actionEl = target.closest<HTMLElement>('[data-action]');
    if (!actionEl) return;
    const action = actionEl.dataset.action;
    if (action === 'close') {
      close();
    } else if (action === 'print') {
      close();
      callbacks.onOpenPrintMaterials();
    } else if (action === 'board') {
      close();
      callbacks.onStartBoardMode();
    }
  });
  dialog.addEventListener('close', () => dialog.remove());

  dialog.showModal();
  query<HTMLButtonElement>(dialog, '.icon-close-btn').focus();
}
