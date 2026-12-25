import { contentPack, getType, getTypeCopy } from '../domain/content';
import { readAllAxes } from '../domain/scoring';
import type { AxisScores, CardTheme, TestResult, Tone, TypeCode } from '../domain/types';
import { t } from '../i18n';
import { announce, escapeHtml, formatDateDot } from './dom';
import { characterStampSvg } from './stamp';

export const CARD_FIXED_WIDTH = 360;
export const CARD_DISCLAIMER_SHORT = '재미로 보는 공부 습관 힌트 · 진단 아님';
export function cardDisclaimerShort(): string {
  return t(
    '재미로 보는 공부 습관 힌트 · 진단 아님',
    'A playful study-habit hint · not a diagnosis',
  );
}

export interface CardDisplayOptions {
  theme: CardTheme;
  nickname: string;
  showDate: boolean;
  tone: Tone;
}

/**
 * 결과 카드 한 장의 정적 HTML을 만든다.
 * 별명은 여기에 넣지 않고, 삽입 후 textContent로만 채운다. (HTML/스크립트 입력 차단)
 */
export function renderCardFace(
  result: Pick<TestResult, 'typeCode' | 'scores' | 'answeredAt'>,
  options: Pick<CardDisplayOptions, 'theme'> & Partial<Pick<CardDisplayOptions, 'tone'>>,
): string {
  const type = getType(result.typeCode);
  const copy = getTypeCopy(type, options.tone ?? 'basic');
  const axes = readAllAxes(result.scores, contentPack);
  const code = escapeHtml(type.code);

  const axisRows = axes
    .map((axis) => {
      const high = escapeHtml(axis.highLabel);
      const low = escapeHtml(axis.lowLabel);
      return `<li class="axis-row" data-axis="${axis.axis}" data-score="${axis.score}" data-lean="${axis.isHigh ? 'high' : 'low'}">
        <div class="axis-labels" aria-hidden="true">
          <span class="axis-end axis-end--high">${high}</span>
          <span class="axis-end axis-end--low">${low}</span>
        </div>
        <div class="axis-track" aria-hidden="true">
          <span class="axis-fill"></span>
          <span class="axis-mid"></span>
          <span class="axis-knob"></span>
        </div>
        <p class="axis-score" data-testid="axis-score-${axis.axis}">
          <span class="axis-score-main">${escapeHtml(axis.text)}</span>
          <span class="axis-score-raw">${escapeHtml(axis.rawText)}</span>
          <span class="sr-only">${escapeHtml(t(`. ${axis.leaningLabel} 쪽에 더 가까워요. ${high} ${axis.score}점, ${low} ${9 - axis.score}점이에요.`, `. Closer to the ${axis.leaningLabel} side. ${high} ${axis.score} points, ${low} ${9 - axis.score} points.`))}</span>
        </p>
      </li>`;
    })
    .join('');

  const strengths = type.strengths.map((item) => `<li>${escapeHtml(item)}</li>`).join('');
  const watchOuts = type.watchOuts.map((item) => `<li>${escapeHtml(item)}</li>`).join('');
  const tips = copy.tips.map((item) => `<li>${escapeHtml(item)}</li>`).join('');

  return `<article class="card-face" data-testid="character-card" data-theme="${options.theme}" data-type="${code}" aria-labelledby="card-name">
    <header class="card-head">
      <div class="card-topline">
        <span class="card-kicker">STUDY CHARACTER</span>
        <span class="card-date" data-card-date></span>
      </div>
      <div class="card-hero">
        <div class="card-titles">
          <span class="card-code" data-testid="card-code">${code}</span>
          <h2 class="card-name" id="card-name" data-testid="card-name">${escapeHtml(type.name)}</h2>
          <p class="card-alias">"${escapeHtml(type.alias)}"</p>
        </div>
        <span class="stamp-badge card-stamp" data-card-stamp>${characterStampSvg(result.typeCode, options.theme)}</span>
      </div>
      <p class="card-nickname-line" data-card-nickname-line hidden><span class="card-nickname" data-card-nickname></span><span data-card-nickname-suffix>${escapeHtml(t('님의 카드', "'s card"))}</span></p>
    </header>

    <section class="card-axes" aria-label="${escapeHtml(t('세 가지 공부 성향 축', 'Three study tendency axes'))}">
      <h3 class="card-label">${escapeHtml(t('공부 성향 지도', 'Study tendency map'))}</h3>
      <ul class="axis-list">${axisRows}</ul>
      <p class="card-axis-note">${escapeHtml(t('막대는 왼쪽(아침·계획·함께)에서 센 0~9점 위치예요. 점수는 더 가까운 쪽을 기준으로 9점 만점에 얼마나 가까운지 보여 줘요.', 'The bar shows a 0–9 position counted from the left (Morning, Plan, Together). Scores show how close you are to the nearer side out of 9.'))}</p>
    </section>

    <p class="card-desc">${escapeHtml(copy.description)}</p>

    <section class="card-section card-section--strength">
      <h3 class="card-label"><span class="label-dot label-dot--strength" aria-hidden="true"></span>${escapeHtml(t('강점', 'Strengths'))}</h3>
      <ul class="card-list card-list--strength">${strengths}</ul>
    </section>

    <section class="card-section card-section--watch">
      <h3 class="card-label"><span class="label-dot label-dot--watch" aria-hidden="true"></span>${escapeHtml(t('주의할 점', 'Watch outs'))}</h3>
      <ul class="card-list card-list--watch">${watchOuts}</ul>
    </section>

    <section class="card-section card-section--tips">
      <h3 class="card-label"><span class="label-dot label-dot--tips" aria-hidden="true"></span>${escapeHtml(t('공부 팁', 'Study tips'))}</h3>
      <ol class="card-list card-list--tips">${tips}</ol>
    </section>

    <section class="card-callout card-callout--experiment">
      <h3 class="card-callout-label">${escapeHtml(t('오늘 해볼 실험', "Today's experiment"))}</h3>
      <p>${escapeHtml(copy.todayExperiment)}</p>
    </section>

    <section class="card-callout card-callout--together">
      <h3 class="card-callout-label">${escapeHtml(t('함께 공부할 때', 'Studying together'))}</h3>
      <p>${escapeHtml(copy.togetherTip)}</p>
    </section>

    <footer class="card-foot">
      <span class="card-foot-mark" aria-hidden="true"></span>
      <p class="card-disclaimer">${escapeHtml(cardDisclaimerShort())}</p>
      <p class="card-foot-brand">${escapeHtml(t('공부 캐릭터 카드', 'Study Character Card'))}</p>
    </footer>
  </article>`;
}

