import { store } from '../app/store';
import { buildExperimentIcs, icsFileName } from '../domain/calendar';
import { getTypeOrNull } from '../domain/content';
import { daysUntilDue, isExperimentDue, MAX_REFLECTION_LENGTH } from '../domain/experiments';
import type { ExperimentEntry } from '../domain/types';
import { announce, escapeHtml, formatDateKo, query } from './dom';
import { icon } from './icons';
import { downloadTextFile } from './share';
import { toast } from './toast';

function typeLabel(entry: ExperimentEntry): string {
  const type = getTypeOrNull(entry.typeCode);
  // 유형 코드는 앞의 칩에 이미 보여 주므로 이름만 돌려준다.
  return type ? type.name : entry.typeCode;
}

function activeCardHtml(entry: ExperimentEntry, now: number): string {
  const due = isExperimentDue(entry, now);
  const days = Math.max(0, daysUntilDue(entry, now));
  const inputId = `reflection-${entry.id}`;
  return `<article class="experiment-card" data-id="${escapeHtml(entry.id)}" data-testid="experiment-active-${entry.sourceAnsweredAt}">
    <div class="experiment-card-head">
      <span class="type-chip">${escapeHtml(entry.typeCode)}</span>
      <span class="experiment-type">${escapeHtml(typeLabel(entry))}</span>
      <span class="experiment-badge ${due ? 'is-due' : ''}">${due ? '돌아볼 시간이에요' : `D-${days}`}</span>
    </div>
    <p class="experiment-card-text">${escapeHtml(entry.experiment)}</p>
    <p class="experiment-card-meta">${escapeHtml(formatDateKo(entry.createdAt))} 저장 · ${escapeHtml(formatDateKo(entry.dueAt))}에 다시 물어봐요</p>
    <div class="experiment-reflection">
      <label class="field-label" for="${inputId}">한 줄 돌아보기 <span class="field-optional">선택 · 최대 ${MAX_REFLECTION_LENGTH}자</span></label>
      <input class="text-input reflection-input" id="${inputId}" type="text" maxlength="${MAX_REFLECTION_LENGTH}" data-action="reflection" data-id="${escapeHtml(entry.id)}" value="${escapeHtml(entry.reflection)}" placeholder="예: 아침에 하니 10분이 금방 갔어요" autocomplete="off" aria-describedby="${inputId}-error" />
      <p class="field-error" id="${inputId}-error" data-error-for="${escapeHtml(entry.id)}" role="alert" hidden></p>
    </div>
    <div class="experiment-card-actions">
      <button class="btn btn-primary" type="button" data-action="complete" data-id="${escapeHtml(entry.id)}" data-testid="complete-experiment">
        ${icon('check')}<span>해냈어요</span>
      </button>
      <button class="btn btn-secondary" type="button" data-action="reschedule" data-id="${escapeHtml(entry.id)}" data-testid="reschedule-experiment">
        ${icon('clock')}<span>조금 더 해볼래요</span>
      </button>
      <button class="btn btn-secondary" type="button" data-action="calendar" data-id="${escapeHtml(entry.id)}" data-testid="calendar-experiment">
        ${icon('calendar')}<span>캘린더에 추가</span>
      </button>
      <button class="btn btn-danger-ghost" type="button" data-action="delete" data-id="${escapeHtml(entry.id)}" aria-label="${escapeHtml(typeLabel(entry))} 실험 삭제" data-testid="delete-experiment">
        ${icon('trash')}<span>삭제</span>
      </button>
    </div>
  </article>`;
}

