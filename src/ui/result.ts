import { contentPack, getType, getTypeOrNull } from '../domain/content';
import { totalParticipants } from '../domain/distribution';
import { validateNickname } from '../domain/nickname';
import { readAllAxes } from '../domain/scoring';
import {
  CARD_THEMES,
  CARD_THEME_LABELS,
  type CardTheme,
  type CharacterType,
  type TestResult,
} from '../domain/types';
import { navigate } from '../app/router';
import { store } from '../app/store';
import { announce, escapeHtml, formatDateKo, query } from './dom';
import { icon } from './icons';
import {
  announceResult,
  applyCardDate,
  applyCardNickname,
  applyCardTheme,
  renderCardFace,
  setupCardFit,
} from './result-card';
import {
  canShareImage,
  copyTextSummary,
  saveCardPng,
  shareCardImage,
} from './share';
import { toast } from './toast';

interface ResultView {
  result: TestResult;
  type: CharacterType;
  isActive: boolean;
  isHistory: boolean;
}

const THEME_DESCRIPTIONS: Record<CardTheme, string> = {
  basic: '흰 바탕에 파랑',
  sunset: '연노랑 바탕에 주황',
  forest: '연초록 바탕에 짙은 초록',
};

const THEME_SWATCHES: Record<CardTheme, [string, string]> = {
  basic: ['#FFFFFF', '#1F44D6'],
  sunset: ['#FFF6DD', '#C24A17'],
  forest: ['#EDF5EC', '#1F6A48'],
};

function resolveView(at: number | null): ResultView | 'not-found' | 'empty' | 'old-version' {
  const data = store.get();

  if (at !== null) {
    const saved = data.results.find((item) => item.answeredAt === at);
    if (!saved) return 'not-found';
    const type = getTypeOrNull(saved.typeCode);
    if (!type || saved.contentVersion !== contentPack.version) return 'old-version';
    return { result: saved, type, isActive: false, isHistory: true };
  }

  const active = data.activeSession;
  if (active) {
    const type = getTypeOrNull(active.result.typeCode);
    if (!type || active.result.contentVersion !== contentPack.version) return 'old-version';
    return { result: active.result, type, isActive: true, isHistory: false };
  }

  // 현재 결과 세션이 없으면 지난 결과를 임의로 보여 주지 않는다.
  // (기기를 넘겨 쓰는 교실에서 '다음 학생 시작' 뒤 브라우저 뒤로가기로 이전 학생 카드가 보이지 않도록)
  // 지난 결과는 홈의 '지난 결과 보기'에서 #/result?at=... 형태로 연다.
  return 'empty';
}

function renderFallback(
  root: HTMLElement,
  kind: 'empty' | 'not-found' | 'old-version',
): void {
  const saved = store.get().results[0];
  const heading =
    kind === 'old-version'
      ? '지난 결과는 이전 버전이에요'
      : kind === 'not-found'
        ? '지난 결과를 찾을 수 없어요'
        : '표시할 결과 카드가 없어요';
  const message =
    kind === 'old-version'
      ? `이 결과는 예전 버전의 카드예요.${saved ? ` (${saved.typeCode} · ${formatDateKo(saved.answeredAt)})` : ''} 지금 버전으로 다시 테스트하면 새 카드를 만들 수 있어요.`
      : kind === 'not-found'
        ? '이 기기에 저장된 결과 중에서 찾지 못했어요. 새로 테스트해 볼까요?'
        : '테스트를 마치면 결과 카드가 여기에 나타나요. 지난 결과는 홈의 지난 결과 보기에서 열 수 있어요.';

  root.innerHTML = `
    <div class="page result-page">
      <section class="empty-state" aria-labelledby="result-empty-title">
        <span class="empty-state-icon">${icon('compass')}</span>
        <p class="section-kicker">공부 캐릭터 카드</p>
        <h1 class="empty-state-title" id="result-empty-title" tabindex="-1">${heading}</h1>
        <p class="empty-state-text">${message}</p>
        <div class="empty-state-actions">
          <a class="btn btn-primary btn-lg btn-pulse" href="#/test">${icon('sparkles')}<span>테스트 시작하기</span></a>
          <a class="btn btn-secondary btn-lg" href="#/home">${icon('home')}<span>홈으로</span></a>
        </div>
      </section>
    </div>`;
  const title = query<HTMLElement>(root, '#result-empty-title');
  title.focus({ preventScroll: true });
  announce(`${heading}. ${message}`);
}

