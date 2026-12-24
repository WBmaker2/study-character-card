import { navigate } from '../app/router';
import { store } from '../app/store';
import { compareResults, findPreviousResult, type ResultComparison } from '../domain/comparison';
import { contentPack, getType, getTypeCopy, getTypeOrNull } from '../domain/content';
import { totalParticipants } from '../domain/distribution';
import { daysUntilDue, isExperimentDue } from '../domain/experiments';
import { validateNickname } from '../domain/nickname';
import { readAllAxes } from '../domain/scoring';
import { decodeResultShare, type SharedResult } from '../domain/share-code';
import {
  CARD_THEME_LABELS,
  CARD_THEMES,
  type CardTheme,
  type CharacterType,
  EXPLANATION_TONE_LABELS,
  type TestResult,
  TONES,
  type Tone,
} from '../domain/types';
import { createLiveRoomClient, getLiveRoomAvailability } from '../realtime/room';
import { announce, escapeHtml, formatDateKo, isIosLike, isMobileDevice, query } from './dom';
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
  type CardPng,
  canShareImage,
  copyTextSummary,
  generateCardPng,
  isGalleryShareAvailable,
  saveCardPng,
  saveCardToGallery,
  shareCardImage,
} from './share';
import { openResultShareDialog } from './share-qr-dialog';
import { toast } from './toast';

interface ResultView {
  result: TestResult;
  type: CharacterType;
  isActive: boolean;
  isHistory: boolean;
  isShared: boolean;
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

type ResolvedView =
  | ResultView
  | 'not-found'
  | 'empty'
  | 'invalid-share'
  | { oldVersion: TestResult }
  | { shared: SharedResult };

function resolveView(at: number | null, sharedCode?: string | null): ResolvedView {
  const data = store.get();

  // QR·링크로 전달받은 카드 (#/result?d=...)
  if (sharedCode !== undefined && sharedCode !== null) {
    const decoded = decodeResultShare(sharedCode);
    if (!decoded) return 'invalid-share';
    const type = getTypeOrNull(decoded.result.typeCode);
    if (!type) return 'invalid-share';
    return { shared: decoded };
  }

  if (at !== null) {
    const saved = data.results.find((item) => item.answeredAt === at);
    if (!saved) return 'not-found';
    const type = getTypeOrNull(saved.typeCode);
    if (!type || saved.contentVersion !== contentPack.version) return { oldVersion: saved };
    return { result: saved, type, isActive: false, isHistory: true, isShared: false };
  }

  const active = data.activeSession;
  if (active) {
    const type = getTypeOrNull(active.result.typeCode);
    if (!type || active.result.contentVersion !== contentPack.version) {
      return { oldVersion: active.result };
    }
    return { result: active.result, type, isActive: true, isHistory: false, isShared: false };
  }

  // 현재 결과 세션이 없으면 지난 결과를 임의로 보여 주지 않는다.
  // (기기를 넘겨 쓰는 교실에서 '다음 학생 시작' 뒤 브라우저 뒤로가기로 이전 학생 카드가 보이지 않도록)
  // 지난 결과는 홈의 '지난 결과 보기'에서 #/result?at=... 형태로 연다.
  return 'empty';
}

function renderFallback(
  root: HTMLElement,
  kind: 'empty' | 'not-found' | 'old-version' | 'invalid-share',
  oldResult?: TestResult,
): void {
  const saved = oldResult ?? store.get().results[0];
  const heading =
    kind === 'old-version'
      ? '지난 결과는 이전 버전이에요'
      : kind === 'invalid-share'
        ? '전달받은 카드를 읽을 수 없어요'
        : kind === 'not-found'
          ? '지난 결과를 찾을 수 없어요'
          : '표시할 결과 카드가 없어요';
  const message =
    kind === 'old-version'
      ? `이 결과는 예전 버전의 카드예요.${saved ? ` (${saved.typeCode} · ${formatDateKo(saved.answeredAt)})` : ''} 지금 버전으로 다시 테스트하면 새 카드를 만들 수 있어요.`
      : kind === 'invalid-share'
        ? '링크가 잘렸거나 오래된 카드일 수 있어요. 링크를 다시 받거나 새로 테스트해 카드를 만들어 보세요.'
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
      (axis) => `<tr data-testid="axis-table-${axis.axis}">
        <th scope="row">${escapeHtml(axis.highLabel)} · ${escapeHtml(axis.lowLabel)}</th>
        <td class="axis-table-raw">${escapeHtml(axis.rawText)}</td>
        <td><strong>${escapeHtml(axis.leaningLabel)} 쪽</strong> <span class="axis-table-score">${axis.leaningScore}/9</span></td>
      </tr>`,
    )
    .join('');
}

