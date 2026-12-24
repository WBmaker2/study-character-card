import { store } from '../app/store';
import {
  EXPERIMENT_CUSTOM_MAX,
  EXPERIMENT_PRESETS,
  PRINT_MATERIALS,
  type PrintMode,
} from '../data/teacher-content';
import { contentPack } from '../domain/content';
import { axisCounts, totalParticipants } from '../domain/distribution';
import { announce, escapeHtml, query } from './dom';
import { type IconName, icon } from './icons';
import { toast } from './toast';

const MATERIAL_ICONS: Record<PrintMode, IconName> = {
  poster: 'chart',
  worksheet: 'edit',
  experiment: 'target',
  family: 'message',
};

const DEFAULT_EXPERIMENT_TEXT = '우리 반이 함께 해볼 환경 실험';

/** 인쇄 전용 활동지 요약과 환경 실험 카드 문구를 현재 분포에 맞게 채운다. */
export function syncPrintSheets(): void {
  const data = store.get().classCounts;
  const total = totalParticipants(data.counts);
  const axis = axisCounts(data.counts, contentPack);
  const summaryEl = document.querySelector<HTMLElement>('.print-worksheet-summary');
  if (summaryEl) {
    summaryEl.textContent =
      total === 0
        ? '아직 집계된 분포가 없어요. 인쇄 전에 분포를 모으면 이곳에 요약이 들어가요.'
        : `참여 ${total}명 · 아침형 ${axis.morning.high} · 저녁형 ${axis.morning.low} | 계획형 ${axis.planner.high} · 즉흥형 ${axis.planner.low} | 함께형 ${axis.together.high} · 혼자형 ${axis.together.low}`;
  }
}

export function setPrintExperimentText(text: string): void {
  const el = document.querySelector<HTMLElement>('.print-experiment-text');
  if (el) el.textContent = text.trim() || DEFAULT_EXPERIMENT_TEXT;
}

function printWithMode(mode: PrintMode): void {
  syncPrintSheets();
  document.body.dataset.printMode = mode;
  try {
    window.print();
  } finally {
    delete document.body.dataset.printMode;
  }
}

