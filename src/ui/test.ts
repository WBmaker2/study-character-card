import { navigate } from '../app/router';
import { store } from '../app/store';
import { contentPack } from '../domain/content';
import { scoreTest, type TestAnswers } from '../domain/scoring';
import { ANSWER_OPTIONS, type AnswerValue, type QuestionId } from '../domain/types';
import { questionTextFor } from '../i18n';
import { openConfirmDialog } from './dialogs';
import { announce, escapeHtml, prefersReducedMotion, query, queryAll } from './dom';
import { icon } from './icons';
import { toast } from './toast';

const AUTO_ADVANCE_MS = 200;

export function renderTest(root: HTMLElement): () => void {
  const questions = contentPack.questions;
  const total = questions.length;
  const answers: TestAnswers = {};

  let index = 0;
  // 새로고침·탭 복귀에 대비해 이 탭에서만 진행 중 답변을 sessionStorage에 잠시 둔다.
  const draft = store.loadTestProgress();
  let restoredDraft = false;
  if (draft) {
    Object.assign(answers, draft.answers);
    index = draft.index;
    restoredDraft = true;
  }
  let timer: number | null = null;
  let arrowIntent = false;
  let awaitingExplicitNext = false;
  let finished = false;
  let destroyed = false;

  // 문항 읽어주기(Web Speech API). 지원하지 않는 브라우저에서는 버튼을 숨긴다.
  const speechSupported =
    typeof window !== 'undefined' &&
    'speechSynthesis' in window &&
    typeof window.SpeechSynthesisUtterance === 'function';
  let speaking = false;
  let speakButton: HTMLButtonElement | null = null;
  let currentQuestionId: QuestionId | null = null;

  root.innerHTML = `<div class="test-page"><h1 class="sr-only">공부 캐릭터 카드 테스트</h1><div class="test-shell" id="test-stage"></div></div>`;
  const stage = query<HTMLElement>(root, '#test-stage');

  const clearTimer = () => {
    if (timer !== null) {
      window.clearTimeout(timer);
      timer = null;
    }
  };

  const updateSpeakButton = () => {
    if (!speakButton) return;
    speakButton.setAttribute('aria-pressed', String(speaking));
    speakButton.classList.toggle('is-speaking', speaking);
    const iconEl = speakButton.querySelector<HTMLElement>('.speak-icon');
    const labelEl = speakButton.querySelector<HTMLElement>('.speak-label');
    if (iconEl) iconEl.innerHTML = icon(speaking ? 'stop' : 'volume');
    if (labelEl) labelEl.textContent = speaking ? '읽기 중지' : '문항 읽어주기';
  };

  /** 읽어주기를 멈추고 상태를 초기화한다. 문항 DOM을 갈아 끼우기 전에도 안전하게 호출한다. */
  const cancelSpeech = () => {
    currentQuestionId = null;
    speaking = false;
    if (speechSupported) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // 읽어주기 실패는 테스트 진행을 막지 않는다.
      }
    }
  };

  const answeredCount = () => Object.keys(answers).length;

  const finish = () => {
    if (finished) return;
    finished = true;
    clearTimer();
    try {
      const result = scoreTest(answers, contentPack);
      store.clearTestProgress();
      store.addResult(result);
      store.setActiveResult(result, false);
      navigate('/result');
    } catch (error) {
      finished = false;
      console.error('채점 실패', error);
      toast('답을 확인하지 못했어요. 마지막 문항부터 다시 골라 주세요.', 'error');
    }
  };

  const goNext = () => {
    if (destroyed) return;
    const current = questions[index];
    if (!current || answers[current.id] === undefined) return;
    if (index < total - 1) {
      index += 1;
      store.saveTestProgress(answers, index);
      renderQuestion({ focus: true, announceChange: true });
    } else {
      finish();
    }
  };

  const queueAutoAdvance = () => {
    clearTimer();
    if (prefersReducedMotion()) {
      goNext();
      return;
    }
    timer = window.setTimeout(() => {
      timer = null;
      goNext();
    }, AUTO_ADVANCE_MS);
  };

  const renderQuestion = (options: { focus: boolean; announceChange: boolean }) => {
    clearTimer();
    cancelSpeech();
    speakButton = null;
    awaitingExplicitNext = false;
    const question = questions[index];
    if (!question) return;
    const selected = answers[question.id];
    const isFirst = index === 0;
    const isLast = index === total - 1;
    const remaining = total - index - 1;
    const progress = ((index + 1) / total) * 100;
    const easyRead = store.get().settings.easyRead;
    const questionText = questionTextFor(question, { easyRead });

    const optionLabels = ANSWER_OPTIONS.map((option) => {
      const checked = selected === option.value;
      return `<label class="option" data-value="${option.value}" data-testid="option-${option.value}">
        <input class="option-input" type="radio" name="study-answer" value="${option.value}" ${checked ? 'checked' : ''} />
        <span class="option-body">
          <span class="option-mark" aria-hidden="true"></span>
          <span class="option-label">${escapeHtml(option.label)}</span>
        </span>
      </label>`;
    }).join('');

    stage.innerHTML = `
      <div class="test-topbar">
        <button type="button" class="btn btn-ghost test-back" id="test-back">
          ${icon(isFirst ? 'x' : 'arrowLeft')}
          <span>${isFirst ? '그만하기' : '이전'}</span>
        </button>
        <div class="test-progress-info">
          <span class="test-count" data-testid="progress-count"><strong>${index + 1}</strong> / ${total}</span>
          <span class="test-remaining" data-testid="remaining-count">${remaining === 0 ? '마지막 문항이에요' : `${remaining}문항 남았어요`}</span>
        </div>
      </div>
      <div class="progress-track" role="progressbar" aria-label="테스트 진행률" aria-valuemin="1" aria-valuemax="${total}" aria-valuenow="${index + 1}" aria-valuetext="${total}문항 중 ${index + 1}번째">
        <span class="progress-fill" id="progress-fill"></span>
      </div>
      ${
        restoredDraft && answeredCount() > 0
          ? `<div class="test-restore-bar" data-testid="test-restore-bar" role="status">
              ${icon('refresh')}<span>풀던 곳에서 이어서 하고 있어요.</span>
              <button type="button" class="btn btn-ghost btn-sm" id="test-restart" data-testid="test-restart">처음부터 다시</button>
            </div>`
          : ''
      }

      <form class="question-form" id="question-form" novalidate>
        ${
          speechSupported
            ? `<div class="question-tools">
                <button type="button" class="btn btn-secondary btn-sm speak-btn" id="speak-question" data-testid="speak-question" aria-pressed="false">
                  <span class="speak-icon">${icon('volume')}</span><span class="speak-label">문항 읽어주기</span>
                </button>
              </div>`
            : ''
        }
        <fieldset class="question-fieldset" id="question-fieldset" tabindex="-1" aria-describedby="test-hint">
          <legend class="question-legend">
            <span class="question-num" aria-hidden="true">Q${index + 1}</span>
            <span class="question-text">${escapeHtml(questionText)}</span>
          </legend>
          <div class="options">${optionLabels}</div>
        </fieldset>
        <div class="question-actions">
          <button type="button" class="btn btn-primary btn-next" id="test-next" hidden>
            <span>${isLast ? '결과 보기' : '다음 문항'}</span>${icon('arrowRight')}
          </button>
        </div>
      </form>

      <p class="test-hint" id="test-hint">${icon('info')}<span>정답은 없어요. 평소의 나와 가까운 걸 골라요. 오늘 기분이나 상황에 따라 달라질 수 있어요.</span></p>
    `;

    const fill = query<HTMLElement>(stage, '#progress-fill');
    fill.style.width = `${progress}%`;

    const fieldset = query<HTMLFieldSetElement>(stage, '#question-fieldset');
    const form = query<HTMLFormElement>(stage, '#question-form');
    const nextBtn = query<HTMLButtonElement>(stage, '#test-next');
    const backBtn = query<HTMLButtonElement>(stage, '#test-back');
    currentQuestionId = question.id;

    // --- 문항 읽어주기 ---
    speakButton = stage.querySelector<HTMLButtonElement>('#speak-question');
    if (speechSupported && speakButton) {
      const button = speakButton;
      updateSpeakButton();
      button.addEventListener('click', () => {
        if (!speechSupported) return;
        if (speaking) {
          cancelSpeech();
          updateSpeakButton();
          announce('문항 읽어주기를 멈췄어요.');
          return;
        }
        try {
          window.speechSynthesis.cancel();
          const utterance = new SpeechSynthesisUtterance(questionText);
          utterance.lang = 'ko-KR';
          utterance.rate = 0.95;
          const finishSpeaking = () => {
            if (currentQuestionId !== question.id) return;
            speaking = false;
            updateSpeakButton();
          };
          utterance.onend = finishSpeaking;
          utterance.onerror = finishSpeaking;
          currentQuestionId = question.id;
          speaking = true;
          updateSpeakButton();
          window.speechSynthesis.speak(utterance);
          announce('문항을 읽어 드려요.');
        } catch {
          speaking = false;
          updateSpeakButton();
        }
      });
    }

    // '이전'으로 돌아왔을 때 이미 고른 답이 있으면, 답을 바꾸지 않고도 다음으로 넘어갈 수 있게 한다.
    const showNextButton = () => {
      nextBtn.hidden = false;
    };
    if (selected !== undefined) showNextButton();

    form.addEventListener('submit', (event) => {
      event.preventDefault();
      if (answers[question.id] !== undefined) goNext();
    });

    fieldset.addEventListener('keydown', (event) => {
      const key = event.key;
      if (key === 'ArrowDown' || key === 'ArrowUp' || key === 'ArrowLeft' || key === 'ArrowRight') {
        // 방향키로 선택지를 둘러보는 중에는 자동으로 넘어가지 않는다.
        arrowIntent = true;
        window.setTimeout(() => {
          arrowIntent = false;
        }, 0);
        return;
      }
      if ((key === 'Enter' || key === ' ') && awaitingExplicitNext) {
        event.preventDefault();
        goNext();
      }
    });

    fieldset.addEventListener('change', (event) => {
      const target = event.target;
      if (!(target instanceof HTMLInputElement) || target.name !== 'study-answer') return;
      const value = Number(target.value) as AnswerValue;
      answers[question.id as QuestionId] = value;
      store.saveTestProgress(answers, index);

      if (arrowIntent) {
        // 키보드 방향키로 답을 골랐다면 바로 넘기지 않고 '다음 문항' 버튼을 보여 준다.
        awaitingExplicitNext = true;
        showNextButton();
        announce(
          '답을 골랐어요. 다음 문항으로 가려면 Enter를 누르거나 다음 문항 버튼을 눌러 주세요.',
        );
        return;
      }
      awaitingExplicitNext = false;
      queueAutoAdvance();
    });

    nextBtn.addEventListener('click', () => goNext());

    stage.querySelector<HTMLButtonElement>('#test-restart')?.addEventListener('click', () => {
      clearTimer();
      for (const key of Object.keys(answers) as QuestionId[]) delete answers[key];
      index = 0;
      restoredDraft = false;
      store.clearTestProgress();
      renderQuestion({ focus: true, announceChange: false });
      announce('처음부터 다시 시작해요. 1번째 문항이에요.');
    });

    backBtn.addEventListener('click', async () => {
      clearTimer();
      if (index > 0) {
        index -= 1;
        store.saveTestProgress(answers, index);
        renderQuestion({ focus: true, announceChange: true });
        return;
      }
      if (answeredCount() === 0) {
        store.clearTestProgress();
        navigate('/home');
        return;
      }
      const confirmed = await openConfirmDialog({
        title: '테스트를 그만할까요?',
        message: '지금 나가면 풀던 답은 사라져요. 결과 카드를 만들려면 9문항을 모두 답해야 해요.',
        confirmLabel: '그만하기',
        cancelLabel: '계속하기',
        tone: 'danger',
        iconName: 'x',
      });
      if (confirmed) {
        store.clearTestProgress();
        navigate('/home');
      } else fieldset.focus({ preventScroll: true });
    });

    if (options.focus) {
      // 문항이 바뀌면 새 문항의 fieldset으로 초점을 옮겨, 키보드 포커스가 사라지지 않게 한다.
      // 스크린리더는 fieldset의 legend(문항)를 읽는다.
      fieldset.focus({ preventScroll: true });
    }
    if (options.announceChange) {
      announce(
        remaining === 0
          ? `${total}문항 중 마지막 문항이에요.`
          : `${index + 1}번째 문항이에요. ${total}문항 중 ${index + 1}번째이고, ${remaining}문항 남았어요.`,
      );
    }
  };

  renderQuestion({ focus: true, announceChange: !restoredDraft });
  if (restoredDraft) {
    announce(
      `풀던 ${index + 1}번째 문항부터 이어서 해요. 9문항 중 ${index + 1}번째이고, ${total - index - 1}문항 남았어요.`,
    );
  } else {
    announce('테스트를 시작해요. 1번째 문항이에요. 9문항 중 1번째이고, 8문항 남았어요.');
  }

  return () => {
    destroyed = true;
    clearTimer();
    cancelSpeech();
  };
}

/** 테스트 화면에서 쓰는 선택지 개수 (E2E/단위 확인용) */
export const TEST_OPTION_COUNT = ANSWER_OPTIONS.length;
export const TEST_QUESTION_COUNT = contentPack.questions.length;
export type { TestAnswers };
export { queryAll };