function comparisonPanelHtml(comparison: ResultComparison): string {
  const sameType = !comparison.typeChanged;
  const rows = comparison.axes
    .map((axis) => {
      const direction = axis.delta > 0 ? 'is-up' : axis.delta < 0 ? 'is-down' : 'is-same';
      return `<li class="compare-row" data-testid="compare-${axis.axis}">
        <span class="compare-axis">${escapeHtml(axis.highLabel)} · ${escapeHtml(axis.lowLabel)}</span>
        <span class="compare-scores">${axis.previous} → ${axis.current}</span>
        <span class="compare-delta ${direction}">${escapeHtml(axis.deltaLabel)}</span>
      </li>`;
    })
    .join('');
  return `<section class="panel panel--compare" aria-labelledby="compare-title" data-testid="compare-panel">
    <h2 class="panel-title" id="compare-title">${icon('chart')}<span>지난 결과와 비교</span></h2>
    <p class="compare-types">
      ${
        sameType
          ? `<span>지난번과 같은 유형이에요. <strong>${escapeHtml(comparison.previousTypeName)} (${escapeHtml(comparison.previousTypeCode)})</strong></span>`
          : `<span class="compare-type-before">${escapeHtml(comparison.previousTypeName)} (${escapeHtml(comparison.previousTypeCode)})</span>
             <span class="compare-arrow" aria-hidden="true">${icon('arrowRight')}</span>
             <strong class="compare-type-after">${escapeHtml(comparison.currentTypeName)} (${escapeHtml(comparison.currentTypeCode)})</strong>`
      }
    </p>
    <ul class="compare-list">${rows}</ul>
    <p class="panel-note">점수가 달라진 건 성장이나 퇴보가 아니에요. 그날의 상황과 컨디션에 따른 차이일 수 있어요.</p>
    <p class="panel-note panel-note--muted">비교는 왼쪽(아침·계획·함께) 성향 점수 0~9점을 기준으로 해요.</p>
  </section>`;
}

export function renderResult(
  root: HTMLElement,
  options: { at?: number | null; sharedCode?: string | null } = {},
): () => void {
  const at = options.at ?? null;
  const view = resolveView(at, options.sharedCode);

  if (typeof view === 'object' && 'oldVersion' in view) {
    renderFallback(root, 'old-version', view.oldVersion);
    return () => {};
  }
  if (typeof view === 'object' && 'shared' in view) {
    return renderResultView(root, {
      result: view.shared.result,
      type: getTypeOrNull(view.shared.result.typeCode) ?? getType(view.shared.result.typeCode),
      isActive: false,
      isHistory: false,
      isShared: true,
      shared: view.shared,
    });
  }
  if (view === 'not-found' || view === 'empty' || view === 'invalid-share') {
    renderFallback(root, view);
    return () => {};
  }

  return renderResultView(root, view);
}