/** 사용자 입력 별명은 textContent로만 카드에 넣는다. */
export function applyCardNickname(card: HTMLElement, nickname: string): void {
  const line = card.querySelector<HTMLElement>('[data-card-nickname-line]');
  const nameEl = card.querySelector<HTMLElement>('[data-card-nickname]');
  const suffixEl = card.querySelector<HTMLElement>('[data-card-nickname-suffix]');
  if (!line || !nameEl) return;
  if (suffixEl) suffixEl.textContent = t('님의 카드', "'s card");
  if (nickname) {
    nameEl.textContent = nickname;
    line.hidden = false;
  } else {
    nameEl.textContent = '';
    line.hidden = true;
  }
}

export function applyCardDate(card: HTMLElement, answeredAt: number, showDate: boolean): void {
  const dateEl = card.querySelector<HTMLElement>('[data-card-date]');
  if (!dateEl) return;
  dateEl.textContent = showDate ? formatDateDot(answeredAt) : '';
  dateEl.hidden = !showDate;
}

/** 카드 테마를 바꾸면 CSS 변수(data-theme)와 도장 SVG 색을 함께 바꾼다. */
export function applyCardTheme(card: HTMLElement, typeCode: TypeCode, theme: CardTheme): void {
  card.dataset.theme = theme;
  const stamp = card.querySelector<HTMLElement>('[data-card-stamp]');
  if (stamp) stamp.innerHTML = characterStampSvg(typeCode, theme);
}

