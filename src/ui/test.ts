import { navigate } from '../app/router';
import { store } from '../app/store';
import { contentPack } from '../domain/content';
import { validateNickname } from '../domain/nickname';
import { scoreTest, type TestAnswers } from '../domain/scoring';
import type { AnswerValue, QuestionId } from '../domain/types';
import { answerOptionsFor, questionTextFor, speechLang, t } from '../i18n';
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
  // 각 문항을 처음 볼 때 한 번만 자동으로 읽어주기 위해 이미 본 문항을 기억한다.
  const viewedQuestionIds = new Set<QuestionId>();

  // 문항 읽어주기(Web Speech API). 지원하지 않는 브라우저에서는 버튼을 숨긴다.
  const speechSupported =
    typeof window !== 'undefined' &&
    'speechSynthesis' in window &&
    typeof window.SpeechSynthesisUtterance === 'function';
  let speaking = false;
  let speakButton: HTMLButtonElement | null = null;
  let currentQuestionId: QuestionId | null = null;

  root.innerHTML = `<div class="test-page"><h1 class="sr-only">${escapeHtml(t('공부 캐릭터 카드 테스트', 'Study Character Card test'))}</h1><div class="test-shell" id="test-stage"></div></div>`;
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
    if (labelEl)
      labelEl.textContent = speaking
        ? t('읽기 중지', 'Stop reading')
        : t('문항 읽어주기', 'Read question');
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
    updateSpeakButton();
  };

  /** 현재 문항을 읽어준다. (수동 버튼과 자동 읽어주기가 함께 쓴다) */
  const speakCurrentQuestion = (text: string, questionId: QuestionId) => {
    if (!speechSupported) return;
    try {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = speechLang();
      utterance.rate = 0.95;
      const finishSpeaking = () => {
        if (currentQuestionId !== questionId) return;
        speaking = false;
        updateSpeakButton();
      };
      utterance.onend = finishSpeaking;
      utterance.onerror = finishSpeaking;
      currentQuestionId = questionId;
      speaking = true;
      updateSpeakButton();
      window.speechSynthesis.speak(utterance);
    } catch {
      speaking = false;
      updateSpeakButton();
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
      toast(
        t(
          '답을 확인하지 못했어요. 마지막 문항부터 다시 골라 주세요.',
          'Could not check your answers. Please choose again from the last question.',
        ),
        'error',
      );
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
    const settings = store.get().settings;
    const easyRead = settings.easyRead;
    const autoRead = settings.autoRead;
    const questionText = questionTextFor(question, { easyRead });
    const isFirstView = !viewedQuestionIds.has(question.id);
    viewedQuestionIds.add(question.id);
    const currentNickname = settings.nickname;

    const optionLabels = answerOptionsFor()
      .map((option) => {
        const checked = selected === option.value;
        return `<label class="option" data-value="${option.value}" data-testid="option-${option.value}">
          <input class="option-input" type="radio" name="study-answer" value="${option.value}" ${checked ? 'checked' : ''} />
          <span class="option-body">
            <span class="option-mark" aria-hidden="true"></span>
            <span class="option-label">${escapeHtml(option.label)}</span>
          </span>
        </label>`;
      })
      .join('');

    const autoReadLabel = autoRead
      ? t('읽어주기 끄기', 'Turn off read-aloud')
      : t('읽어주기 켜기', 'Turn on read-aloud');

    stage.innerHTML = `
      <div class="test-topbar">
        <button type="button" class="btn btn-ghost test-back" id="test-back">
          ${icon(isFirst ? 'x' : 'arrowLeft')}
          <span>${isFirst ? t('그만하기', 'Quit') : t('이전', 'Previous')}</span>
        </button>
        <div class="test-progress-info">
          <span class="test-count" data-testid="progress-count"><strong>${index + 1}</strong> / ${total}</span>
          <span class="test-remaining" data-testid="remaining-count">${
            remaining === 0
              ? t('마지막 문항이에요', 'This is the last question')
              : t(
                  `${remaining}문항 남았어요`,
                  `${remaining} question${remaining === 1 ? '' : 's'} left`,
                )
          }</span>
        </div>
      </div>
      <div class="progress-track" role="progressbar" aria-label="${escapeHtml(t('테스트 진행률', 'Test progress'))}" aria-valuemin="1" aria-valuemax="${total}" aria-valuenow="${index + 1}" aria-valuetext="${escapeHtml(t(`${total}문항 중 ${index + 1}번째`, `Question ${index + 1} of ${total}`))}">
        <span class="progress-fill" id="progress-fill"></span>
      </div>
      ${
        restoredDraft && answeredCount() > 0
          ? `<div class="test-restore-bar" data-testid="test-restore-bar" role="status">
              ${icon('refresh')}<span>${escapeHtml(t('풀던 곳에서 이어서 하고 있어요.', 'Continuing where you left off.'))}</span>
              <button type="button" class="btn btn-ghost btn-sm" id="test-restart" data-testid="test-restart">${escapeHtml(t('처음부터 다시', 'Start over'))}</button>
            </div>`
          : ''
      }
      ${
        isFirst
          ? `<div class="test-start-bar" data-testid="test-start-bar">
              <div class="test-name-field">
                <label class="field-label" for="test-name-input">${escapeHtml(t('이름 또는 별명', 'Name or nickname'))} <span class="field-optional">${escapeHtml(t('선택 · 최대 8자', 'Optional · up to 8 characters'))}</span></label>
                <div class="test-name-row">
                  <input class="text-input" id="test-name-input" data-testid="test-name-input" type="text" maxlength="8" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="${escapeHtml(t('카드에 표시할 이름', 'Name shown on your card'))}" value="${escapeHtml(currentNickname)}" aria-describedby="test-name-help test-name-error" />
                  <button type="button" class="btn btn-ghost btn-sm" id="test-name-clear" data-testid="test-name-clear">${escapeHtml(t('지우기', 'Clear'))}</button>
                </div>
                <p class="test-name-help" id="test-name-help">${escapeHtml(t('결과 카드에 ‘입력한 이름님의 카드’로 표시돼요. 비워 두어도 괜찮고, 이 기기에만 저장돼요.', 'Your name appears on the result card as “your name’s card.” You can leave it blank; it is saved only on this device.'))}</p>
                <p class="field-error" id="test-name-error" data-testid="test-name-error" role="alert" hidden></p>
              </div>
            </div>`
          : ''
      }

      <form class="question-form" id="question-form" novalidate>
        ${
          speechSupported
            ? `<div class="question-tools">
                <button type="button" class="btn btn-secondary btn-sm speak-btn" id="speak-question" data-testid="speak-question" aria-pressed="false">
                  <span class="speak-icon">${icon('volume')}</span><span class="speak-label">${escapeHtml(t('문항 읽어주기', 'Read question'))}</span>
                </button>
                <button type="button" class="btn btn-ghost btn-sm auto-read-btn" id="toggle-auto-read" data-testid="toggle-auto-read" data-auto-read="${autoRead ? 'on' : 'off'}">
                  ${icon('volume')}<span class="auto-read-label">${escapeHtml(autoReadLabel)}</span>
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
            <span>${isLast ? escapeHtml(t('결과 보기', 'See result')) : escapeHtml(t('다음 문항', 'Next question'))}</span>${icon('arrowRight')}
          </button>
        </div>
      </form>

      <p class="test-hint" id="test-hint">${icon('info')}<span>${escapeHtml(t('정답은 없어요. 평소의 나와 가까운 걸 골라요. 오늘 기분이나 상황에 따라 달라질 수 있어요.', 'There are no right answers. Pick what feels closest to the usual you. It can depend on your mood or situation today.'))}</span></p>
    `;

    const fill = query<HTMLElement>(stage, '#progress-fill');
    fill.style.width = `${progress}%`;

    const fieldset = query<HTMLFieldSetElement>(stage, '#question-fieldset');
    const form = query<HTMLFormElement>(stage, '#question-form');
    const nextBtn = query<HTMLButtonElement>(stage, '#test-next');
    const backBtn = query<HTMLButtonElement>(stage, '#test-back');
    currentQuestionId = question.id;

    // --- 이름·별명 입력 (첫 문항에서 설문 시작 시) ---
    const nameInput = stage.querySelector<HTMLInputElement>('#test-name-input');
    const nameClear = stage.querySelector<HTMLButtonElement>('#test-name-clear');
    const nameError = stage.querySelector<HTMLElement>('#test-name-error');
    const showNameError = (message: string | null) => {
      if (!nameError || !nameInput) return;
      if (message) {
        nameError.textContent = message;
        nameError.hidden = false;
        nameInput.setAttribute('aria-invalid', 'true');
      } else {
        nameError.textContent = '';
        nameError.hidden = true;
        nameInput.removeAttribute('aria-invalid');
      }
    };
    const commitName = (raw: string, normalize = false) => {
      const checked = validateNickname(raw);
      if (!checked.ok) {
        showNameError(checked.message);
        return false;
      }
      showNameError(null);
      if (normalize && nameInput && nameInput.value !== checked.value) {
        nameInput.value = checked.value;
      }
      if (store.get().settings.nickname !== checked.value) {
        try {
          store.updateSettings({ nickname: checked.value });
        } catch {
          // 저장소 문제로 실패해도 설문은 계속 진행한다.
        }
      }
      return true;
    };
    if (nameInput) {
      nameInput.addEventListener('input', () => {
        commitName(nameInput.value);
      });
      nameInput.addEventListener('blur', () => {
        commitName(nameInput.value, true);
      });
    }
    nameClear?.addEventListener('click', () => {
      if (!nameInput) return;
      nameInput.value = '';
      commitName('');
      nameInput.focus();
    });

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
          announce(t('문항 읽어주기를 멈췄어요.', 'Stopped reading the question.'));
          return;
        }
        speakCurrentQuestion(questionText, question.id);
        announce(t('문항을 읽어 드려요.', 'Reading the question aloud.'));
      });
    }

    // --- 자동 읽어주기 끄기/켜기 ---
    const autoReadBtn = stage.querySelector<HTMLButtonElement>('#toggle-auto-read');
    const syncAutoReadButton = () => {
      if (!autoReadBtn) return;
      const enabled = store.get().settings.autoRead;
      autoReadBtn.dataset.autoRead = enabled ? 'on' : 'off';
      const label = autoReadBtn.querySelector<HTMLElement>('.auto-read-label');
      if (label) {
        label.textContent = enabled
          ? t('읽어주기 끄기', 'Turn off read-aloud')
          : t('읽어주기 켜기', 'Turn on read-aloud');
      }
    };
    autoReadBtn?.addEventListener('click', () => {
      const next = !store.get().settings.autoRead;
      try {
        store.updateSettings({ autoRead: next });
      } catch {
        // 저장에 실패해도 현재 화면에서는 반영한다.
      }
      syncAutoReadButton();
      if (!next) {
        cancelSpeech();
        announce(
          t(
            '앞으로 문항을 자동으로 읽어주지 않아요. 필요하면 문항 읽어주기 버튼을 눌러 주세요.',
            'Questions will no longer be read aloud automatically. Use the Read question button anytime.',
          ),
        );
      } else {
        announce(
          t(
            '이제 새 문항을 처음 볼 때 자동으로 읽어줘요.',
            'New questions will be read aloud automatically again.',
          ),
        );
        if (isFirstView && speechSupported) speakCurrentQuestion(questionText, question.id);
      }
    });

    // 각 문항을 처음 볼 때 한 번 자동으로 읽어준다. (이미 본 문항으로 돌아오면 반복하지 않음)
    if (isFirstView && speechSupported && store.get().settings.autoRead) {
      speakCurrentQuestion(questionText, question.id);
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
          t(
            '답을 골랐어요. 다음 문항으로 가려면 Enter를 누르거나 다음 문항 버튼을 눌러 주세요.',
            'Answer selected. Press Enter or the Next question button to move on.',
          ),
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
      viewedQuestionIds.clear();
      store.clearTestProgress();
      renderQuestion({ focus: true, announceChange: false });
      announce(t('처음부터 다시 시작해요. 1번째 문항이에요.', 'Starting over from question 1.'));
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
        title: t('테스트를 그만할까요?', 'Stop the test?'),
        message: t(
          '지금 나가면 풀던 답은 사라져요. 결과 카드를 만들려면 9문항을 모두 답해야 해요.',
          'If you leave now, your answers will disappear. You need to answer all 9 questions to make a result card.',
        ),
        confirmLabel: t('그만하기', 'Quit'),
        cancelLabel: t('계속하기', 'Keep going'),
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
          ? t(`${total}문항 중 마지막 문항이에요.`, `This is the last question of ${total}.`)
          : t(
              `${index + 1}번째 문항이에요. ${total}문항 중 ${index + 1}번째이고, ${remaining}문항 남았어요.`,
              `Question ${index + 1} of ${total}, ${remaining} left.`,
            ),
      );
    }
  };

  renderQuestion({ focus: true, announceChange: !restoredDraft });
  if (restoredDraft) {
    announce(
      t(
        `풀던 ${index + 1}번째 문항부터 이어서 해요. 9문항 중 ${index + 1}번째이고, ${total - index - 1}문항 남았어요.`,
        `Continuing from question ${index + 1} of ${total}, ${total - index - 1} left.`,
      ),
    );
  } else {
    announce(
      t(
        '이름을 입력하고 테스트를 시작해요. 1번째 문항이에요. 9문항 중 1번째이고, 8문항 남았어요.',
        'Enter your name and start the test. This is question 1 of 9, with 8 left.',
      ),
    );
  }

  return () => {
    destroyed = true;
    clearTimer();
    cancelSpeech();
  };
}

/** 테스트 화면에서 쓰는 선택지 개수 (E2E/단위 확인용) */
export const TEST_OPTION_COUNT = answerOptionsFor().length;
export const TEST_QUESTION_COUNT = contentPack.questions.length;
export type { TestAnswers };
export { queryAll };
