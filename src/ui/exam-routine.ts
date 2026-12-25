import { store } from '../app/store';
import { examRoutinesFor } from '../data/exam-routine';
import { contentPack, getType } from '../domain/content';
import { examRoutinePhasesFor } from '../domain/exam-routine';
import { TYPE_CODES, type TypeCode } from '../domain/types';
import { getLocale, pick, t } from '../i18n';
import { appQrBlockHtml } from './app-qr';
import { announce, escapeHtml, query } from './dom';
import { icon } from './icons';
import { stampBadgeHtml } from './stamp';

function isTypeCode(value: unknown): value is TypeCode {
  return typeof value === 'string' && (TYPE_CODES as readonly string[]).includes(value);
}

function resolveInitialType(rawType: string | null | undefined): TypeCode {
  if (isTypeCode(rawType)) return rawType;
  const data = store.get();
  const active = data.activeSession?.result.typeCode;
  if (isTypeCode(active)) return active;
  const latest = data.results[0]?.typeCode;
  if (isTypeCode(latest)) return latest;
  return 'MPT';
}

function checkKey(code: TypeCode, phaseId: string, index: number): string {
  return `${code}:${phaseId}:${index}`;
}

/**
 * 시험 기간 루틴 카드 화면(#/exam-routine).
 * 유형별 3단계 체크리스트를 보여 주고, 체크 상태는 화면에서만 쓰며 저장하지 않는다.
 */