function renderResultView(
  root: HTMLElement,
  view: ResultView & { shared?: SharedResult },
): () => void {
  const { result, type, isActive, isHistory, isShared } = view;
  const data = store.get();
  let theme: CardTheme = view.shared ? view.shared.theme : data.settings.theme;
  let tone: Tone = view.shared ? view.shared.tone : data.settings.tone;
  // 지난 결과에는 이전에 쓰던 별명을 붙이지 않는다. (기기 공유 시 다른 학생의 별명이 섞이지 않도록)
  // 전달받은 카드는 링크에 담겨 온 별명·테마·말투를 그대로 보여 준다.
  let nickname = view.shared ? view.shared.nickname : isHistory ? '' : data.settings.nickname;
  let showDate = true;
  let panelMessage: { tone: 'info' | 'error'; text: string } | null = null;
  let saveBusy = false;
  let shareBusy = false;

  const previousResult = isShared ? null : findPreviousResult(result, data.results);
  const comparison = previousResult ? compareResults(previousResult, result) : null;
  const initialCopy = getTypeCopy(type, tone);

  const shareSupported = canShareImage();
  // 휴대폰에서는 'PNG 저장' 대신 공유 시트를 열어 사진함(사진 앱)에 저장하는 흐름을 쓴다.
  const gallerySave = isGalleryShareAvailable();
  const saveButtonLabel = gallerySave ? '사진함에 저장' : 'PNG 저장';
  const saveModeHelp = gallerySave
    ? '공유 시트에서 <strong>이미지 저장</strong>을 고르면 사진 앱에 저장돼요.'
    : isMobileDevice() && isIosLike()
      ? '저장을 누르면 이미지가 열려요. 이미지를 길게 눌러 사진에 저장할 수 있어요.'
      : '';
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

  const toneOptions = TONES.map((item) => {
    const checked = item === tone;
    return `<label class="segmented-option">
      <input type="radio" name="explanation-tone" value="${item}" data-testid="tone-${item}" ${checked ? 'checked' : ''} />
      <span>${EXPLANATION_TONE_LABELS[item]}</span>
    </label>`;
  }).join('');

  const modeLabel = isActive ? 'active' : isHistory ? 'history' : 'shared';
  const eyebrowStamp = isShared ? '전달받은 카드' : isHistory ? '지난 카드' : '카드 완성';
  const eyebrowNote = isShared
    ? '다른 기기에서 옮김'
    : isHistory
      ? '이 기기에 저장됨'
      : '오늘의 공부 캐릭터';

  root.innerHTML = `
    <div class="page result-page" data-result-mode="${modeLabel}" data-tone="${tone}">
      <header class="result-head">
        <div class="result-head-copy">
          <p class="eyebrow">
            <span class="eyebrow-stamp eyebrow-stamp--blue">${eyebrowStamp}</span>
            <span>${eyebrowNote}</span>
          </p>
          <h1 class="result-title" id="result-title" tabindex="-1" data-testid="result-title">
            <span class="result-code">${escapeHtml(type.code)}</span>
            <span class="result-name" data-testid="result-name">${escapeHtml(type.name)}</span>
          </h1>
          <p class="result-sub">카드를 꾸미고 저장한 뒤, 오늘 해볼 실험 하나를 골라 실천해 봐요. 결과는 오늘 컨디션에 따라 달라질 수 있어요.</p>
        </div>
        <a class="btn btn-ghost result-home-link" href="#/home">${icon('home')}<span>홈으로</span></a>
      </header>

      <div class="result-layout">
        <section class="card-column" aria-label="공부 캐릭터 카드 미리보기">
          <div class="card-fit" data-card-fit>
            <div class="card-scaler" data-card-scaler>
              <div class="card-scale" data-card-scale>
                ${renderCardFace(result, { theme, tone })}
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

            <fieldset class="field">
              <legend class="field-label">설명 말투</legend>
              <div class="segmented tone-segmented">${toneOptions}</div>
              <p class="field-help">같은 유형이라도 설명·팁·실험 문구가 말투에 맞게 바뀌어요. 카드와 요약에 바로 반영돼요.</p>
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
              <button class="btn btn-primary" id="save-png" type="button" data-testid="save-png" data-mode="${gallerySave ? 'gallery' : 'file'}"${saveModeHelp ? ' aria-describedby="save-mode-help"' : ''}>
                <span class="btn-icon">${icon(gallerySave ? 'image' : 'download')}</span><span class="btn-label">${saveButtonLabel}</span>
              </button>
              <button class="btn btn-secondary" id="print-card" type="button" data-testid="print-card">
                <span class="btn-icon">${icon('printer')}</span><span class="btn-label">인쇄(PDF)</span>
              </button>
              <button class="btn btn-secondary" id="copy-summary" type="button" data-testid="copy-summary">
                <span class="btn-icon">${icon('copy')}</span><span class="btn-label">요약 복사</span>
              </button>
              ${
                shareSupported && !gallerySave
                  ? `<button class="btn btn-secondary" id="share-card" type="button" data-testid="share-card">
                      <span class="btn-icon">${icon('share')}</span><span class="btn-label">이미지 공유</span>
                    </button>`
                  : ''
              }
              <button class="btn btn-secondary" id="share-qr" type="button" data-testid="share-qr">
                <span class="btn-icon">${icon('qr')}</span><span class="btn-label">QR로 옮기기</span>
              </button>
            </div>
            ${saveModeHelp ? `<p class="panel-help save-mode-help" id="save-mode-help" data-testid="save-mode-help">${saveModeHelp}</p>` : ''}
            <a class="btn btn-ghost btn-block" id="retake-btn" href="#/test" data-testid="retake">
              ${icon('refresh')}<span>다시 하기</span>
            </a>
          </section>

          <section class="panel panel--experiment" aria-labelledby="experiment-panel-title">
            <h2 class="panel-title" id="experiment-panel-title">${icon('target')}<span>오늘 해볼 실험</span></h2>
            <p class="experiment-panel-text" data-testid="experiment-panel-text">${escapeHtml(initialCopy.todayExperiment)}</p>
            <div class="experiment-panel-actions" data-experiment-panel-actions></div>
            <p class="panel-help" data-experiment-panel-help></p>
          </section>

          ${comparison ? comparisonPanelHtml(comparison) : ''}

          <section class="panel panel--table">
            <h2 class="panel-title">${icon('compass')}<span>세 축 점수 한눈에 보기</span></h2>
            <table class="axis-table">
              <caption class="sr-only">세 가지 공부 성향 축의 점수. 왼쪽(아침·계획·함께)과 오른쪽(저녁·즉흥·혼자) 점수를 각각 0에서 9점으로 표시하고, 가까운 쪽 점수를 함께 적습니다.</caption>
              <thead>
                <tr><th scope="col">축</th><th scope="col">양쪽 점수</th><th scope="col">가까운 쪽</th></tr>
              </thead>
              <tbody>${axisTableRows(result)}</tbody>
            </table>
            <p class="panel-note">${escapeHtml(contentPack.disclaimer)} 오늘 컨디션이나 상황에 따라 결과가 달라질 수 있어요. 점수는 나를 평가하는 값이 아니에요.</p>
            <a class="text-link result-exam-link" href="#/exam-routine?type=${escapeHtml(result.typeCode)}" data-testid="open-exam-routine">${icon('calendar')}<span>시험 기간 루틴 카드 보기</span></a>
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
                  <div class="live-submit-area" data-live-submit-area hidden>
                    <p class="panel-text">여러 기기 실시간 방(<strong data-live-room-code></strong>)에 이 카드의 유형(<strong>${escapeHtml(type.code)}</strong>)만 익명으로 보내요. 이름·점수·답변은 보내지 않아요.</p>
                    <button class="btn btn-secondary btn-block" id="live-submit" type="button" data-testid="live-submit"><span class="btn-label">실시간 분포에 익명으로 보내기</span></button>
                    <p class="class-add-status" id="live-submit-status" data-testid="live-submit-status" role="status"></p>
                  </div>
                  <div class="class-add-links">
                    <a class="text-link" href="#/class" data-testid="result-go-class">우리 반 분포 보기${icon('arrowRight')}</a>
                    <button class="btn btn-secondary btn-next-student btn-pulse" id="next-student" type="button" data-testid="next-student" hidden>
                      ${icon('arrowRight')}<span>다음 학생 시작</span>
                    </button>
                  </div>
                </section>`
              : `<section class="panel panel--past">
                  <p class="panel-past-text">${icon('calendar')}<span>${
                    isShared
                      ? '다른 기기에서 전달받은 카드예요. 학급 분포에는 새 테스트 결과 화면에서만 익명으로 추가할 수 있어요.'
                      : '지난 결과 카드예요. 학급 분포에는 새 테스트 결과 화면에서만 익명으로 추가할 수 있어요.'
                  }</span></p>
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
  let cardEl = query<HTMLElement>(root, '[data-testid="character-card"]');
  const titleEl = query<HTMLElement>(root, '#result-title');
  titleEl.focus({ preventScroll: true });

  applyCardNickname(cardEl, nickname);
  applyCardDate(cardEl, result.answeredAt, showDate);
  let stopFit = setupCardFit(fitEl, scalerEl, scaleEl, cardEl);

  // --- 휴대폰 사진함 저장(공유 시트)용 PNG 미리 만들기 ---
  // 탭한 뒤 PNG를 만들면 사용자 활성화가 만료될 수 있어, 결과 화면이 안정된 뒤 미리 만들어 둔다.
  let galleryPng: CardPng | null = null;
  let galleryPngKey = '';
  let galleryPrewarmBusy = false;
  let galleryPrewarmTimer: number | null = null;
  const galleryKey = (): string =>
    [
      result.typeCode,
      result.answeredAt,
      theme,
      tone,
      nickname,
      showDate ? '1' : '0',
      store.get().settings.fontSize,
    ].join('|');
  const cancelGalleryPrewarm = () => {
    if (galleryPrewarmTimer !== null) {
      window.clearTimeout(galleryPrewarmTimer);
      galleryPrewarmTimer = null;
    }
  };
  const scheduleGalleryPrewarm = (delay = 800) => {
    if (!gallerySave) return;
    if (galleryPng && galleryPngKey === galleryKey()) return;
    cancelGalleryPrewarm();
    galleryPrewarmTimer = window.setTimeout(() => {
      galleryPrewarmTimer = null;
      if (!gallerySave || !cardEl.isConnected) return;
      if (galleryPrewarmBusy) {
        scheduleGalleryPrewarm(500);
        return;
      }
      const keyAtStart = galleryKey();
      if (galleryPng && galleryPngKey === keyAtStart) return;
      galleryPrewarmBusy = true;
      generateCardPng(cardEl, result)
        .then((png) => {
          galleryPrewarmBusy = false;
          if (!cardEl.isConnected) return;
          if (galleryKey() === keyAtStart) {
            galleryPng = png;
            galleryPngKey = keyAtStart;
          } else {
            syncGalleryPrewarm();
          }
        })
        .catch(() => {
          galleryPrewarmBusy = false;
        });
    }, delay);
  };
  function syncGalleryPrewarm(): void {
    if (!gallerySave) return;
    if (galleryPngKey !== galleryKey()) {
      galleryPng = null;
      galleryPngKey = '';
    }
    scheduleGalleryPrewarm();
  }
  scheduleGalleryPrewarm();

  // 설명 말투가 바뀌면 카드 내용이 여러 곳 바뀌므로 카드 DOM을 다시 그리고 높이를 다시 맞춘다.
  const refreshCardFace = () => {
    stopFit();
    scaleEl.innerHTML = renderCardFace(result, { theme, tone });
    cardEl = query<HTMLElement>(root, '[data-testid="character-card"]');
    applyCardNickname(cardEl, nickname);
    applyCardDate(cardEl, result.answeredAt, showDate);
    stopFit = setupCardFit(fitEl, scalerEl, scaleEl, cardEl);
    syncGalleryPrewarm();
  };

  // --- 오늘 해볼 실험 저장 패널 ---
  const experimentTextEl = query<HTMLElement>(root, '[data-testid="experiment-panel-text"]');
  const experimentActionsEl = query<HTMLElement>(root, '[data-experiment-panel-actions]');
  const experimentHelpEl = query<HTMLElement>(root, '[data-experiment-panel-help]');

  const syncExperimentPanel = () => {
    const copy = getTypeCopy(type, tone);
    experimentTextEl.textContent = copy.todayExperiment;
    const entry = store
      .get()
      .experiments.find((item) => item.sourceAnsweredAt === result.answeredAt);
    if (!entry) {
      experimentActionsEl.innerHTML = `<button class="btn btn-secondary btn-block" id="save-experiment" type="button" data-testid="save-experiment">
        ${icon('book')}<span>이 실험 해보기</span>
      </button>`;
      experimentHelpEl.textContent =
        '실험 노트에 저장해 두고 3일 뒤에 스스로 돌아볼 수 있어요. 이 기기에만 저장되고, 점수나 순위는 없어요.';
      return;
    }
    experimentActionsEl.innerHTML = `<a class="btn btn-secondary btn-block" href="#/experiments" data-testid="open-experiment-note">
      ${icon('book')}<span>실험 노트에서 보기</span>
    </a>`;
    if (entry.status === 'done') {
      experimentHelpEl.textContent = '이미 해낸 실험으로 실험 노트에 기록되어 있어요.';
    } else if (isExperimentDue(entry)) {
      experimentHelpEl.textContent = `${formatDateKo(entry.createdAt)}에 저장했어요. 지금 돌아볼 수 있어요.`;
    } else {
      experimentHelpEl.textContent = `${formatDateKo(entry.createdAt)}에 저장했어요. ${Math.max(1, daysUntilDue(entry))}일 뒤에 돌아볼 수 있어요.`;
    }
  };

  experimentActionsEl.addEventListener('click', (event) => {
    const target = event.target;
    if (!(target instanceof Element) || !target.closest('#save-experiment')) return;
    const copy = getTypeCopy(type, tone);
    const added = store.addExperiment({
      typeCode: result.typeCode,
      sourceAnsweredAt: result.answeredAt,
      experiment: copy.todayExperiment,
    });
    syncExperimentPanel();
    if (added.created) {
      toast('실험 노트에 저장했어요. 3일 뒤에 돌아볼게요.', 'success');
      announce('오늘 해볼 실험을 실험 노트에 저장했어요. 3일 뒤에 홈에서 다시 물어볼게요.');
    }
  });

  syncExperimentPanel();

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
    syncGalleryPrewarm();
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
  const themeInputs = Array.from(
    root.querySelectorAll<HTMLInputElement>('input[name="card-theme"]'),
  );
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
      syncGalleryPrewarm();
    });
  });

  // --- 설명 말투 ---
  const resultPageEl = query<HTMLElement>(root, '.result-page');
  const toneInputs = Array.from(
    root.querySelectorAll<HTMLInputElement>('input[name="explanation-tone"]'),
  );
  toneInputs.forEach((input) => {
    input.addEventListener('change', () => {
      if (!input.checked) return;
      tone = input.value as Tone;
      resultPageEl.dataset.tone = tone;
      try {
        store.updateSettings({ tone });
      } catch {
        // 무시
      }
      refreshCardFace();
      syncExperimentPanel();
      announce(
        `설명 말투를 ${EXPLANATION_TONE_LABELS[tone]}로 바꿨어요. 카드와 요약에 반영했어요.`,
      );
    });
  });

  // 설정 대화상자에서 말투·글자 크기를 바꾼 경우에도 카드와 실험 패널을 바로 맞춘다.
  const stopSettingsSync = store.subscribe(() => {
    const nextTone = store.get().settings.tone;
    if (nextTone !== tone) {
      tone = nextTone;
      resultPageEl.dataset.tone = tone;
      toneInputs.forEach((input) => {
        input.checked = input.value === tone;
      });
      refreshCardFace();
      syncExperimentPanel();
    }
    syncGalleryPrewarm();
  });

  // --- 날짜 표시 ---
  const dateCheckbox = query<HTMLInputElement>(root, '#show-date');
  dateCheckbox.addEventListener('change', () => {
    showDate = dateCheckbox.checked;
    applyCardDate(cardEl, result.answeredAt, showDate);
    syncGalleryPrewarm();
  });

  // --- 저장/인쇄/복사/공유 ---
  const saveBtn = query<HTMLButtonElement>(root, '#save-png');
  const saveLabel = saveBtn.querySelector<HTMLElement>('.btn-label');
  const baseSaveLabel = saveButtonLabel;
  const usablePrewarm = (): CardPng | undefined => {
    if (!galleryPng || galleryPngKey !== galleryKey()) return undefined;
    // 한 번 쓴 미리 생성 이미지는 다시 쓰지 않는다. (변경 시 syncGalleryPrewarm이 다시 만든다)
    const png = galleryPng;
    galleryPng = null;
    galleryPngKey = '';
    return png;
  };
  saveBtn.addEventListener('click', async () => {
    if (saveBusy) return;
    saveBusy = true;
    saveBtn.setAttribute('aria-busy', 'true');
    try {
      if (gallerySave) {
        const prebuilt = usablePrewarm();
        if (saveLabel) {
          saveLabel.textContent = prebuilt ? '공유 시트 여는 중…' : '이미지 준비 중…';
        }
        if (!prebuilt) announce('카드 이미지를 만드는 중이에요.');
        const outcome = await saveCardToGallery(cardEl, result, prebuilt);
        if (outcome.ok) {
          galleryPng = outcome.png;
          galleryPngKey = galleryKey();
          toast(
            '공유 시트로 카드를 보냈어요. ‘이미지 저장’을 골랐다면 사진함에 저장됐어요.',
            'success',
          );
          announce(
            '카드를 공유 시트로 보냈어요. 공유 시트에서 이미지 저장을 골랐다면 사진함에 저장됐어요.',
          );
        } else if (outcome.reason === 'cancelled') {
          if (outcome.png) {
            galleryPng = outcome.png;
            galleryPngKey = galleryKey();
          }
          toast('사진함 저장을 취소했어요.', 'info');
          announce('사진함 저장을 취소했어요.');
        } else if (outcome.reason === 'unsupported') {
          // 공유 시트를 쓸 수 없는 환경이면 기존 PNG 저장(다운로드·iOS 안내)으로 대체한다.
          if (saveLabel) saveLabel.textContent = '저장 중…';
          const saved = await saveCardPng(cardEl, result, prebuilt);
          if (saved.ok) {
            toast('PNG 이미지를 저장했어요. 다운로드 폴더를 확인해 주세요.', 'success');
            announce('PNG 이미지를 저장했어요.');
          }
        } else {
          announce(
            '공유 시트를 열지 못했어요. 안내에 따라 이미지를 길게 눌러 저장하거나 인쇄해 주세요.',
          );
        }
        syncGalleryPrewarm();
        return;
      }
      if (saveLabel) saveLabel.textContent = '저장 중…';
      announce('카드 이미지를 만드는 중이에요.');
      const saved = await saveCardPng(cardEl, result);
      if (saved.ok) {
        toast('PNG 이미지를 저장했어요. 다운로드 폴더를 확인해 주세요.', 'success');
        announce('PNG 이미지를 저장했어요.');
      }
    } finally {
      saveBusy = false;
      saveBtn.removeAttribute('aria-busy');
      if (saveLabel) saveLabel.textContent = baseSaveLabel;
    }
  });

  query<HTMLButtonElement>(root, '#print-card').addEventListener('click', () => {
    window.print();
  });

  query<HTMLButtonElement>(root, '#copy-summary').addEventListener('click', async () => {
    const copied = await copyTextSummary(result, { nickname: nickname || undefined, tone });
    if (copied) {
      toast('텍스트 요약을 복사했어요.', 'success');
      announce('텍스트 요약을 클립보드에 복사했어요.');
    }
  });

  query<HTMLButtonElement>(root, '#share-qr').addEventListener('click', () => {
    openResultShareDialog({ result, theme, tone, nickname });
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

    const availability = getLiveRoomAvailability();
    const liveArea = root.querySelector<HTMLElement>('[data-live-submit-area]');
    const liveCodeEl = root.querySelector<HTMLElement>('[data-live-room-code]');
    const liveBtn = root.querySelector<HTMLButtonElement>('#live-submit');
    const liveStatusEl = root.querySelector<HTMLElement>('#live-submit-status');
    const liveCode = store.get().liveJoinCode;
    let liveBusy = false;
    let liveMessage = '';
    let liveMessageTone: 'info' | 'error' = 'info';

    const syncLivePanel = () => {
      if (!liveArea || !liveBtn || !liveStatusEl) return;
      const enabled = availability.available && Boolean(liveCode);
      liveArea.hidden = !enabled;
      if (!enabled || !availability.available || !liveCode) return;
      if (liveCodeEl) liveCodeEl.textContent = liveCode;
      const submitted = store.get().liveSubmitted;
      liveBtn.disabled = submitted || liveBusy;
      const label = liveBtn.querySelector<HTMLElement>('.btn-label');
      if (label) {
        label.textContent = submitted
          ? '보냈어요'
          : liveBusy
            ? '보내는 중…'
            : '실시간 분포에 익명으로 보내기';
      }
      liveStatusEl.classList.toggle(
        'is-error',
        !submitted && liveMessageTone === 'error' && Boolean(liveMessage),
      );
      liveStatusEl.textContent = submitted
        ? '이 카드를 실시간 분포에 익명으로 보냈어요.'
        : liveMessage;
    };

    liveBtn?.addEventListener('click', async () => {
      if (!availability.available || !liveCode || liveBusy) return;
      liveBusy = true;
      liveMessage = '';
      liveMessageTone = 'info';
      syncLivePanel();
      const voterId = store.getOrCreateLiveVoterId();
      const client = createLiveRoomClient(availability);
      const outcome = await client.submit(liveCode, voterId, result.typeCode);
      liveBusy = false;
      if (outcome.ok) {
        store.markLiveSubmitted(true);
        liveMessage = '';
        toast('실시간 분포에 익명으로 보냈어요.', 'success');
        announce(
          `실시간 분포에 ${type.name} 유형을 익명으로 보냈어요. 지금까지 ${outcome.participants}명이 보냈어요.`,
        );
      } else if (outcome.reason === 'duplicate') {
        store.markLiveSubmitted(true);
        liveMessage = '';
      } else if (outcome.reason === 'closed' || outcome.reason === 'not-found') {
        liveMessageTone = 'error';
        liveMessage = '방이 닫혔거나 만료됐어요. 한 기기 집계로 계속할 수 있어요.';
        toast('실시간 방이 닫혀 있어요. 한 기기 집계로 계속해 주세요.', 'error');
      } else {
        liveMessageTone = 'error';
        liveMessage = '보내지 못했어요. 연결을 확인하거나 한 기기 집계로 계속해 주세요.';
        toast('실시간 분포로 보내지 못했어요.', 'error');
      }
      syncLivePanel();
    });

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
        statusEl.textContent =
          '아직 추가하지 않았어요. 버튼을 누르면 이 유형 1명이 익명으로 더해져요.';
      }
    };

    toggleBtn.addEventListener('click', () => {
      const current = store.get().activeSession;
      if (!current) return;
      if (current.added) {
        const removed = store.removeActiveResultFromClass();
        if (removed.ok) {
          panelMessage = {
            tone: 'info',
            text: '추가를 취소했어요. 같은 카드는 다시 한 번만 추가할 수 있어요.',
          };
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
      store.resetLiveVoter();
      try {
        store.updateSettings({ nickname: '' });
      } catch {
        // 무시
      }
      navigate('/home');
    });

    syncClassPanel();
    syncLivePanel();
    stopClassSync = store.subscribe(() => {
      syncClassPanel();
      syncLivePanel();
      // 글자 크기 설정이 바뀌면 카드 높이가 달라지므로 다시 맞춘다.
      window.requestAnimationFrame(() => window.dispatchEvent(new Event('resize')));
    });
  }

  announceResult(result, nickname);

  return () => {
    cancelGalleryPrewarm();
    stopFit();
    stopClassSync?.();
    stopSettingsSync();
  };
}