/**
 * 카드 고정 폭 360px을 유지하면서, 좁은 화면에서는 시각적으로만 축소해 화면에 맞춘다.
 * PNG 저장은 축소되지 않은 .card-face 원본을 사용한다.
 */
export function setupCardFit(
  fitEl: HTMLElement,
  scalerEl: HTMLElement,
  scaleEl: HTMLElement,
  cardEl: HTMLElement,
): () => void {
  let frame = 0;

  const apply = () => {
    const available = fitEl.clientWidth;
    const naturalHeight = cardEl.offsetHeight;
    if (available <= 0 || naturalHeight <= 0) return;
    const scale = Math.min(1, available / CARD_FIXED_WIDTH);
    scalerEl.style.width = `${Math.round(CARD_FIXED_WIDTH * scale)}px`;
    scalerEl.style.height = `${Math.ceil(naturalHeight * scale)}px`;
    scaleEl.style.transform = `scale(${scale})`;
  };

  const schedule = () => {
    if (frame) cancelAnimationFrame(frame);
    frame = requestAnimationFrame(() => {
      frame = 0;
      apply();
    });
  };

  const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(schedule) : null;
  observer?.observe(fitEl);
  observer?.observe(cardEl);
  window.addEventListener('resize', schedule);
  // 글자 크기 설정 변경 등으로 높이가 바뀔 때를 대비해 몇 번 더 맞춘다.
  window.setTimeout(schedule, 60);
  apply();

  return () => {
    if (frame) cancelAnimationFrame(frame);
    observer?.disconnect();
    window.removeEventListener('resize', schedule);
  };
}

/** 텍스트 요약(클립보드 복사용). 유형 이름·3축 점수·팁 1개·면책 문구를 포함한다. */
export function buildTextSummary(
  result: Pick<TestResult, 'typeCode' | 'scores'>,
  options: { nickname?: string; tone?: Tone } = {},
): string {
  const type = getType(result.typeCode);
  const copy = getTypeCopy(type, options.tone ?? 'basic');
  const axes = readAllAxes(result.scores, contentPack);
  const who = options.nickname ? t(`${options.nickname}님의 `, `${options.nickname}'s `) : '';
  const axisLine = axes.map((axis) => `${axis.text} (${axis.rawText})`).join(' · ');
  return [
    t(
      `[공부 캐릭터 카드] ${who}${type.name} (${type.code})`,
      `[Study Character Card] ${who}${type.name} (${type.code})`,
    ),
    `"${type.alias}"`,
    t(`세 축 점수: ${axisLine}`, `Three-axis scores: ${axisLine}`),
    t(`오늘 해볼 실험: ${copy.todayExperiment}`, `Today's experiment: ${copy.todayExperiment}`),
    t(`공부 팁: ${copy.tips[0]}`, `Study tip: ${copy.tips[0]}`),
    contentPack.disclaimer,
  ].join('\n');
}

/** 결과 화면 진입 시 스크린리더가 유형 이름을 먼저 읽도록 알린다. */
export function announceResult(result: Pick<TestResult, 'typeCode'>, nickname = ''): void {
  const type = getType(result.typeCode);
  announce(
    t(
      `결과 카드가 완성됐어요. ${nickname ? `${nickname}님의 ` : ''}공부 캐릭터는 ${type.name}, ${type.code}예요.`,
      `Your result card is ready. ${nickname ? `${nickname}'s ` : ''}study character is ${type.name}, ${type.code}.`,
    ),
  );
}

export function makeResult(
  typeCode: TypeCode,
  scores: AxisScores,
  answeredAt: number = Date.now(),
): TestResult {
  return { typeCode, scores, answeredAt, contentVersion: contentPack.version };
}