function doneCardHtml(entry: ExperimentEntry): string {
  return `<article class="experiment-card experiment-card--done" data-id="${escapeHtml(entry.id)}" data-testid="experiment-done-${entry.sourceAnsweredAt}">
    <div class="experiment-card-head">
      <span class="type-chip">${escapeHtml(entry.typeCode)}</span>
      <span class="experiment-type">${escapeHtml(typeLabel(entry))}</span>
      <span class="experiment-badge is-done">${icon('check')} 해냄</span>
    </div>
    <p class="experiment-card-text">${escapeHtml(entry.experiment)}</p>
    ${
      entry.reflection
        ? `<p class="experiment-reflection-text">“${escapeHtml(entry.reflection)}”</p>`
        : `<p class="experiment-reflection-empty">한 줄 돌아보기 없이 해냄으로 기록했어요.</p>`
    }
    <p class="experiment-card-meta">${escapeHtml(formatDateKo(entry.completedAt ?? entry.createdAt))} 해냄</p>
    <div class="experiment-card-actions">
      <button class="btn btn-danger-ghost" type="button" data-action="delete" data-id="${escapeHtml(entry.id)}" aria-label="${escapeHtml(typeLabel(entry))} 실험 삭제" data-testid="delete-experiment">
        ${icon('trash')}<span>삭제</span>
      </button>
    </div>
  </article>`;
}

