import { store } from '../app/store';
import { CONVERSATION_AVOID, CONVERSATION_GOOD, FAMILY_AXIS_GUIDE } from '../data/teacher-content';
import { contentPack, getType } from '../domain/content';
import {
  axisCounts,
  classParticipationRate,
  toPercentages,
  totalParticipants,
  validateClassTotal,
} from '../domain/distribution';
import { TYPE_CODES } from '../domain/types';
import { openConfirmDialog } from './dialogs';
import { announce, escapeHtml, formatDateTimeKo, query } from './dom';
import { icon } from './icons';
import { openPrintMaterialsDialog } from './print-materials';
import { openQuickTallyDialog } from './quick-tally';
import { stampBadgeHtml } from './stamp';
import { openTeacherGuideDialog } from './teacher-guide';
import { toast } from './toast';

const AXIS_SPLITS: { axis: 'morning' | 'planner' | 'together'; title: string }[] = [
  { axis: 'morning', title: '공부 시간대' },
  { axis: 'planner', title: '진행 방식' },
  { axis: 'together', title: '공부 환경' },
];

export function renderClassDistribution(root: HTMLElement): () => void {
  const theme = store.get().settings.theme;
  let editingTotal = false;
  let boardMode = false;
  let editLocked = store.get().classLocked;

  const familyAxisHtml = FAMILY_AXIS_GUIDE.map(
    (item) => `<li><strong>${escapeHtml(item.title)}</strong> ${escapeHtml(item.text)}</li>`,
  ).join('');
  const familyGoodHtml = CONVERSATION_GOOD.map((line) => `<li>${escapeHtml(line)}</li>`).join('');
  const familyAvoidHtml = CONVERSATION_AVOID.map((line) => `<li>${escapeHtml(line)}</li>`).join('');

  const typeRowsHtml = TYPE_CODES.map((code) => {
    const type = getType(code);
    return `<li class="type-row" data-code="${code}" data-testid="type-row-${code}">
      ${stampBadgeHtml(code, theme, 'type-row-stamp')}
      <div class="type-row-label">
        <span class="type-code">${escapeHtml(code)}</span>
        <span class="type-name">${escapeHtml(type.name)}</span>
      </div>
      <div class="type-row-track" aria-hidden="true">
        <span class="type-row-fill" data-fill="${code}"></span>
      </div>
      <div class="type-row-value">
        <strong data-count="${code}">0명</strong>
        <span class="type-row-pct" data-pct="${code}"></span>
      </div>
    </li>`;
  }).join('');

  const axisSplitsHtml = AXIS_SPLITS.map(({ axis, title }) => {
    const meta = contentPack.axes[axis];
    return `<div class="axis-split" data-axis-split="${axis}">
      <div class="axis-split-top">
        <span class="axis-split-title">${title}</span>
      </div>
      <div class="split-track" aria-hidden="true">
        <span class="split-seg split-seg--high" data-split-high="${axis}"></span>
        <span class="split-seg split-seg--low" data-split-low="${axis}"></span>
      </div>
      <div class="split-legend">
        <span class="split-legend-item"><i class="split-dot split-dot--high" aria-hidden="true"></i>${escapeHtml(meta.highLabel)}형 <strong data-split-high-count="${axis}">0명</strong></span>
        <span class="split-legend-item"><i class="split-dot split-dot--low" aria-hidden="true"></i>${escapeHtml(meta.lowLabel)}형 <strong data-split-low-count="${axis}">0명</strong></span>
      </div>
    </div>`;
  }).join('');

  root.innerHTML = `
    <div class="page class-page">
      <header class="class-head">
        <div class="class-head-copy">
          <p class="eyebrow"><span class="eyebrow-stamp eyebrow-stamp--blue">교사용</span><span>한 기기 집계</span><span class="eyebrow-sep" aria-hidden="true">/</span><span>익명</span></p>
          <h1 class="class-title" id="class-title" tabindex="-1">우리 반 공부 캐릭터 분포</h1>
          <p class="class-sub">손을 든 학생을 세거나, 기기를 돌려가며 결과 화면에서 익명으로 추가해 보세요. 나온 분포로 공부 환경을 함께 이야기해요.</p>
        </div>
        <div class="class-head-actions">
          <button class="btn btn-secondary btn-sm" id="open-guide" type="button" data-testid="open-guide">
            ${icon('book')}<span>수업 가이드</span>
          </button>
          <button class="btn btn-secondary btn-sm" id="toggle-board" type="button" data-testid="toggle-board" aria-pressed="false">
            ${icon('presentation')}<span data-board-label>칠판 모드</span>
          </button>
          <a class="btn btn-ghost class-home-link" href="#/home">${icon('home')}<span>홈으로</span></a>
        </div>
      </header>

      <section class="class-summary-card" aria-label="참여 현황">
        <div class="class-summary-top">
          <div class="participants-box">
            <span class="summary-label">참여 인원</span>
            <p class="participants-line"><strong class="participants-number" data-participants data-testid="participants-count">0</strong><span class="participants-unit">명</span></p>
          </div>
          <div class="class-total-box">
            <div class="total-view" data-total-view>
              <span class="summary-label">학급 인원</span>
              <p class="total-line"><strong data-total-display data-testid="total-display">미설정</strong></p>
              <button class="btn btn-secondary btn-sm" id="edit-total" type="button" data-testid="edit-total" data-lockable>${icon('edit')}<span>인원 수정</span></button>
            </div>
            <form class="total-form" id="total-form" hidden novalidate>
              <label class="summary-label" for="total-input">학급 인원</label>
              <div class="total-form-row">
                <input class="text-input total-input" id="total-input" data-testid="total-input" type="number" inputmode="numeric" min="0" max="99" step="1" aria-describedby="total-help total-error" />
                <button class="btn btn-primary btn-sm" type="submit" data-testid="save-total">저장</button>
                <button class="btn btn-ghost btn-sm" id="cancel-total" type="button">취소</button>
              </div>
              <p class="field-help" id="total-help">0이면 제한 없음 · 0~99명</p>
              <p class="field-error" id="total-error" role="alert" hidden></p>
            </form>
          </div>
        </div>
        <p class="class-lock-notice" data-lock-notice hidden>${icon('lock')}<span>분포 편집이 잠겨 있어요. ‘분포 관리’의 <strong>잠금 풀기</strong>를 누르면 다시 고칠 수 있어요.</span></p>
        <div class="participation-wrap" data-participation-wrap hidden>
          <div class="participation-track" role="progressbar" id="participation-bar" aria-label="학급 인원 대비 참여율" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0">
            <span class="participation-fill" data-participation-fill></span>
          </div>
          <p class="participation-text" data-participation-text></p>
        </div>
      </section>

      <div class="class-layout">
        <div class="class-main">
          <section class="panel class-chart" aria-labelledby="chart-heading">
            <div class="class-section-head">
              <h2 class="panel-title" id="chart-heading">${icon('chart')}<span>유형별 분포</span></h2>
              <span class="class-updated" data-updated></span>
            </div>
            <div class="axis-splits" role="group" aria-label="세 축별 인원">${axisSplitsHtml}</div>
            <ul class="type-bars" aria-label="8개 유형별 인원">${typeRowsHtml}</ul>
            <p class="chart-note" data-chart-note></p>
          </section>

          <section class="panel discussion-panel" aria-labelledby="discussion-heading">
            <h2 class="panel-title" id="discussion-heading">${icon('message')}<span>함께 이야기해요</span></h2>
            <ol class="discussion-list">
              <li>
                <span class="discussion-num" aria-hidden="true">1</span>
                <div>
                  <p class="discussion-q">우리 반에서 가장 많은 유형과 적은 유형은?</p>
                  <p class="discussion-hint">왜 그런 유형이 많다고 생각하는지, 평소 우리 반 공부 모습과 연결해 이야기해 보세요.</p>
                </div>
              </li>
              <li>
                <span class="discussion-num" aria-hidden="true">2</span>
                <div>
                  <p class="discussion-q">우리 반 환경을 어떤 점에서 바꾸면 좋을까?</p>
                  <p class="discussion-hint">조용한 시간, 짝과 설명하는 시간, 자리 배치처럼 작은 것부터 골라 보세요. 바꾸면 우리 반에 어떤 도움이 될지도 이야기해요.</p>
                </div>
              </li>
            </ol>
            <p class="respect-note">${icon('sparkles')}<span>어떤 유형도 더 낫거나 못한 유형이 아니에요. 서로 다른 공부 리듬을 존중하며 이야기해요.</span></p>
          </section>
        </div>

        <aside class="class-side" aria-label="분포 모으기와 관리">
          <section class="panel class-action-panel">
            <h2 class="panel-title">${icon('users')}<span>분포 모으기</span></h2>
            <p class="panel-text">손을 든 학생을 바로 세거나, 기기를 돌려가며 학생이 결과 화면에서 익명으로 추가하게 해요.</p>
            <button class="btn btn-primary btn-block" id="open-tally" type="button" data-testid="open-tally" data-lockable>
              ${icon('plus')}<span>손들기 빠른 집계</span>
            </button>
            <a class="btn btn-secondary btn-block" href="#/test" data-testid="relay-start" data-lockable>
              ${icon('book')}<span>이어서 하기: 학생 테스트 시작</span>
            </a>
            <p class="panel-help">'이어서 하기'에서는 학생이 테스트를 마친 뒤 결과 화면의 <strong>우리 반 분포에 익명으로 추가</strong>를 누르면 돼요.</p>
          </section>

          <section class="panel class-manage-panel">
            <h2 class="panel-title">${icon('settings')}<span>분포 관리</span></h2>
            <button class="btn btn-secondary btn-block" id="open-print-materials" type="button" data-testid="open-print-materials">
              ${icon('printer')}<span>인쇄 자료</span>
            </button>
            <button class="btn btn-secondary btn-block" id="toggle-lock" type="button" data-testid="toggle-lock" aria-pressed="false">
              ${icon('lock')}<span data-lock-label>분포 편집 잠금</span>
            </button>
            <p class="panel-help" data-lock-help>실수로 분포가 바뀌지 않게 편집 버튼을 잠가요. 보안 잠금은 아니에요.</p>
            <button class="btn btn-danger-ghost btn-block" id="reset-class" type="button" data-testid="reset-class" data-lockable>
              ${icon('trash')}<span>분포 초기화</span>
            </button>
            <p class="panel-help">${icon('lock')}<span>개별 유형·답변·이름은 저장하지 않고, 유형별 인원수만 이 기기에 저장해요. 결과를 성적이나 행동 평가에 쓰지 말아 주세요.</span></p>
          </section>
        </aside>
      </div>

      <section class="print-sheet print-worksheet" aria-hidden="true">
        <header class="print-sheet-head">
          <p class="print-sheet-kicker">공부 캐릭터 카드 · 모둠 활동</p>
          <h2 class="print-sheet-title">우리 반 공부 환경 탐험 활동지</h2>
          <p class="print-sheet-meta"><span>모둠 이름: ______________________</span><span>날짜: ________년 ____월 ____일</span></p>
        </header>
        <p class="print-worksheet-summary"></p>
        <div class="worksheet-question">
          <h3><span class="worksheet-num">1</span> 우리 반에서 가장 많은 유형과 가장 적은 유형은?</h3>
          <div class="worksheet-lines worksheet-lines--small"></div>
        </div>
        <div class="worksheet-question">
          <h3><span class="worksheet-num">2</span> 우리 반 환경을 어떤 점에서 바꾸면 좋을까?</h3>
          <div class="worksheet-lines worksheet-lines--large"></div>
        </div>
        <div class="worksheet-question">
          <h3><span class="worksheet-num">3</span> 이번 주에 우리 모둠이 해볼 환경 실험 한 가지</h3>
          <div class="worksheet-lines worksheet-lines--medium"></div>
        </div>
        <p class="print-sheet-foot">어떤 유형도 더 낫거나 못한 유형이 아니에요. 서로 다른 공부 리듬을 존중하며 이야기해요.</p>
      </section>

      <section class="print-sheet print-experiment" aria-hidden="true">
        <div class="print-experiment-card">
          <p class="print-sheet-kicker">우리 반 환경 실험</p>
          <h2 class="print-experiment-title">이번 주, 우리 반은 이렇게 해봐요</h2>
          <p class="print-experiment-text">우리 반이 함께 해볼 환경 실험</p>
          <p class="print-experiment-period">기간: ________월 ____일 ~ ________월 ____일</p>
          <h3 class="print-experiment-subtitle">함께 지킬 약속</h3>
          <div class="worksheet-lines worksheet-lines--medium"></div>
          <div class="worksheet-lines worksheet-lines--medium"></div>
          <p class="print-sheet-foot">작은 실험 하나가 우리 반의 공부 환경을 바꿔요. 어떤 유형도 더 낫거나 못한 유형이 아니에요.</p>
        </div>
      </section>

      <section class="print-sheet print-family" aria-hidden="true">
        <header class="print-sheet-head">
          <p class="print-sheet-kicker">가정 안내</p>
          <h2 class="print-sheet-title">가정에서 함께 읽는 공부 습관 안내</h2>
        </header>
        <p class="print-family-lead">우리 반에서 ‘공부 캐릭터 카드’ 활동을 했습니다. 이 카드는 재미로 보는 공부 습관 힌트이며, 자녀를 진단하거나 평가하는 검사가 아니에요.</p>
        <p class="print-family-lead">9가지 질문으로 ‘공부 시간대·진행 방식·공부 환경’ 세 가지 축을 살펴보고 8가지 캐릭터 카드로 나타냈어요. 같은 유형이라도 상황과 컨디션에 따라 결과가 달라질 수 있어요.</p>
        <h3 class="print-family-subtitle">세 가지 축</h3>
        <ul class="print-family-axes">${familyAxisHtml}</ul>
        <div class="print-family-talk">
          <div>
            <h3 class="print-family-subtitle">이렇게 물어보면 좋아요</h3>
            <ul class="print-family-good">${familyGoodHtml}</ul>
          </div>
          <div>
            <h3 class="print-family-subtitle">이렇게 말하면 조심해요</h3>
            <ul class="print-family-avoid">${familyAvoidHtml}</ul>
          </div>
        </div>
        <p class="print-sheet-foot">결과를 성적이나 행동 평가에 연결하지 않아요. 아이가 편하게 공부할 환경을 함께 찾아가는 대화의 씨앗으로만 사용해 주세요.</p>
      </section>
    </div>
  `;

  const participantsEl = query<HTMLElement>(root, '[data-participants]');
  const totalDisplay = query<HTMLElement>(root, '[data-total-display]');
  const totalView = query<HTMLElement>(root, '[data-total-view]');
  const totalForm = query<HTMLFormElement>(root, '#total-form');
  const totalInput = query<HTMLInputElement>(root, '#total-input');
  const totalError = query<HTMLElement>(root, '#total-error');
  const editTotalBtn = query<HTMLButtonElement>(root, '#edit-total');
  const cancelTotalBtn = query<HTMLButtonElement>(root, '#cancel-total');
  const participationWrap = query<HTMLElement>(root, '[data-participation-wrap]');
  const participationBar = query<HTMLElement>(root, '#participation-bar');
  const participationFill = query<HTMLElement>(root, '[data-participation-fill]');
  const participationText = query<HTMLElement>(root, '[data-participation-text]');
  const updatedEl = query<HTMLElement>(root, '[data-updated]');
  const chartNote = query<HTMLElement>(root, '[data-chart-note]');
  const classPageEl = query<HTMLElement>(root, '.class-page');
  const boardBtn = query<HTMLButtonElement>(root, '#toggle-board');
  const boardLabel = query<HTMLElement>(root, '[data-board-label]');
  const guideBtn = query<HTMLButtonElement>(root, '#open-guide');
  const printBtn = query<HTMLButtonElement>(root, '#open-print-materials');
  const lockBtn = query<HTMLButtonElement>(root, '#toggle-lock');
  const lockLabel = query<HTMLElement>(root, '[data-lock-label]');
  const lockNotice = query<HTMLElement>(root, '[data-lock-notice]');

  const sync = () => {
    const data = store.get().classCounts;
    const { counts, total } = data;
    const sum = totalParticipants(counts);
    const { percents } = toPercentages(counts);
    const axis = axisCounts(counts);

    participantsEl.textContent = String(sum);
    totalDisplay.textContent = total > 0 ? `${total}명` : '미설정';

    // 참여율 막대 (학급 인원을 정했을 때만)
    const rate = classParticipationRate(data);
    if (total > 0 && rate !== null) {
      participationWrap.hidden = false;
      participationBar.setAttribute('aria-valuenow', String(rate));
      participationBar.setAttribute('aria-valuemax', '100');
      participationBar.setAttribute('aria-valuetext', `학급 ${total}명 중 ${sum}명 참여, ${rate}%`);
      participationFill.style.width = `${rate}%`;
      participationText.textContent = `학급 ${total}명 중 ${sum}명 참여 (${rate}%)${sum === total ? ' · 모두 모였어요!' : ''}`;
    } else {
      participationWrap.hidden = true;
    }

    // 축별 분포
    for (const { axis: axisName } of AXIS_SPLITS) {
      const split = axis[axisName];
      const highPct = sum > 0 ? (split.high / sum) * 100 : 0;
      const lowPct = sum > 0 ? (split.low / sum) * 100 : 0;
      query<HTMLElement>(root, `[data-split-high="${axisName}"]`).style.width = `${highPct}%`;
      query<HTMLElement>(root, `[data-split-low="${axisName}"]`).style.width = `${lowPct}%`;
      query<HTMLElement>(root, `[data-split-high-count="${axisName}"]`).textContent =
        `${split.high}명`;
      query<HTMLElement>(root, `[data-split-low-count="${axisName}"]`).textContent =
        `${split.low}명`;
    }

    // 유형별 막대
    for (const code of TYPE_CODES) {
      const count = counts[code];
      const width = sum > 0 ? (count / sum) * 100 : 0;
      query<HTMLElement>(root, `[data-fill="${code}"]`).style.width = `${width}%`;
      const countEl = query<HTMLElement>(root, `[data-count="${code}"]`);
      countEl.textContent = `${count}명`;
      const pctEl = query<HTMLElement>(root, `[data-pct="${code}"]`);
      const pct = percents ? percents[code] : null;
      pctEl.textContent = pct === null ? '' : `(${pct}%)`;
      pctEl.hidden = pct === null;
    }

    // 안내 문구와 집계 시각
    if (sum === 0) {
      chartNote.textContent =
        '아직 모인 카드가 없어요. 손들기 빠른 집계로 세거나, 학생이 결과 화면에서 익명으로 추가하게 해 보세요.';
      updatedEl.textContent = '아직 집계 전';
    } else if (sum < 3) {
      chartNote.textContent = `참여 인원이 3명 이상이 되면 퍼센트를 함께 보여 줘요. 지금은 ${sum}명이라 개수만 표시해요.`;
      updatedEl.textContent = `최근 집계 ${formatDateTimeKo(data.updatedAt)}`;
    } else {
      chartNote.textContent = `퍼센트는 참여 인원 ${sum}명을 기준으로 한 비율이에요. 합계가 100%가 되도록 최대잔여법으로 나눠요.`;
      updatedEl.textContent = `최근 집계 ${formatDateTimeKo(data.updatedAt)}`;
    }
  };

  const setEditingTotal = (editing: boolean) => {
    editingTotal = editing;
    totalView.hidden = editing;
    totalForm.hidden = !editing;
    totalError.hidden = true;
    totalError.textContent = '';
    totalInput.removeAttribute('aria-invalid');
    if (editing) {
      totalInput.value =
        store.get().classCounts.total > 0 ? String(store.get().classCounts.total) : '';
      totalInput.focus();
      totalInput.select();
    } else {
      editTotalBtn.focus({ preventScroll: true });
    }
  };

  editTotalBtn.addEventListener('click', () => setEditingTotal(true));
  cancelTotalBtn.addEventListener('click', () => setEditingTotal(false));

  totalForm.addEventListener('submit', (event) => {
    event.preventDefault();
    const data = store.get().classCounts;
    const raw = totalInput.value.trim();
    const nextTotal = raw === '' ? Number.NaN : Number(raw);
    const error = validateClassTotal(nextTotal, data.counts);
    if (error) {
      totalError.textContent = error;
      totalError.hidden = false;
      totalInput.setAttribute('aria-invalid', 'true');
      totalInput.focus();
      return;
    }
    store.saveClassCounts({ ...data, total: nextTotal, updatedAt: Date.now() });
    setEditingTotal(false);
    if (nextTotal === 0) {
      toast('학급 인원 제한을 없앴어요.', 'success');
      announce('학급 인원 제한을 없앴어요. 이제 인원 제한 없이 집계해요.');
    } else {
      toast(`학급 인원을 ${nextTotal}명으로 정했어요.`, 'success');
      announce(`학급 인원을 ${nextTotal}명으로 정했어요.`);
    }
  });

  totalForm.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      setEditingTotal(false);
    }
  });

  // --- 칠판 모드 (발표 모드) ---
  const applyBoardMode = () => {
    classPageEl.classList.toggle('is-board', boardMode);
    document.body.classList.toggle('board-mode', boardMode);
    boardBtn.setAttribute('aria-pressed', String(boardMode));
    boardLabel.textContent = boardMode ? '칠판 모드 끝내기' : '칠판 모드';
  };

  const setBoardMode = (next: boolean) => {
    if (boardMode === next) return;
    if (next && editingTotal) setEditingTotal(false);
    boardMode = next;
    applyBoardMode();
    if (boardMode) {
      announce(
        '칠판 모드를 시작했어요. 분포를 크게 보여 줘요. 끝내려면 칠판 모드 끝내기 버튼을 누르세요.',
      );
    } else {
      announce('칠판 모드를 끝냈어요.');
    }
    boardBtn.focus({ preventScroll: true });
  };

  // --- 분포 편집 잠금 (실수 방지) ---
  const applyLockState = () => {
    classPageEl.classList.toggle('is-locked', editLocked);
    lockBtn.setAttribute('aria-pressed', String(editLocked));
    lockLabel.textContent = editLocked ? '잠금 풀기' : '분포 편집 잠금';
    lockBtn.classList.toggle('btn-primary', editLocked);
    lockBtn.classList.toggle('btn-secondary', !editLocked);
    lockNotice.hidden = !editLocked;
  };

  const setEditLocked = (next: boolean) => {
    if (next && editingTotal) setEditingTotal(false);
    editLocked = next;
    store.setClassLocked(next);
    applyLockState();
    announce(
      next
        ? '분포 편집을 잠갔어요. 실수로 바뀌지 않게 편집 버튼을 숨겼어요.'
        : '분포 편집 잠금을 풀었어요. 이제 다시 고칠 수 있어요.',
    );
    lockBtn.focus({ preventScroll: true });
  };

  boardBtn.addEventListener('click', () => setBoardMode(!boardMode));
  lockBtn.addEventListener('click', () => setEditLocked(!editLocked));

  guideBtn.addEventListener('click', () => {
    openTeacherGuideDialog({
      onOpenPrintMaterials: () => openPrintMaterialsDialog(),
      onStartBoardMode: () => setBoardMode(true),
    });
  });

  printBtn.addEventListener('click', () => {
    openPrintMaterialsDialog();
  });

  query<HTMLButtonElement>(root, '#open-tally').addEventListener('click', () => {
    openQuickTallyDialog();
  });

  query<HTMLButtonElement>(root, '#reset-class').addEventListener('click', async () => {
    const confirmed = await openConfirmDialog({
      title: '분포를 모두 지울까요?',
      message: '유형별 인원수와 학급 인원이 모두 0으로 돌아가요.',
      detail: '이 기기의 학급 분포만 지워지고, 지난 결과 카드는 그대로 남아요. 되돌릴 수 없어요.',
      confirmLabel: '모두 지우기',
      cancelLabel: '취소',
      tone: 'danger',
      iconName: 'trash',
    });
    if (!confirmed) return;
    store.resetClassCounts();
    toast('학급 분포를 초기화했어요.', 'success');
    announce('학급 분포를 모두 0으로 초기화했어요.');
  });

  // 인원 직접 수정 중에는 입력값을 건드리지 않는다.
  const unsubscribe = store.subscribe(() => {
    sync();
    const lockedNow = store.get().classLocked;
    if (lockedNow !== editLocked) {
      editLocked = lockedNow;
      applyLockState();
    }
    if (editingTotal) {
      totalView.hidden = true;
      totalForm.hidden = false;
    }
  });

  sync();
  applyBoardMode();
  applyLockState();

  return () => {
    unsubscribe();
    document.body.classList.remove('board-mode');
  };
}
