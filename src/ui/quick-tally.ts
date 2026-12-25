import { store } from '../app/store';
import { getType } from '../domain/content';
import {
  remainingCapacity,
  sanitizeCount,
  totalParticipants,
  withClassDelta,
} from '../domain/distribution';
import { TYPE_CODES, type TypeCode } from '../domain/types';
import { t } from '../i18n';
import { announce, escapeHtml, query, queryAll } from './dom';
import { icon } from './icons';
import { stampBadgeHtml } from './stamp';

/**
 * 손들기 빠른 집계 대화상자.
 * 유형별 +/− 버튼과 숫자 직접 입력을 제공하고, 바뀌는 즉시 학급 분포에 저장한다.
 */
export function openQuickTallyDialog(): void {
  const theme = store.get().settings.theme;
  const dialog = document.createElement('dialog');
  dialog.className = 'modal tally-modal';
  dialog.setAttribute('aria-labelledby', 'tally-modal-title');
  dialog.setAttribute('aria-describedby', 'tally-modal-desc');

  const rows = TYPE_CODES.map((code) => {
    const type = getType(code);
    return `<li class="tally-row" data-code="${code}">
      ${stampBadgeHtml(code, theme, 'tally-stamp')}
      <div class="tally-info">
        <span class="tally-code">${escapeHtml(code)}</span>
        <span class="tally-name">${escapeHtml(type.name)}</span>
      </div>
      <div class="stepper" role="group" aria-label="${escapeHtml(t(`${type.name} 인원 세기`, `Count ${type.name}`))}">
        <button class="stepper-btn stepper-btn--minus" type="button" data-action="minus" data-code="${code}" aria-label="${escapeHtml(t(`${type.name} 한 명 빼기`, `Decrease ${type.name} by 1`))}">${icon('minus')}</button>
        <input class="stepper-input" type="text" inputmode="numeric" pattern="[0-9]*" maxlength="3" value="0" data-action="input" data-code="${code}" aria-label="${escapeHtml(t(`${type.name} 인원 수`, `${type.name} student count`))}" />
        <button class="stepper-btn stepper-btn--plus" type="button" data-action="plus" data-code="${code}" aria-label="${escapeHtml(t(`${type.name} 한 명 추가`, `Increase ${type.name} by 1`))}">${icon('plus')}</button>
      </div>
    </li>`;
  }).join('');

  dialog.innerHTML = `<div class="modal-card tally-card">
    <div class="modal-head">
      <div>
        <p class="modal-kicker">${t('교사용 · 한 기기 집계', 'For teachers · Single-device tally')}</p>
        <h2 class="modal-title" id="tally-modal-title">${t('손들기 빠른 집계', 'Quick hand-raise tally')}</h2>
      </div>
      <button type="button" class="icon-close-btn" data-action="close" aria-label="${t('손들기 빠른 집계 닫기', 'Close quick hand-raise tally')}">${icon('x')}</button>
    </div>
    <p class="modal-message" id="tally-modal-desc">${t('학생이 손을 들면 그 유형의 <strong>+</strong> 버튼을 눌러 세어 보세요. 숫자를 직접 고쳐도 돼요.', 'When a student raises their hand, press the <strong>+</strong> button for that type to count them. You can also type the number directly.')}</p>
    <p class="tally-summary" data-tally-summary role="status" aria-live="polite"></p>
    <p class="tally-message" data-tally-message role="status" aria-live="polite"></p>
    <ul class="tally-list">${rows}</ul>
    <div class="modal-actions">
      <button type="button" class="btn btn-secondary" id="undo-tally" data-testid="undo-tally" disabled>${icon('undo')}<span>${t('방금 집계 되돌리기', 'Undo last tally')}</span></button>
      <button type="button" class="btn btn-primary" data-action="close">${t('분포 보기', 'View distribution')}</button>
    </div>
  </div>`;

  document.body.appendChild(dialog);

  const summaryEl = query<HTMLElement>(dialog, '[data-tally-summary]');
  const messageEl = query<HTMLElement>(dialog, '[data-tally-message]');
  const undoBtn = query<HTMLButtonElement>(dialog, '#undo-tally');
  const plusButtons = queryAll<HTMLButtonElement>(dialog, '[data-action="plus"]');
  const rowByCode = (code: TypeCode) =>
    query<HTMLElement>(dialog, `.tally-row[data-code="${code}"]`);

  let message = '';

  const refresh = () => {
    const data = store.get().classCounts;
    const total = totalParticipants(data.counts);
    const remaining = remainingCapacity(data);
    const capText =
      data.total > 0
        ? remaining === 0
          ? t(
              `학급 인원 ${data.total}명을 모두 채웠어요.`,
              `The class size of ${data.total} is full.`,
            )
          : t(
              `학급 인원 ${data.total}명 중 ${remaining}명 남았어요.`,
              `${remaining} of ${data.total} spots left.`,
            )
        : t(
            '학급 인원은 분포 화면에서 정할 수 있어요. (0명이면 제한 없음)',
            'Set the class size on the distribution screen. (0 means no limit)',
          );
    summaryEl.textContent = t(
      `지금까지 ${total}명 집계 · ${capText}`,
      `${total} ${total === 1 ? 'student' : 'students'} counted so far · ${capText}`,
    );
    messageEl.textContent = message;
    messageEl.classList.toggle('is-visible', message.length > 0);
    undoBtn.disabled = !store.canUndoClassChange();

    for (const code of TYPE_CODES) {
      const count = data.counts[code];
      const row = rowByCode(code);
      const input = query<HTMLInputElement>(row, '[data-action="input"]');
      const plus = query<HTMLButtonElement>(row, '[data-action="plus"]');
      const minus = query<HTMLButtonElement>(row, '[data-action="minus"]');
      if (document.activeElement !== input) input.value = String(count);
      minus.disabled = count <= 0;
      plus.disabled = remaining !== null && remaining <= 0;
    }
  };

  const adjust = (code: TypeCode, delta: number) => {
    const data = store.get().classCounts;
    const current = data.counts[code];
    if (delta > 0 && remainingCapacity(data) === 0) {
      message = t(
        `학급 인원 ${data.total}명을 모두 채웠어요. 인원 수를 늘리거나 분포를 초기화한 뒤 다시 세어 주세요.`,
        `The class size of ${data.total} is full. Raise the class size or reset the distribution, then count again.`,
      );
      refresh();
      return;
    }
    if (delta < 0 && current <= 0) return;
    message = '';
    store.saveClassCounts(withClassDelta(data, code, delta));
  };

  dialog.addEventListener('click', (event) => {
    const target = event.target;
    if (target === dialog) {
      dialog.close();
      return;
    }
    if (!(target instanceof Element)) return;
    if (target.closest('#undo-tally')) {
      if (store.undoClassChange()) {
        message = t('방금 한 집계를 되돌렸어요.', 'Undid the last tally change.');
        refresh();
        announce(t('방금 한 집계를 되돌렸어요.', 'Undid the last tally change.'));
      }
      return;
    }
    const actionEl = target.closest<HTMLElement>('[data-action]');
    if (!actionEl) return;
    const action = actionEl.dataset.action;
    if (action === 'close') {
      dialog.close();
      return;
    }
    const code = actionEl.dataset.code as TypeCode | undefined;
    if (!code) return;
    if (action === 'plus') adjust(code, 1);
    else if (action === 'minus') adjust(code, -1);
  });

  dialog.addEventListener('change', (event) => {
    const target = event.target;
    if (!(target instanceof HTMLInputElement) || target.dataset.action !== 'input') return;
    const code = target.dataset.code as TypeCode;
    const data = store.get().classCounts;
    const raw = target.value.trim();
    const parsed = /^\d+$/.test(raw) ? Number(raw) : Number.NaN;
    if (!Number.isInteger(parsed) || parsed < 0 || parsed > 999) {
      message = t('0 이상의 정수로 넣어 주세요.', 'Enter a whole number of 0 or more.');
      target.value = String(data.counts[code]);
      refresh();
      return;
    }
    const delta = sanitizeCount(parsed) - data.counts[code];
    if (delta > 0 && remainingCapacity(data) !== null && delta > (remainingCapacity(data) ?? 0)) {
      const room = remainingCapacity(data) ?? 0;
      message =
        room === 0
          ? t(
              `학급 인원 ${data.total}명을 모두 채웠어요.`,
              `The class size of ${data.total} is full.`,
            )
          : t(
              `학급 인원 ${data.total}명을 넘을 수 없어요. ${room}명 더 넣을 수 있어요.`,
              `Cannot go over the class size of ${data.total}. You can add ${room} more.`,
            );
      target.value = String(data.counts[code]);
      refresh();
      return;
    }
    message = '';
    if (delta !== 0) {
      store.saveClassCounts(withClassDelta(data, code, delta));
      target.value = String(sanitizeCount(parsed));
    } else {
      target.value = String(data.counts[code]);
      refresh();
    }
  });

  // 입력 중에는 숫자만 남긴다.
  dialog.addEventListener('input', (event) => {
    const target = event.target;
    if (target instanceof HTMLInputElement && target.dataset.action === 'input') {
      target.value = target.value.replace(/[^\d]/g, '').slice(0, 3);
    }
  });

  dialog.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' && event.target instanceof HTMLInputElement) {
      event.preventDefault();
      event.target.blur();
    }
  });

  const unsubscribe = store.subscribe(refresh);
  dialog.addEventListener('close', () => {
    unsubscribe();
    dialog.remove();
  });

  refresh();
  dialog.showModal();
  // 손들기 집계를 바로 시작할 수 있도록 첫 번째 '+' 버튼에 초점을 둔다. (학급 인원이 가득 차 있으면 '분포 보기'로)
  const firstEnabledPlus = plusButtons.find((button) => !button.disabled);
  (firstEnabledPlus ?? dialog.querySelector<HTMLButtonElement>('.modal-actions .btn'))?.focus();
}