export function renderExperiments(root: HTMLElement): () => void {
  root.innerHTML = `
    <div class="page experiments-page">
      <header class="experiments-head">
        <div class="experiments-head-copy">
          <p class="eyebrow"><span class="eyebrow-stamp eyebrow-stamp--blue">이 기기에만 저장됨</span><span>스스로 돌아보기</span></p>
          <h1 class="experiments-title" id="experiments-title" tabindex="-1">내 실험 노트</h1>
          <p class="experiments-sub">카드에서 고른 작은 실험을 적어 두고, 며칠 뒤에 스스로 돌아보는 곳이에요. 점수나 순위는 없어요.</p>
        </div>
        <a class="btn btn-ghost experiments-home-link" href="#/home">${icon('home')}<span>홈으로</span></a>
      </header>

      <section class="empty-state experiments-empty" data-testid="experiments-empty" hidden aria-labelledby="experiments-empty-title">
        <span class="empty-state-icon">${icon('target')}</span>
        <p class="section-kicker">실험 노트</p>
        <h2 class="empty-state-title" id="experiments-empty-title">아직 저장한 실험이 없어요</h2>
        <p class="empty-state-text">9문항 테스트를 마치면 결과 카드에서 ‘이 실험 해보기’를 눌러 저장할 수 있어요. 3일 뒤에 이곳에서 스스로 돌아보게 돼요.</p>
        <div class="empty-state-actions">
          <a class="btn btn-primary btn-lg btn-pulse" href="#/test">${icon('sparkles')}<span>테스트 시작하기</span></a>
          <a class="btn btn-secondary btn-lg" href="#/home">${icon('home')}<span>홈으로</span></a>
        </div>
      </section>

      <div class="experiments-layout" data-testid="experiments-content">
        <section class="experiments-section" aria-labelledby="active-experiments-title" data-testid="active-experiments-section">
          <div class="experiments-section-head">
            <h2 class="section-title experiments-section-title" id="active-experiments-title" tabindex="-1">돌아볼 실험</h2>
            <span class="experiment-count" data-active-count></span>
          </div>
          <div class="experiments-list" data-testid="active-experiments-list"></div>
        </section>

        <section class="experiments-section" aria-labelledby="done-experiments-title" data-testid="done-experiments-section">
          <div class="experiments-section-head">
            <h2 class="section-title experiments-section-title" id="done-experiments-title" tabindex="-1">해낸 실험</h2>
            <span class="experiment-count" data-done-count></span>
          </div>
          <div class="experiments-list" data-testid="done-experiments-list"></div>
        </section>
      </div>
    </div>
  `;

  const emptyEl = query<HTMLElement>(root, '[data-testid="experiments-empty"]');
  const contentEl = query<HTMLElement>(root, '[data-testid="experiments-content"]');
  const activeListEl = query<HTMLElement>(root, '[data-testid="active-experiments-list"]');
  const doneListEl = query<HTMLElement>(root, '[data-testid="done-experiments-list"]');
  const activeCountEl = query<HTMLElement>(root, '[data-active-count]');
  const doneCountEl = query<HTMLElement>(root, '[data-done-count]');

  const render = () => {
    const now = Date.now();
    const entries = store.get().experiments;
    const active = entries
      .filter((entry) => entry.status === 'active')
      .sort((a, b) => a.dueAt - b.dueAt || b.createdAt - a.createdAt);
    const done = entries
      .filter((entry) => entry.status === 'done')
      .sort((a, b) => (b.completedAt ?? b.createdAt) - (a.completedAt ?? a.createdAt));

    const hasAny = entries.length > 0;
    emptyEl.hidden = hasAny;
    contentEl.hidden = !hasAny;
    if (!hasAny) return;

    activeCountEl.textContent = `${active.length}개`;
    doneCountEl.textContent = `${done.length}개`;
    activeListEl.innerHTML = active.length
      ? active.map((entry) => activeCardHtml(entry, now)).join('')
      : `<p class="experiment-empty">지금 돌아볼 실험이 없어요. 결과 카드에서 새 실험을 저장해 보세요.</p>`;
    doneListEl.innerHTML = done.length
      ? done.map((entry) => doneCardHtml(entry)).join('')
      : `<p class="experiment-empty">아직 해낸 실험이 없어요. 작은 실험 하나를 해내면 여기에 기록돼요.</p>`;
  };

  const showError = (id: string, message: string | null) => {
    const errorEl = root.querySelector<HTMLElement>(`[data-error-for="${CSS.escape(id)}"]`);
    const inputEl = root.querySelector<HTMLInputElement>(`input[data-id="${CSS.escape(id)}"]`);
    if (errorEl) {
      errorEl.textContent = message ?? '';
      errorEl.hidden = !message;
    }
    if (inputEl) {
      if (message) inputEl.setAttribute('aria-invalid', 'true');
      else inputEl.removeAttribute('aria-invalid');
    }
  };

  const focusHeading = (selector: string) => {
    const heading = root.querySelector<HTMLElement>(selector);
    heading?.focus({ preventScroll: false });
  };

  root.addEventListener('click', (event) => {
    const target = event.target;
    if (!(target instanceof Element)) return;
    const button = target.closest<HTMLButtonElement>('[data-action]');
    if (!button) return;
    const action = button.dataset.action;
    const id = button.dataset.id;
    if (!action || !id) return;

    if (action === 'delete') {
      store.removeExperiment(id);
      render();
      toast('실험을 삭제했어요.', 'success');
      announce('실험을 삭제했어요.');
      focusHeading(
        store.get().experiments.length > 0 ? '#active-experiments-title' : '#experiments-title',
      );
      return;
    }

    if (action === 'calendar') {
      const entry = store.get().experiments.find((item) => item.id === id);
      if (!entry) return;
      const type = getTypeOrNull(entry.typeCode);
      downloadTextFile(
        buildExperimentIcs(entry, type?.name ?? entry.typeCode),
        icsFileName(entry),
        'text/calendar;charset=utf-8',
      );
      toast('캘린더 파일을 내려받았어요. 열어서 일정을 추가해 보세요.', 'success');
      announce('실험 돌아보기 일정을 캘린더 파일로 내려받았어요.');
      return;
    }

    const input = root.querySelector<HTMLInputElement>(`input[data-id="${CSS.escape(id)}"]`);
    const raw = input?.value ?? '';

    if (action === 'complete') {
      const outcome = store.completeExperiment(id, raw);
      if (!outcome.ok) {
        showError(id, outcome.message);
        toast(outcome.message, 'error');
        announce(outcome.message);
        return;
      }
      render();
      toast('해낸 실험으로 기록했어요.', 'success');
      announce('실험을 해냈다고 기록했어요. 해낸 실험 목록으로 옮겼어요.');
      focusHeading('#done-experiments-title');
      return;
    }

    if (action === 'reschedule') {
      const outcome = store.rescheduleExperiment(id, raw);
      if (!outcome.ok) {
        showError(id, outcome.message);
        toast(outcome.message, 'error');
        announce(outcome.message);
        return;
      }
      render();
      toast('2일 뒤에 다시 물어볼게요.', 'success');
      announce('실험을 조금 더 이어갈 수 있게 2일 뒤에 다시 돌아보도록 미뤘어요.');
      focusHeading('#active-experiments-title');
    }
  });

  root.addEventListener('input', (event) => {
    const target = event.target;
    if (target instanceof HTMLInputElement && target.dataset.action === 'reflection') {
      const id = target.dataset.id;
      if (id) showError(id, null);
    }
  });

  render();
  return () => {};
}