function axisTableRows(result: TestResult): string {
  const axes = readAllAxes(result.scores, contentPack);
  return axes
    .map(
      (axis) => `<tr>
        <th scope="row">${escapeHtml(axis.highLabel)} · ${escapeHtml(axis.lowLabel)}</th>
        <td>${escapeHtml(axis.leaningLabel)} 쪽</td>
        <td><strong>${axis.score}</strong><span class="axis-table-max"> / 9</span></td>
      </tr>`,
    )
    .join('');
}

export function renderResult(root: HTMLElement, options: { at?: number | null } = {}): () => void {
  const at = options.at ?? null;
  const view = resolveView(at);

  if (view === 'not-found' || view === 'empty' || view === 'old-version') {
    renderFallback(root, view);
    return () => {};
  }

  const { result, type, isActive, isHistory } = view;
  const data = store.get();
  let theme: CardTheme = data.settings.theme;
  // 지난 결과에는 이전에 쓰던 별명을 붙이지 않는다. (기기 공유 시 다른 학생의 별명이 섞이지 않도록)
  let nickname = isHistory ? '' : data.settings.nickname;
  let showDate = true;
  let panelMessage: { tone: 'info' | 'error'; text: string } | null = null;
  let saveBusy = false;
  let shareBusy = false;

  const shareSupported = canShareImage();
  const themeOptions = CARD_THEMES.map((item) => {
    const [bg, ink] = THEME_SWATCHES[item];
    const checked = item === theme;
    return `<label class="theme-option">
      <input class="theme-input" type="radio" name="card-theme" value="${item}" ${checked ? 'checked' : ''} />
      <span class="theme-option-body">
        <span class="theme-swatch" aria-hidden="true"><span class="theme-swatch-bg" data-bg="${bg}"></span><span class="theme-swatch-dot" data-dot="${ink}"></span></span>
        <span class="theme-option-text"><strong>${CARD_THEME_LABELS[item]}</strong><small>${THEME_DESCRIPTIONS[item]}</small></span>
      </span>
    </label>`;
  }).join('');

  root.innerHTML = `
    <div class="page result-page" data-result-mode="${isActive ? 'active' : 'history'}">
      <header class="result-head">
        <div class="result-head-copy">
          <p class="eyebrow">
            <span class="eyebrow-stamp eyebrow-stamp--blue">${isHistory ? '지난 카드' : '카드 완성'}</span>
            <span>${isHistory ? '이 기기에 저장됨' : '오늘의 공부 캐릭터'}</span>
          </p>
          <h1 class="result-title" id="result-title" tabindex="-1" data-testid="result-title">
            <span class="result-code">${escapeHtml(type.code)}</span>
            <span class="result-name" data-testid="result-name">${escapeHtml(type.name)}</span>
          </h1>
          <p class="result-sub">카드를 꾸미고 저장한 뒤, 오늘 해볼 실험 하나를 골라 실천해 봐요.</p>
        </div>
        <a class="btn btn-ghost result-home-link" href="#/home">${icon('home')}<span>홈으로</span></a>
      </header>

      <div class="result-layout">
        <section class="card-column" aria-label="공부 캐릭터 카드 미리보기">
          <div class="card-fit" data-card-fit>
            <div class="card-scaler" data-card-scaler>
              <div class="card-scale" data-card-scale>
                ${renderCardFace(result, { theme })}
              </div>
            </div>
          </div>
          <p class="card-tip-line">${icon('printer')}<span>인쇄를 누르면 카드만 깔끔하게 A4 세로에 담겨요.</span></p>
        </section>

        <aside class="result-panel" aria-label="카드 꾸미기와 저장">
          <section class="panel">
            <h2 class="panel-title">${icon('palette')}<span>카드 꾸미기</span></h2>
            <div class="field">
              <label class="field-label" for="nickname-input">별명 <span class="field-optional">선택 · 최대 8자</span></label>
              <div class="nickname-row">
                <input class="text-input" id="nickname-input" data-testid="nickname-input" type="text" maxlength="8" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="예: 민지" aria-describedby="nickname-help nickname-error" />
                <button class="btn btn-secondary btn-sm" id="nickname-clear" type="button" data-testid="nickname-clear">지우기</button>
              </div>
              <p class="field-help" id="nickname-help">카드에만 표시되고 이 기기에만 저장돼요. 이모지와 줄바꿈은 넣을 수 없어요.</p>
              <p class="field-error" id="nickname-error" role="alert" hidden></p>
            </div>

            <fieldset class="field">
              <legend class="field-label">카드 테마</legend>
              <div class="theme-options">${themeOptions}</div>
            </fieldset>

            <label class="check-row">
              <input type="checkbox" id="show-date" checked />
              <span class="check-box" aria-hidden="true">${icon('check')}</span>
              <span>카드에 오늘 날짜 표시</span>
            </label>
          </section>

          <section class="panel">
            <h2 class="panel-title">${icon('download')}<span>저장하고 나누기</span></h2>
            <div class="action-grid">
              <button class="btn btn-primary" id="save-png" type="button" data-testid="save-png">
                <span class="btn-icon">${icon('download')}</span><span class="btn-label">PNG 저장</span>
              </button>
              <button class="btn btn-secondary" id="print-card" type="button" data-testid="print-card">
                <span class="btn-icon">${icon('printer')}</span><span class="btn-label">인쇄(PDF)</span>
              </button>
              <button class="btn btn-secondary" id="copy-summary" type="button" data-testid="copy-summary">
                <span class="btn-icon">${icon('copy')}</span><span class="btn-label">요약 복사</span>
              </button>
              ${
                shareSupported
                  ? `<button class="btn btn-secondary" id="share-card" type="button" data-testid="share-card">
                      <span class="btn-icon">${icon('share')}</span><span class="btn-label">이미지 공유</span>
                    </button>`
                  : ''
              }
            </div>
            <a class="btn btn-ghost btn-block" id="retake-btn" href="#/test" data-testid="retake">
              ${icon('refresh')}<span>다시 하기</span>
            </a>
          </section>

          <section class="panel panel--table">
            <h2 class="panel-title">${icon('target')}<span>세 축 점수 한눈에 보기</span></h2>
            <table class="axis-table">
              <caption class="sr-only">세 가지 공부 성향 축의 점수, 각 0에서 9점</caption>
              <thead>
                <tr><th scope="col">축</th><th scope="col">가까운 쪽</th><th scope="col">점수</th></tr>
              </thead>
              <tbody>${axisTableRows(result)}</tbody>
            </table>
            <p class="panel-note">${escapeHtml(contentPack.disclaimer)}</p>
          </section>

          ${
            isActive
              ? `<section class="panel class-add-panel" aria-labelledby="class-add-title">
                  <h2 class="panel-title" id="class-add-title">${icon('users')}<span>우리 반 분포에 추가</span></h2>
                  <p class="panel-text">이 카드의 유형(<strong>${escapeHtml(type.code)}</strong>)만 익명으로 1명 추가돼요. 이름·점수·답변은 저장하지 않아요.</p>
                  <button class="btn btn-class-add" id="toggle-class" type="button" data-testid="toggle-class" aria-pressed="false">
                    <span class="btn-icon" data-class-add-icon></span><span class="btn-label" data-class-add-label>우리 반 분포에 익명으로 추가</span>
                  </button>
                  <p class="class-add-status" id="class-add-status" data-testid="class-add-status" role="status"></p>
                  <div class="class-add-links">
                    <a class="text-link" href="#/class" data-testid="result-go-class">우리 반 분포 보기${icon('arrowRight')}</a>
                    <button class="btn btn-secondary btn-next-student btn-pulse" id="next-student" type="button" data-testid="next-student" hidden>
                      ${icon('arrowRight')}<span>다음 학생 시작</span>
                    </button>
                  </div>
                </section>`
              : `<section class="panel panel--past">
                  <p class="panel-past-text">${icon('calendar')}<span>지난 결과 카드예요. 학급 분포에는 새 테스트 결과 화면에서만 익명으로 추가할 수 있어요.</span></p>
                </section>`
          }
        </aside>
      </div>
    </div>
  `;

  // --- 카드 미리보기 준비 ---
  const fitEl = query<HTMLElement>(root, '[data-card-fit]');
  const scalerEl = query<HTMLElement>(root, '[data-card-scaler]');
  const scaleEl = query<HTMLElement>(root, '[data-card-scale]');
  const cardEl = query<HTMLElement>(root, '[data-testid="character-card"]');
  const titleEl = query<HTMLElement>(root, '#result-title');
  titleEl.focus({ preventScroll: true });

  applyCardNickname(cardEl, nickname);
  applyCardDate(cardEl, result.answeredAt, showDate);
  const stopFit = setupCardFit(fitEl, scalerEl, scaleEl, cardEl);

  // --- 별명 ---
  const nicknameInput = query<HTMLInputElement>(root, '#nickname-input');
  const nicknameClear = query<HTMLButtonElement>(root, '#nickname-clear');
  const nicknameError = query<HTMLElement>(root, '#nickname-error');
  nicknameInput.value = nickname;

  const setNicknameError = (message: string | null) => {
    if (message) {
      nicknameError.textContent = message;
      nicknameError.hidden = false;
      nicknameInput.setAttribute('aria-invalid', 'true');
    } else {
      nicknameError.textContent = '';
      nicknameError.hidden = true;
      nicknameInput.removeAttribute('aria-invalid');
    }
  };

  const updateNickname = (raw: string, persist: boolean) => {
    const checked = validateNickname(raw);
    if (!checked.ok) {
      setNicknameError(checked.message);
      return false;
    }
    setNicknameError(null);
    nickname = checked.value;
    applyCardNickname(cardEl, nickname);
    if (persist) {
      try {
        // 별명은 textContent로만 렌더하고, 저장 시에도 같은 검사를 거친다.
        store.updateSettings({ nickname });
      } catch {
        // 저장소 문제로 실패해도 카드 미리보기는 유지한다.
      }
    }
    return true;
  };

  nicknameInput.addEventListener('input', () => {
    updateNickname(nicknameInput.value, isActive);
  });
  nicknameInput.addEventListener('blur', () => {
    const checked = validateNickname(nicknameInput.value);
    if (checked.ok) {
      // 앞뒤 공백을 정리해 보여 준다.
      if (nicknameInput.value !== checked.value) nicknameInput.value = checked.value;
      updateNickname(checked.value, isActive);
    }
  });
  nicknameClear.addEventListener('click', () => {
    nicknameInput.value = '';
    updateNickname('', isActive);
    nicknameInput.focus();
  });

  // --- 테마 ---
  const themeInputs = Array.from(root.querySelectorAll<HTMLInputElement>('input[name="card-theme"]'));
  const themeBodies = root.querySelectorAll<HTMLElement>('.theme-option-body');
  themeBodies.forEach((body) => {
    const bg = body.querySelector<HTMLElement>('.theme-swatch-bg');
    const dot = body.querySelector<HTMLElement>('.theme-swatch-dot');
    const input = body.previousElementSibling as HTMLInputElement | null;
    if (bg && dot && input) {
      bg.style.background = THEME_SWATCHES[input.value as CardTheme][0];
      dot.style.background = THEME_SWATCHES[input.value as CardTheme][1];
    }
  });
  themeInputs.forEach((input) => {
    input.addEventListener('change', () => {
      if (!input.checked) return;
      theme = input.value as CardTheme;
      applyCardTheme(cardEl, result.typeCode, theme);
      try {
        store.updateSettings({ theme });
      } catch {
        // 무시
      }
    });
  });

  // --- 날짜 표시 ---
  const dateCheckbox = query<HTMLInputElement>(root, '#show-date');
  dateCheckbox.addEventListener('change', () => {
    showDate = dateCheckbox.checked;
    applyCardDate(cardEl, result.answeredAt, showDate);
  });

  // --- 저장/인쇄/복사/공유 ---
  const saveBtn = query<HTMLButtonElement>(root, '#save-png');
  const saveLabel = saveBtn.querySelector<HTMLElement>('.btn-label');
  saveBtn.addEventListener('click', async () => {
    if (saveBusy) return;
    saveBusy = true;
    saveBtn.setAttribute('aria-busy', 'true');
    if (saveLabel) saveLabel.textContent = '저장 중…';
    announce('카드 이미지를 만드는 중이에요.');
    try {
      const saved = await saveCardPng(cardEl, result);
      if (saved.ok) {
        toast('PNG 이미지를 저장했어요. 다운로드 폴더를 확인해 주세요.', 'success');
        announce('PNG 이미지를 저장했어요.');
      }
    } finally {
      saveBusy = false;
      saveBtn.removeAttribute('aria-busy');
      if (saveLabel) saveLabel.textContent = 'PNG 저장';
    }
  });

  query<HTMLButtonElement>(root, '#print-card').addEventListener('click', () => {
    window.print();
  });

  query<HTMLButtonElement>(root, '#copy-summary').addEventListener('click', async () => {
    const copied = await copyTextSummary(result, { nickname: nickname || undefined });
    if (copied) {
      toast('텍스트 요약을 복사했어요.', 'success');
      announce('텍스트 요약을 클립보드에 복사했어요.');
    }
  });

  const shareBtn = root.querySelector<HTMLButtonElement>('#share-card');
  if (shareBtn) {
    shareBtn.addEventListener('click', async () => {
      if (shareBusy) return;
      shareBusy = true;
      shareBtn.setAttribute('aria-busy', 'true');
      const label = shareBtn.querySelector<HTMLElement>('.btn-label');
      if (label) label.textContent = '공유 중…';
      try {
        const outcome = await shareCardImage(cardEl, result);
        if (outcome === 'shared') {
          toast('카드 이미지를 공유했어요.', 'success');
        } else if (outcome === 'failed') {
          toast('이미지 공유를 하지 못했어요. PNG 저장이나 인쇄를 이용해 주세요.', 'error');
        }
      } finally {
        shareBusy = false;
        shareBtn.removeAttribute('aria-busy');
        if (label) label.textContent = '이미지 공유';
      }
    });
  }

  // --- 학급 분포에 익명 추가 ---
  let stopClassSync: (() => void) | null = null;
  if (isActive) {
    const toggleBtn = query<HTMLButtonElement>(root, '#toggle-class');
    const toggleIcon = query<HTMLElement>(root, '[data-class-add-icon]');
    const toggleLabel = query<HTMLElement>(root, '[data-class-add-label]');
    const statusEl = query<HTMLElement>(root, '#class-add-status');
    const nextBtn = query<HTMLButtonElement>(root, '#next-student');

    const syncClassPanel = () => {
      const active = store.get().activeSession;
      if (!active) return;
      const added = active.added;
      toggleBtn.classList.toggle('is-added', added);
      toggleBtn.setAttribute('aria-pressed', String(added));
      toggleIcon.innerHTML = icon(added ? 'check' : 'plus');
      toggleLabel.textContent = added ? '추가됨 · 누르면 취소' : '우리 반 분포에 익명으로 추가';
      nextBtn.hidden = !added;

      const counts = store.get().classCounts.counts;
      const currentCount = counts[result.typeCode];
      const totalCount = totalParticipants(counts);

      statusEl.dataset.state = added ? 'added' : 'idle';
      statusEl.classList.remove('is-error', 'is-info');
      if (added) {
        statusEl.textContent = `추가됨 · 우리 반 분포에 ${type.name} 유형이 ${currentCount}명으로 집계됐어요. (전체 ${totalCount}명)`;
      } else if (panelMessage) {
        statusEl.textContent = panelMessage.text;
        statusEl.dataset.state = panelMessage.tone === 'error' ? 'error' : 'idle';
        statusEl.classList.add(panelMessage.tone === 'error' ? 'is-error' : 'is-info');
      } else {
        statusEl.textContent = '아직 추가하지 않았어요. 버튼을 누르면 이 유형 1명이 익명으로 더해져요.';
      }
    };

    toggleBtn.addEventListener('click', () => {
      const current = store.get().activeSession;
      if (!current) return;
      if (current.added) {
        const removed = store.removeActiveResultFromClass();
        if (removed.ok) {
          panelMessage = { tone: 'info', text: '추가를 취소했어요. 같은 카드는 다시 한 번만 추가할 수 있어요.' };
          syncClassPanel();
          announce('학급 분포에서 이 카드의 추가를 취소했어요.');
        }
        return;
      }
      const added = store.addActiveResultToClass();
      if (added.ok) {
        panelMessage = null;
        syncClassPanel();
        toast('우리 반 분포에 익명으로 추가했어요.', 'success');
        announce(
          `우리 반 분포에 ${type.name} 유형을 익명으로 추가했어요. 이 유형은 ${added.data.counts[result.typeCode]}명이에요.`,
        );
      } else if (added.reason === 'full') {
        panelMessage = {
          tone: 'error',
          text: '학급 인원이 이미 가득 찼어요. 우리 반 분포 화면에서 인원 수를 늘리거나 분포를 초기화한 뒤 다시 시도해 주세요.',
        };
        syncClassPanel();
        toast('학급 인원이 가득 차서 추가하지 못했어요.', 'error');
      }
    });

    nextBtn.addEventListener('click', () => {
      // 다음 학생을 위해 현재 결과 세션과 지난 학생의 별명을 지운다. 학급 카운트는 유지한다.
      store.clearActiveSession();
      try {
        store.updateSettings({ nickname: '' });
      } catch {
        // 무시
      }
      navigate('/home');
    });

    syncClassPanel();
    stopClassSync = store.subscribe(() => {
      syncClassPanel();
      // 글자 크기 설정이 바뀌면 카드 높이가 달라지므로 다시 맞춘다.
      window.requestAnimationFrame(() => window.dispatchEvent(new Event('resize')));
    });
  }

  announceResult(result, nickname);

  return () => {
    stopFit();
    stopClassSync?.();
  };
}
