import {
  getAnonymousTips,
  getConversationAvoid,
  getConversationGood,
  getLessonFlows,
  getQuickStartSteps,
} from '../data/teacher-content';
import { t } from '../i18n';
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

  const quickSteps = getQuickStartSteps()
    .map(
      (step, index) => `<li class="quick-step">
      <span class="quick-step-num" aria-hidden="true">${index + 1}</span>
      <div><strong>${escapeHtml(step.title)}</strong><p>${escapeHtml(step.detail)}</p></div>
    </li>`,
    )
    .join('');

  const tips = getAnonymousTips()
    .map((tip) => `<li>${escapeHtml(tip)}</li>`)
    .join('');

  const flows = getLessonFlows()
    .map(
      (flow) => `<article class="lesson-flow" data-testid="lesson-flow-${flow.id}">
      <header class="lesson-flow-head">
        <div class="lesson-flow-heading">
          <h4>${escapeHtml(flow.label)}</h4>
          <span class="lesson-flow-total">${escapeHtml(flow.total)}</span>
        </div>
        <button type="button" class="btn btn-secondary btn-sm lesson-flow-timer-btn" data-timer-flow="${flow.id}" data-testid="timer-flow-${flow.id}" aria-label="${escapeHtml(t(`${flow.label} 수업 타이머 시작`, `Start the ${flow.label} timer`))}">${icon('timer')}<span>${t('타이머', 'Timer')}</span></button>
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
    )
    .join('');

  const good = getConversationGood()
    .map((line) => `<li>${escapeHtml(line)}</li>`)
    .join('');
  const avoid = getConversationAvoid()
    .map((line) => `<li>${escapeHtml(line)}</li>`)
    .join('');

  dialog.innerHTML = `<div class="modal-card guide-card">
    <div class="modal-head">
      <div>
        <p class="modal-kicker">${t('교사용 · 학급활동', 'For teachers · Class activity')}</p>
        <h2 class="modal-title" id="teacher-guide-title" tabindex="-1">${t('수업 가이드', 'Lesson guide')}</h2>
      </div>
      <button type="button" class="icon-close-btn" data-action="close" aria-label="${t('수업 가이드 닫기', 'Close lesson guide')}">${icon('x')}</button>
    </div>
    <p class="modal-message">${t('처음 진행하신다면 30초 안내만 먼저 읽어 보세요. 준비물 없이 20~30분 수업을 바로 시작할 수 있어요. 수업 흐름 옆의 <strong>타이머</strong> 버튼으로 단계별 남은 시간을 띄워 둘 수 있어요.', 'New to this? Start with the 30-second intro. You can start a 20–30 min lesson right away with no prep. Use the <strong>Timer</strong> button next to a lesson flow to keep track of the time left in each step.')}</p>

    <section class="guide-section" aria-labelledby="guide-quick-title">
      <h3 class="guide-section-title" id="guide-quick-title">${icon('compass')}<span>${t('30초 안내', '30-second intro')}</span></h3>
      <ol class="quick-steps">${quickSteps}</ol>
    </section>

    <section class="guide-section" aria-labelledby="guide-anon-title">
      <div class="guide-tip">
        <h3 class="guide-section-title" id="guide-anon-title">${icon('lock')}<span>${t('익명 손들기, 이렇게 해요', 'How to do anonymous hand-raising')}</span></h3>
        <ul class="guide-tip-list">${tips}</ul>
      </div>
    </section>

    <section class="guide-section" aria-labelledby="guide-flow-title">
      <h3 class="guide-section-title" id="guide-flow-title">${icon('clock')}<span>${t('수업 흐름', 'Lesson flows')}</span></h3>
      <div class="lesson-flow-grid">${flows}</div>
    </section>

    <section class="guide-section" aria-labelledby="guide-talk-title">
      <h3 class="guide-section-title" id="guide-talk-title">${icon('message')}<span>${t('결과를 대화로 잇기', 'Turning results into conversation')}</span></h3>
      <div class="conversation-grid">
        <div class="conversation-box conversation-box--good">
          <h4>${icon('check')}<span>${t('이렇게 물어보면 좋아요', 'Questions to try')}</span></h4>
          <ul>${good}</ul>
        </div>
        <div class="conversation-box conversation-box--avoid">
          <h4>${icon('info')}<span>${t('이렇게 말하면 조심해요', 'Things to avoid saying')}</span></h4>
          <ul>${avoid}</ul>
        </div>
      </div>
      <p class="guide-footnote">${t('결과는 학생의 성적·행동 평가·상담 기록에 넣지 않아요. 어떤 유형도 더 낫거나 못한 유형이 아니에요.', 'Do not use the results for grades, behavior evaluations, or counseling records. No type is better or worse than another.')}</p>
    </section>

    <div class="modal-actions guide-actions">
      <button type="button" class="btn btn-secondary" data-action="print">${icon('printer')}<span>${t('인쇄 자료 보기', 'View print materials')}</span></button>
      <button type="button" class="btn btn-secondary" data-action="board">${icon('presentation')}<span>${t('칠판 모드로 시작', 'Start Board mode')}</span></button>
      <button type="button" class="btn btn-primary" data-action="close">${t('닫기', 'Close')}</button>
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