/** 인쇄 자료 선택 대화상자: 분포 포스터·토론 활동지·환경 실험 카드·가정 안내문. */
export function openPrintMaterialsDialog(): void {
  syncPrintSheets();
  const dialog = document.createElement('dialog');
  dialog.className = 'modal print-materials-modal';
  dialog.setAttribute('aria-labelledby', 'print-materials-title');

  const presetOptions = [
    ...EXPERIMENT_PRESETS.map(
      (preset) => `<option value="${escapeHtml(preset)}">${escapeHtml(preset)}</option>`,
    ),
    '<option value="custom">직접 입력</option>',
  ].join('');

  const materialsHtml = PRINT_MATERIALS.map((material) => {
    const extra =
      material.mode === 'experiment'
        ? `<div class="print-experiment-config">
            <label class="field-label" for="print-experiment-preset">이번 주 환경 실험</label>
            <select class="text-input select-input" id="print-experiment-preset" data-testid="print-experiment-preset">
              ${presetOptions}
            </select>
            <label class="sr-only" for="print-experiment-custom">환경 실험 직접 입력</label>
            <input class="text-input print-experiment-custom" id="print-experiment-custom" data-testid="print-experiment-custom" type="text" maxlength="${EXPERIMENT_CUSTOM_MAX}" placeholder="예: 수업 시작 전 1분 호흡하기" hidden />
            <p class="field-help">카드에 크게 들어갈 문구예요. 직접 입력은 최대 ${EXPERIMENT_CUSTOM_MAX}자까지 쓸 수 있어요. 인쇄하면 이 실험이 ‘이번 주 우리 반 환경 실험’으로 저장돼요.</p>
          </div>`
        : '';
    return `<li class="print-material" data-mode="${material.mode}">
      <div class="print-material-main">
        <span class="print-material-icon" aria-hidden="true">${icon(MATERIAL_ICONS[material.mode])}</span>
        <div class="print-material-copy">
          <h3 class="print-material-title">${escapeHtml(material.title)}</h3>
          <p class="print-material-desc">${escapeHtml(material.description)}</p>
          ${extra}
        </div>
        <button class="btn ${material.mode === 'poster' ? 'btn-primary' : 'btn-secondary'} print-material-btn" type="button" data-print-mode="${material.mode}" data-testid="print-${material.mode}">
          ${icon('printer')}<span>${escapeHtml(material.buttonLabel)}</span>
        </button>
      </div>
    </li>`;
  }).join('');

  dialog.innerHTML = `<div class="modal-card print-materials-card">
    <div class="modal-head">
      <div>
        <p class="modal-kicker">교사용 · A4 인쇄 자료</p>
        <h2 class="modal-title" id="print-materials-title" tabindex="-1">무엇을 인쇄할까요?</h2>
      </div>
      <button type="button" class="icon-close-btn" data-action="close" aria-label="인쇄 자료 닫기">${icon('x')}</button>
    </div>
    <p class="modal-message">모두 A4 한 장에 맞춰 인쇄돼요. 분포 포스터와 토론 활동지에는 지금 화면의 분포가 반영돼요.</p>
    <ul class="print-material-list">${materialsHtml}</ul>
    <div class="modal-actions">
      <button type="button" class="btn btn-secondary" data-action="close">닫기</button>
    </div>
  </div>`;

  document.body.appendChild(dialog);

  const presetSelect = query<HTMLSelectElement>(dialog, '#print-experiment-preset');
  const customInput = query<HTMLInputElement>(dialog, '#print-experiment-custom');

  const chosenExperiment = (): string => {
    if (presetSelect.value === 'custom') {
      return customInput.value.trim() || DEFAULT_EXPERIMENT_TEXT;
    }
    return presetSelect.value || DEFAULT_EXPERIMENT_TEXT;
  };

  const syncExperimentPreview = () => {
    setPrintExperimentText(chosenExperiment());
  };

  presetSelect.addEventListener('change', () => {
    const isCustom = presetSelect.value === 'custom';
    customInput.hidden = !isCustom;
    if (isCustom) {
      customInput.focus();
    } else {
      customInput.value = '';
    }
    syncExperimentPreview();
  });
  customInput.addEventListener('input', syncExperimentPreview);

  // 저장된 이번 주 환경 실험이 있으면 그 실험을 기본값으로 불러온다.
  const storedExperiment = store.get().classExperiment;
  if (storedExperiment) {
    if ((EXPERIMENT_PRESETS as readonly string[]).includes(storedExperiment.text)) {
      presetSelect.value = storedExperiment.text;
      customInput.hidden = true;
    } else {
      presetSelect.value = 'custom';
      customInput.hidden = false;
      customInput.value = storedExperiment.text;
    }
  } else {
    customInput.hidden = true;
  }
  // 대화상자를 열 때 기본 프리셋 문구를 인쇄 카드에 반영해 둔다.
  syncExperimentPreview();

  const close = () => dialog.close();
  dialog.addEventListener('click', (event) => {
    const target = event.target;
    if (target === dialog) {
      close();
      return;
    }
    if (!(target instanceof Element)) return;
    if (target.closest('[data-action="close"]')) {
      close();
      return;
    }
    const printBtn = target.closest<HTMLButtonElement>('[data-print-mode]');
    if (!printBtn) return;
    const mode = printBtn.dataset.printMode as PrintMode | undefined;
    if (!mode) return;
    if (mode === 'experiment') {
      const text = chosenExperiment();
      setPrintExperimentText(text);
      const outcome = store.setClassExperiment(text);
      if (outcome.ok && outcome.created) {
        toast(`이번 주 우리 반 환경 실험을 ‘${outcome.entry.text}’으로 저장했어요.`, 'success');
        announce(`이번 주 우리 반 환경 실험을 저장했어요. ${outcome.entry.text}`);
      }
    }
    // 인쇄 미리보기/PDF에 대화상자가 찍히지 않도록 먼저 닫고 인쇄한다.
    close();
    printWithMode(mode);
  });
  dialog.addEventListener('close', () => dialog.remove());

  dialog.showModal();
  query<HTMLButtonElement>(dialog, '.icon-close-btn').focus();
}