export function renderExamRoutine(
  root: HTMLElement,
  options: { type?: string | null } = {},
): () => void {
  let typeCode: TypeCode = resolveInitialType(options.type);
  const checked = new Set<string>();
  const theme = store.get().settings.theme;

  const typeOptions = TYPE_CODES.map((code) => {
    const type = getType(code);
    return `<label class="exam-type-option">
      <input type="radio" name="exam-type" value="${code}" data-testid="exam-type-${code}" ${code === typeCode ? 'checked' : ''} />
      <span class="exam-type-body"><strong>${code}</strong><span>${escapeHtml(type.name)}</span></span>
    </label>`;
  }).join('');

  root.innerHTML = `
    <div class="page exam-page">
      <header class="exam-head">
        <div class="exam-head-copy">
          <p class="eyebrow"><span class="eyebrow-stamp eyebrow-stamp--blue">${t('골라서 쓰는 팁', 'Pick what helps')}</span><span>${t('시험 기간', 'Exam time')}</span></p>
          <h1 class="exam-title" id="exam-title" tabindex="-1">${t('시험 기간 루틴 카드', 'Exam Routine Card')}</h1>
          <p class="exam-sub">${t('시험 3일 전부터 당일까지, 내 유형에 맞는 작은 체크리스트를 골라 보여 줘요. 정답이나 평가가 아니라 골라서 쓰는 팁이에요.', 'From three days before a test to test day, pick a small checklist that fits your type. These are tips to choose from, not answers or grades.')}</p>
        </div>
        <a class="btn btn-ghost exam-home-link" href="#/home">${icon('home')}<span>${t('홈으로', 'Home')}</span></a>
      </header>

      <section class="exam-picker" aria-labelledby="exam-picker-title">
        <h2 class="field-label" id="exam-picker-title">${t('내 유형 고르기', 'Choose your type')}</h2>
        <div class="exam-type-options" role="radiogroup" aria-label="${t('유형 고르기', 'Choose a type')}">${typeOptions}</div>
      </section>

      <div class="exam-layout">
        <div class="exam-card-slot" data-exam-card-slot></div>
        <aside class="panel exam-side">
          <h2 class="panel-title">${icon('printer')}<span>${t('인쇄하고 체크해요', 'Print and check off')}</span></h2>
          <p class="panel-text">${t('지금 고른 유형의 루틴 카드를 A4 한 장으로 인쇄해요. 인쇄물에는 고른 유형과 세 단계 체크리스트, 앱 QR가 담겨요.', 'Print the routine card for the type you chose on one A4 page. It includes your type, the three-phase checklist, and an app QR code.')}</p>
          <button class="btn btn-primary btn-block" id="print-exam" type="button" data-testid="print-exam">${icon('printer')}<span>${t('인쇄(PDF)', 'Print (PDF)')}</span></button>
          <p class="panel-help">${t('화면의 체크 표시는 이 화면에서만 쓰이고 저장되지 않아요. 결과 카드의 유형·점수와도 따로 관리돼요.', 'Check marks on this screen are only for this visit and are not saved. They stay separate from the type and scores on your result card.')}</p>
          <p class="panel-help">${icon('info')}<span>${t('잘 맞는 항목만 골라 써도 충분해요. 모든 항목을 다 하지 않아도 괜찮아요.', 'Pick only the tips that fit you. You do not have to do every item.')}</span></p>
        </aside>
      </div>

      <div data-exam-print-slot></div>
    </div>
  `;

  const pageEl = query<HTMLElement>(root, '.exam-page');
  const cardSlot = query<HTMLElement>(root, '[data-exam-card-slot]');
  const printSlot = query<HTMLElement>(root, '[data-exam-print-slot]');

  const renderCard = () => {
    const routine = examRoutinesFor(getLocale())[typeCode];
    const type = getType(typeCode);
    const phases = examRoutinePhasesFor(getLocale())
      .map((phase) => {
        const items = routine[phase.id]
          .map((item, index) => {
            const inputId = `exam-${typeCode}-${phase.id}-${index}`;
            const key = checkKey(typeCode, phase.id, index);
            return `<li>
            <label class="exam-check-row" for="${inputId}">
              <input type="checkbox" id="${inputId}" data-exam-key="${key}" ${checked.has(key) ? 'checked' : ''} />
              <span class="exam-check-box" aria-hidden="true">${icon('check')}</span>
              <span class="exam-check-text">${escapeHtml(item)}</span>
            </label>
          </li>`;
          })
          .join('');
        return `<section class="exam-phase" data-phase="${phase.id}">
        <h3 class="exam-phase-title"><span class="exam-phase-badge">${escapeHtml(phase.label)}</span></h3>
        <p class="exam-phase-hint">${escapeHtml(phase.hint)}</p>
        <ul class="exam-checklist">${items}</ul>
      </section>`;
      })
      .join('');

    cardSlot.innerHTML = `<article class="exam-card" data-theme="${theme}" data-testid="exam-card" data-type="${typeCode}" aria-labelledby="exam-card-name">
      <header class="exam-card-head">
        ${stampBadgeHtml(typeCode, theme, 'exam-card-stamp')}
        <div class="exam-card-titles">
          <span class="exam-card-code">${typeCode}</span>
          <h2 class="exam-card-name" id="exam-card-name">${escapeHtml(type.name)}</h2>
          <p class="exam-card-alias">"${escapeHtml(type.alias)}"</p>
        </div>
      </header>
      <div class="exam-phases">${phases}</div>
      <footer class="exam-card-foot">
        <span class="exam-card-foot-mark" aria-hidden="true"></span>
        <p>${t('재미로 보는 공부 습관 힌트 · 시험 기간에 골라서 써 보는 루틴이에요.', 'A fun study-habit hint · A routine to pick and try during exam time.')}</p>
      </footer>
    </article>`;
  };

  const renderPrintSheet = () => {
    const routine = examRoutinesFor(getLocale())[typeCode];
    const type = getType(typeCode);
    const phases = examRoutinePhasesFor(getLocale())
      .map((phase) => {
        const items = routine[phase.id]
          .map(
            (item) =>
              `<li><span class="print-exam-box" aria-hidden="true"></span><span>${escapeHtml(item)}</span></li>`,
          )
          .join('');
        return `<section class="print-exam-phase">
        <h3>${escapeHtml(phase.label)}</h3>
        <p class="print-exam-hint">${escapeHtml(phase.hint)}</p>
        <ul>${items}</ul>
      </section>`;
      })
      .join('');
    const printKicker = pick(
      ['공부 캐릭터 카드', '시험 기간'],
      ['Study Character Cards', 'Exam time'],
    ).join(' · ');

    printSlot.innerHTML = `<section class="print-sheet print-exam-routine" aria-hidden="true" data-testid="print-exam-routine">
      <header class="print-sheet-head">
        <p class="print-sheet-kicker">${escapeHtml(printKicker)}</p>
        <h2 class="print-sheet-title">${t('시험 기간 루틴 카드', 'Exam Routine Card')}</h2>
        <p class="print-exam-meta"><span class="print-exam-code">${typeCode}</span><strong>${escapeHtml(type.name)}</strong><span>${escapeHtml(type.alias)}</span></p>
      </header>
      <div class="print-exam-phases">${phases}</div>
      <div class="print-sheet-footer">
        ${appQrBlockHtml('app-qr--print')}
        <p class="print-sheet-foot">${t('재미로 보는 공부 습관 힌트예요. 잘 맞는 항목만 골라 써도 충분하고, 점수나 평가가 아니에요.', 'A fun study-habit hint. Pick only the items that fit you. This is not a score or a grade.')} · ${escapeHtml(contentPack.disclaimer)}</p>
      </div>
    </section>`;
  };

  const refresh = () => {
    renderCard();
    renderPrintSheet();
  };

  refresh();

  pageEl.addEventListener('change', (event) => {
    const target = event.target;
    if (target instanceof HTMLInputElement && target.name === 'exam-type') {
      if (!isTypeCode(target.value) || target.value === typeCode) return;
      typeCode = target.value;
      refresh();
      const type = getType(typeCode);
      const url = `${window.location.pathname}${window.location.search}#/exam-routine?type=${typeCode}`;
      window.history.replaceState(null, '', url);
      announce(
        t(
          `${type.name} 유형의 시험 기간 루틴을 보여 줘요.`,
          `Here is the exam routine for the ${type.name} type.`,
        ),
      );
      return;
    }
    if (target instanceof HTMLInputElement && target.dataset.examKey) {
      if (target.checked) checked.add(target.dataset.examKey);
      else checked.delete(target.dataset.examKey);
    }
  });

  query<HTMLButtonElement>(root, '#print-exam').addEventListener('click', () => {
    document.body.dataset.printMode = 'exam-routine';
    try {
      window.print();
    } finally {
      delete document.body.dataset.printMode;
    }
  });

  query<HTMLElement>(root, '#exam-title').focus({ preventScroll: true });
  announce(
    t(
      '시험 기간 루틴 카드예요. 내 유형을 고르면 세 단계 체크리스트를 보여 줘요.',
      'This is the exam routine card. Choose your type to see a three-step checklist.',
    ),
  );

  return () => {};
}
