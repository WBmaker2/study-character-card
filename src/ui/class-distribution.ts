import { store } from '../app/store';
import {
  getConversationAvoid,
  getConversationGood,
  getExperimentPresets,
  getFamilyAxisGuide,
} from '../data/teacher-content';
import { backupFileName, parseClassBackup, serializeClassBackup } from '../domain/backup';
import {
  CLASS_EXPERIMENT_TEXT_MAX,
  daysUntilClassReview,
  isClassExperimentDue,
} from '../domain/class-experiment';
import { contentPack, getType } from '../domain/content';
import {
  axisCounts,
  classParticipationRate,
  SAMPLE_CLASS_COUNTS,
  SAMPLE_CLASS_TOTAL,
  toPercentages,
  totalParticipants,
  validateClassTotal,
} from '../domain/distribution';
import { TYPE_CODES, type TypeCode } from '../domain/types';
import { t } from '../i18n';
import { appQrBlockHtml } from './app-qr';
import { openContentEditorDialog } from './content-editor';
import { openConfirmDialog } from './dialogs';
import { announce, escapeHtml, formatDateTimeKo, query } from './dom';
import { icon } from './icons';
import { mountLiveRoomPanel } from './live-room-panel';
import { openPrintMaterialsDialog } from './print-materials';
import { openQuickTallyDialog } from './quick-tally';
import { downloadTextFile } from './share';
import { stampBadgeHtml } from './stamp';
import { openTeacherGuideDialog } from './teacher-guide';
import { toast } from './toast';

const AXIS_SPLITS: {
  axis: 'morning' | 'planner' | 'together';
  titleKo: string;
  titleEn: string;
}[] = [
  { axis: 'morning', titleKo: '공부 시간대', titleEn: 'Study time' },
  { axis: 'planner', titleKo: '진행 방식', titleEn: 'Study style' },
  { axis: 'together', titleKo: '공부 환경', titleEn: 'Study setting' },
];

function studentsLabel(count: number): string {
  return t(`${count}명`, `${count} ${count === 1 ? 'student' : 'students'}`);
}

export function renderClassDistribution(root: HTMLElement): () => void {
  const theme = store.get().settings.theme;
  let editingTotal = false;
  let boardMode = false;
  let editLocked = store.get().classLocked;

  const familyAxisHtml = getFamilyAxisGuide()
    .map((item) => `<li><strong>${escapeHtml(item.title)}</strong> ${escapeHtml(item.text)}</li>`)
    .join('');
  const familyGoodHtml = getConversationGood()
    .map((line) => `<li>${escapeHtml(line)}</li>`)
    .join('');
  const familyAvoidHtml = getConversationAvoid()
    .map((line) => `<li>${escapeHtml(line)}</li>`)
    .join('');
  const experimentPresets = getExperimentPresets();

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
        <strong data-count="${code}">${t('0명', '0 students')}</strong>
        <span class="type-row-pct" data-pct="${code}"></span>
      </div>
    </li>`;
  }).join('');

  const axisSplitsHtml = AXIS_SPLITS.map(({ axis, titleKo, titleEn }) => {
    const meta = contentPack.axes[axis];
    const title = t(titleKo, titleEn);
    return `<div class="axis-split" data-axis-split="${axis}">
      <div class="axis-split-top">
        <span class="axis-split-title">${title}</span>
      </div>
      <div class="split-track" aria-hidden="true">
        <span class="split-seg split-seg--high" data-split-high="${axis}"></span>
        <span class="split-seg split-seg--low" data-split-low="${axis}"></span>
      </div>
      <div class="split-legend">
        <span class="split-legend-item"><i class="split-dot split-dot--high" aria-hidden="true"></i>${escapeHtml(t(`${meta.highLabel}형`, `${meta.highLabel} type`))} <strong data-split-high-count="${axis}">${t('0명', '0 students')}</strong></span>
        <span class="split-legend-item"><i class="split-dot split-dot--low" aria-hidden="true"></i>${escapeHtml(t(`${meta.lowLabel}형`, `${meta.lowLabel} type`))} <strong data-split-low-count="${axis}">${t('0명', '0 students')}</strong></span>
      </div>
    </div>`;
  }).join('');

  root.innerHTML = `
    <div class="page class-page">
      <header class="class-head">
        <div class="class-head-copy">
          <p class="eyebrow"><span class="eyebrow-stamp eyebrow-stamp--blue">${t('교사용', 'For teachers')}</span><span>${t('한 기기 집계', 'Single-device tally')}</span><span class="eyebrow-sep" aria-hidden="true">/</span><span>${t('익명', 'Anonymous')}</span></p>
          <h1 class="class-title" id="class-title" tabindex="-1">${t('우리 반 공부 캐릭터 분포', 'Our Class Study Character Distribution')}</h1>
          <p class="class-sub">${t('손을 든 학생을 세거나, 기기를 돌려가며 결과 화면에서 익명으로 추가해 보세요. 나온 분포로 공부 환경을 함께 이야기해요.', 'Count students who raise their hands, or pass a device around so students can add themselves anonymously from the result screen. Use the distribution to talk about study habits together.')}</p>
        </div>
        <div class="class-head-actions">
          <button class="btn btn-secondary btn-sm" id="open-guide" type="button" data-testid="open-guide">
            ${icon('book')}<span>${t('수업 가이드', 'Lesson guide')}</span>
          </button>
          <button class="btn btn-secondary btn-sm" id="toggle-board" type="button" data-testid="toggle-board" aria-pressed="false">
            ${icon('presentation')}<span data-board-label>${t('칠판 모드', 'Board mode')}</span>
          </button>
          <a class="btn btn-ghost class-home-link" href="#/home">${icon('home')}<span>${t('홈으로', 'Home')}</span></a>
        </div>
      </header>

      <section class="class-summary-card" aria-label="${t('참여 현황', 'Participation status')}">
        <div class="class-summary-top">
          <div class="participants-box">
            <span class="summary-label">${t('참여 인원', 'Participants')}</span>
            <p class="participants-line"><strong class="participants-number" data-participants data-testid="participants-count">0</strong><span class="participants-unit">${t('명', ' people')}</span></p>
          </div>
          <div class="class-total-box">
            <div class="total-view" data-total-view>
              <span class="summary-label">${t('학급 인원', 'Class size')}</span>
              <p class="total-line"><strong data-total-display data-testid="total-display">${t('미설정', 'Not set')}</strong></p>
              <button class="btn btn-secondary btn-sm" id="edit-total" type="button" data-testid="edit-total" data-lockable>${icon('edit')}<span>${t('인원 수정', 'Edit class size')}</span></button>
            </div>
            <form class="total-form" id="total-form" hidden novalidate>
              <label class="summary-label" for="total-input">${t('학급 인원', 'Class size')}</label>
              <div class="total-form-row">
                <input class="text-input total-input" id="total-input" data-testid="total-input" type="number" inputmode="numeric" min="0" max="99" step="1" aria-describedby="total-help total-error" />
                <button class="btn btn-primary btn-sm" type="submit" data-testid="save-total">${t('저장', 'Save')}</button>
                <button class="btn btn-ghost btn-sm" id="cancel-total" type="button">${t('취소', 'Cancel')}</button>
              </div>
              <p class="field-help" id="total-help">${t('0이면 제한 없음 · 0~99명', '0 means no limit · 0–99 students')}</p>
              <p class="field-error" id="total-error" role="alert" hidden></p>
            </form>
          </div>
        </div>
        <p class="class-lock-notice" data-lock-notice hidden>${icon('lock')}<span>${t('분포 편집이 잠겨 있어요. ‘분포 관리’의 <strong>잠금 풀기</strong>를 누르면 다시 고칠 수 있어요.', 'Distribution editing is locked. Press <strong>Unlock</strong> in ‘Manage distribution’ to edit again.')}</span></p>
        <div class="participation-wrap" data-participation-wrap hidden>
          <div class="participation-track" role="progressbar" id="participation-bar" aria-label="${t('학급 인원 대비 참여율', 'Participation rate compared with class size')}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0">
            <span class="participation-fill" data-participation-fill></span>
          </div>
          <p class="participation-text" data-participation-text></p>
        </div>
      </section>

      <div class="class-layout">
        <div class="class-main">
          <section class="panel class-chart" aria-labelledby="chart-heading">
            <div class="class-section-head">
              <h2 class="panel-title" id="chart-heading">${icon('chart')}<span>${t('유형별 분포', 'Distribution by type')}</span></h2>
              <span class="class-updated" data-updated></span>
            </div>
            <div class="axis-splits" role="group" aria-label="${t('세 축별 인원', 'Counts by three axes')}">${axisSplitsHtml}</div>
            <ul class="type-bars" aria-label="${t('8개 유형별 인원', 'Counts by 8 types')}">${typeRowsHtml}</ul>
            <p class="chart-note" data-chart-note></p>
            <div class="poster-qr-row" data-testid="poster-qr-row">
              ${appQrBlockHtml('app-qr--poster')}
              <p>${t('학생이 자기 기기로 앱을 열어 우리 반 분포에 참여할 수 있어요.', 'Students can open the app on their own device to join the class distribution.')}</p>
            </div>
          </section>

          <section class="panel discussion-panel" aria-labelledby="discussion-heading">
            <h2 class="panel-title" id="discussion-heading">${icon('message')}<span>${t('함께 이야기해요', 'Let’s talk together')}</span></h2>
            <ol class="discussion-list">
              <li>
                <span class="discussion-num" aria-hidden="true">1</span>
                <div>
                  <p class="discussion-q">${t('우리 반에서 가장 많은 유형과 적은 유형은?', 'Which type is most and least common in our class?')}</p>
                  <p class="discussion-hint">${t('왜 그런 유형이 많다고 생각하는지, 평소 우리 반 공부 모습과 연결해 이야기해 보세요.', 'Talk about why you think those types are common and connect it to how our class usually studies.')}</p>
                </div>
              </li>
              <li>
                <span class="discussion-num" aria-hidden="true">2</span>
                <div>
                  <p class="discussion-q">${t('우리 반 환경을 어떤 점에서 바꾸면 좋을까?', 'What could we change about our class study environment?')}</p>
                  <p class="discussion-hint">${t('조용한 시간, 짝과 설명하는 시간, 자리 배치처럼 작은 것부터 골라 보세요. 바꾸면 우리 반에 어떤 도움이 될지도 이야기해요.', 'Pick something small, like quiet time, time to explain to a partner, or seat arrangement. Talk about how the change could help our class.')}</p>
                </div>
              </li>
            </ol>
            <p class="respect-note">${icon('sparkles')}<span>${t('어떤 유형도 더 낫거나 못한 유형이 아니에요. 서로 다른 공부 리듬을 존중하며 이야기해요.', 'No type is better or worse than another. Let’s respect each other’s different study rhythms as we talk.')}</span></p>
          </section>

          <section class="panel class-experiment-panel" data-testid="class-experiment-panel" aria-labelledby="class-experiment-title">
            <h2 class="panel-title" id="class-experiment-title" tabindex="-1">${icon('target')}<span>${t('이번 주 우리 반 환경 실험', 'This week’s class environment experiment')}</span></h2>
            <div data-class-experiment-body></div>
          </section>
        </div>

        <aside class="class-side" aria-label="${t('분포 모으기와 관리', 'Collect and manage distribution')}">
          <section class="panel class-action-panel">
            <h2 class="panel-title">${icon('users')}<span>${t('분포 모으기', 'Collect distribution')}</span></h2>
            <p class="panel-text">${t('손을 든 학생을 바로 세거나, 기기를 돌려가며 학생이 결과 화면에서 익명으로 추가하게 해요.', 'Count students who raise their hands right away, or pass a device around so students can add themselves anonymously from the result screen.')}</p>
            <button class="btn btn-primary btn-block" id="open-tally" type="button" data-testid="open-tally" data-lockable>
              ${icon('plus')}<span>${t('손들기 빠른 집계', 'Quick hand-raise tally')}</span>
            </button>
            <a class="btn btn-secondary btn-block" href="#/test" data-testid="relay-start" data-lockable>
              ${icon('book')}<span>${t('이어서 하기: 학생 테스트 시작', 'Continue: Start student test')}</span>
            </a>
            <p class="panel-help">${t("'이어서 하기'에서는 학생이 테스트를 마친 뒤 결과 화면의 <strong>우리 반 분포에 익명으로 추가</strong>를 누르면 돼요.", 'In ‘Continue’, students finish the test and press <strong>Add to class distribution anonymously</strong> on the result screen.')}</p>
          </section>

          <section class="panel class-manage-panel">
            <h2 class="panel-title">${icon('settings')}<span>${t('분포 관리', 'Manage distribution')}</span></h2>
            <button class="btn btn-secondary btn-block" id="open-print-materials" type="button" data-testid="open-print-materials">
              ${icon('printer')}<span>${t('인쇄 자료', 'Print materials')}</span>
            </button>
            <button class="btn btn-secondary btn-block" id="toggle-lock" type="button" data-testid="toggle-lock" aria-pressed="false">
              ${icon('lock')}<span data-lock-label>${t('분포 편집 잠금', 'Lock distribution editing')}</span>
            </button>
            <p class="panel-help" data-lock-help>${t('실수로 분포가 바뀌지 않게 편집 버튼을 잠가요. 보안 잠금은 아니에요.', 'Locks the edit buttons so the distribution is not changed by accident. This is not a security lock.')}</p>
            <button class="btn btn-secondary btn-block" id="undo-class" type="button" data-testid="undo-class" data-lockable disabled>
              ${icon('undo')}<span>${t('방금 집계 되돌리기', 'Undo last tally')}</span>
            </button>
            <button class="btn btn-secondary btn-block" id="load-sample" type="button" data-testid="load-sample" data-lockable>
              ${icon('play')}<span>${t('예시 분포로 미리보기(18명)', 'Preview sample distribution (18 students)')}</span>
            </button>
            <div class="class-manage-divider" aria-hidden="true"></div>
            <button class="btn btn-secondary btn-block" id="export-class-backup" type="button" data-testid="export-class-backup">
              ${icon('download')}<span>${t('분포 백업 저장(JSON)', 'Save distribution backup (JSON)')}</span>
            </button>
            <button class="btn btn-secondary btn-block" id="import-class-backup" type="button" data-testid="import-class-backup" data-lockable>
              ${icon('upload')}<span>${t('분포 백업 불러오기', 'Load distribution backup')}</span>
            </button>
            <input type="file" id="class-backup-input" data-testid="class-backup-input" accept=".json,application/json" hidden />
            <div class="class-manage-divider" aria-hidden="true"></div>
            <button class="btn btn-secondary btn-block" id="open-content-editor" type="button" data-testid="open-content-editor">
              ${icon('edit')}<span>${t('학급 맞춤 문항(JSON)', 'Class custom questions (JSON)')}</span>
            </button>
            <button class="btn btn-danger-ghost btn-block" id="reset-class" type="button" data-testid="reset-class" data-lockable>
              ${icon('trash')}<span>${t('분포 초기화', 'Reset distribution')}</span>
            </button>
            <p class="panel-help">${icon('lock')}<span>${t('개별 유형·답변·이름은 저장하지 않고, 유형별 인원수만 이 기기에 저장해요. 결과를 성적이나 행동 평가에 쓰지 말아 주세요.', 'Individual types, answers, and names are not saved; only the count for each type is stored on this device. Please do not use the results for grades or behavior assessments.')}</span></p>
          </section>

          <section class="panel snapshot-panel" data-testid="snapshot-panel" aria-labelledby="snapshot-title">
            <h2 class="panel-title" id="snapshot-title">${icon('book')}<span>${t('분포 스냅샷', 'Distribution snapshots')}</span></h2>
            <p class="panel-help">${t('학기 초·중간처럼 지금 분포를 이름을 붙여 이 기기에 저장해 두고, 나중에 불러와 비교해요. 최대 10개.', 'Save the current distribution on this device with a name, like at the start or middle of the term, then load it later to compare. Up to 10 snapshots.')}</p>
            <label class="field-label" for="snapshot-label">${t('스냅샷 이름', 'Snapshot name')} <span class="field-optional">${t('선택 · 최대 30자', 'Optional · up to 30 characters')}</span></label>
            <input class="text-input" id="snapshot-label" data-testid="snapshot-label" type="text" maxlength="30" placeholder="${escapeHtml(t('예: 3월 첫째 주 (비우면 날짜로 저장)', 'e.g. First week of March (saved with date if left blank)'))}" autocomplete="off" />
            <button class="btn btn-secondary btn-block" id="save-snapshot" type="button" data-testid="save-snapshot" data-lockable>
              ${icon('book')}<span>${t('지금 분포 저장', 'Save current distribution')}</span>
            </button>
            <div class="snapshot-list" data-snapshot-list data-testid="snapshot-list"></div>
          </section>

          <section class="panel live-panel" data-testid="live-panel" aria-labelledby="live-panel-title">
            <h2 class="panel-title" id="live-panel-title">${icon('qr')}<span>${t('여러 기기로 모으기', 'Collect from multiple devices')}</span></h2>
            <div data-live-panel-body></div>
          </section>
        </aside>
      </div>

      <section class="print-sheet print-worksheet" aria-hidden="true">
        <header class="print-sheet-head">
          <p class="print-sheet-kicker">${t('공부 캐릭터 카드 · 모둠 활동', 'Study Character Card · Group activity')}</p>
          <h2 class="print-sheet-title">${t('우리 반 공부 환경 탐험 활동지', 'Our Class Study Environment Exploration Worksheet')}</h2>
          <p class="print-sheet-meta"><span>${t('모둠 이름: ______________________', 'Group name: ______________________')}</span><span>${t('날짜: ________년 ____월 ____일', 'Date: ________ / ____ / ____')}</span></p>
        </header>
        <p class="print-worksheet-summary"></p>
        <div class="worksheet-question">
          <h3><span class="worksheet-num">1</span> ${t('우리 반에서 가장 많은 유형과 가장 적은 유형은?', 'Which type is most and least common in our class?')}</h3>
          <div class="worksheet-lines worksheet-lines--small"></div>
        </div>
        <div class="worksheet-question">
          <h3><span class="worksheet-num">2</span> ${t('우리 반 환경을 어떤 점에서 바꾸면 좋을까?', 'What could we change about our class study environment?')}</h3>
          <div class="worksheet-lines worksheet-lines--large"></div>
        </div>
        <div class="worksheet-question">
          <h3><span class="worksheet-num">3</span> ${t('이번 주에 우리 모둠이 해볼 환경 실험 한 가지', 'One environment experiment our group will try this week')}</h3>
          <div class="worksheet-lines worksheet-lines--medium"></div>
        </div>
        <div class="print-sheet-footer">
          <p class="print-sheet-foot">${t('어떤 유형도 더 낫거나 못한 유형이 아니에요. 서로 다른 공부 리듬을 존중하며 이야기해요.', 'No type is better or worse than another. Let’s respect each other’s different study rhythms as we talk.')}</p>
          ${appQrBlockHtml('app-qr--print')}
        </div>
      </section>

      <section class="print-sheet print-experiment" aria-hidden="true">
        <div class="print-experiment-card">
          <p class="print-sheet-kicker">${t('우리 반 환경 실험', 'Our class environment experiment')}</p>
          <h2 class="print-experiment-title">${t('이번 주, 우리 반은 이렇게 해봐요', 'This week, our class tries this')}</h2>
          <p class="print-experiment-text">${t('우리 반이 함께 해볼 환경 실험', 'An experiment for our class to try together')}</p>
          <p class="print-experiment-period">${t('기간: ________월 ____일 ~ ________월 ____일', 'Period: ________ / ____ ~ ________ / ____')}</p>
          <h3 class="print-experiment-subtitle">${t('함께 지킬 약속', 'Promises we will keep together')}</h3>
          <div class="worksheet-lines worksheet-lines--medium"></div>
          <div class="worksheet-lines worksheet-lines--medium"></div>
          <div class="print-sheet-footer">
            <p class="print-sheet-foot">${t('작은 실험 하나가 우리 반의 공부 환경을 바꿔요. 어떤 유형도 더 낫거나 못한 유형이 아니에요.', 'One small experiment can change our class’s study environment. No type is better or worse than another.')}</p>
            ${appQrBlockHtml('app-qr--print')}
          </div>
        </div>
      </section>

      <section class="print-sheet print-family" aria-hidden="true">
        <header class="print-sheet-head">
          <p class="print-sheet-kicker">${t('가정 안내', 'Note for families')}</p>
          <h2 class="print-sheet-title">${t('가정에서 함께 읽는 공부 습관 안내', 'Study habit guide to read together at home')}</h2>
        </header>
        <p class="print-family-lead">${t('우리 반에서 ‘공부 캐릭터 카드’ 활동을 했습니다. 이 카드는 재미로 보는 공부 습관 힌트이며, 자녀를 진단하거나 평가하는 검사가 아니에요.', 'Our class did the ‘Study Character Card’ activity. These cards are a playful study-habit hint, not a test that diagnoses or grades your child.')}</p>
        <p class="print-family-lead">${t('9가지 질문으로 ‘공부 시간대·진행 방식·공부 환경’ 세 가지 축을 살펴보고 8가지 캐릭터 카드로 나타냈어요. 같은 유형이라도 상황과 컨디션에 따라 결과가 달라질 수 있어요.', 'Nine questions look at three axes — study time, study style, and study setting — and show the result as one of eight character cards. The same type can get different results depending on the situation and how you feel.')}</p>
        <h3 class="print-family-subtitle">${t('세 가지 축', 'Three axes')}</h3>
        <ul class="print-family-axes">${familyAxisHtml}</ul>
        <div class="print-family-talk">
          <div>
            <h3 class="print-family-subtitle">${t('이렇게 물어보면 좋아요', 'Good questions to ask')}</h3>
            <ul class="print-family-good">${familyGoodHtml}</ul>
          </div>
          <div>
            <h3 class="print-family-subtitle">${t('이렇게 말하면 조심해요', 'Words to be careful with')}</h3>
            <ul class="print-family-avoid">${familyAvoidHtml}</ul>
          </div>
        </div>
        <div class="print-sheet-footer">
          <p class="print-sheet-foot">${t('결과를 성적이나 행동 평가에 연결하지 않아요. 아이가 편하게 공부할 환경을 함께 찾아가는 대화의 씨앗으로만 사용해 주세요.', 'Do not connect the results to grades or behavior assessments. Please use them only as a starting point for a conversation about finding a study environment where your child feels comfortable.')}</p>
          ${appQrBlockHtml('app-qr--print')}
        </div>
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
  const undoBtn = query<HTMLButtonElement>(root, '#undo-class');
  const snapshotLabelInput = query<HTMLInputElement>(root, '#snapshot-label');
  const snapshotListEl = query<HTMLElement>(root, '[data-snapshot-list]');
  const classExpPanel = query<HTMLElement>(root, '[data-class-experiment-body]');

  const sync = () => {
    const data = store.get().classCounts;
    const { counts, total } = data;
    const sum = totalParticipants(counts);
    const { percents } = toPercentages(counts);
    const axis = axisCounts(counts);

    participantsEl.textContent = String(sum);
    totalDisplay.textContent =
      total > 0
        ? t(`${total}명`, `${total} ${total === 1 ? 'student' : 'students'}`)
        : t('미설정', 'Not set');

    // 참여율 막대 (학급 인원을 정했을 때만)
    const rate = classParticipationRate(data);
    if (total > 0 && rate !== null) {
      participationWrap.hidden = false;
      participationBar.setAttribute('aria-valuenow', String(rate));
      participationBar.setAttribute('aria-valuemax', '100');
      participationBar.setAttribute(
        'aria-valuetext',
        t(
          `학급 ${total}명 중 ${sum}명 참여, ${rate}%`,
          `${sum} of ${total} students participating, ${rate}%`,
        ),
      );
      participationFill.style.width = `${rate}%`;
      participationText.textContent = t(
        `학급 ${total}명 중 ${sum}명 참여 (${rate}%)${sum === total ? ' · 모두 모였어요!' : ''}`,
        `${sum} of ${total} students participating (${rate}%)${sum === total ? ' · Everyone is here!' : ''}`,
      );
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
      query<HTMLElement>(root, `[data-split-high-count="${axisName}"]`).textContent = studentsLabel(
        split.high,
      );
      query<HTMLElement>(root, `[data-split-low-count="${axisName}"]`).textContent = studentsLabel(
        split.low,
      );
    }

    // 유형별 막대
    for (const code of TYPE_CODES) {
      const count = counts[code];
      const width = sum > 0 ? (count / sum) * 100 : 0;
      query<HTMLElement>(root, `[data-fill="${code}"]`).style.width = `${width}%`;
      const countEl = query<HTMLElement>(root, `[data-count="${code}"]`);
      countEl.textContent = studentsLabel(count);
      const pctEl = query<HTMLElement>(root, `[data-pct="${code}"]`);
      const pct = percents ? percents[code] : null;
      pctEl.textContent = pct === null ? '' : `(${pct}%)`;
      pctEl.hidden = pct === null;
    }

    // 안내 문구와 집계 시각
    if (sum === 0) {
      chartNote.textContent = t(
        '아직 모인 카드가 없어요. 손들기 빠른 집계로 세거나, 학생이 결과 화면에서 익명으로 추가하게 해 보세요.',
        'No cards collected yet. Count with the quick hand-raise tally, or have students add themselves anonymously from the result screen.',
      );
      updatedEl.textContent = t('아직 집계 전', 'Not counted yet');
    } else if (sum < 3) {
      chartNote.textContent = t(
        `참여 인원이 3명 이상이 되면 퍼센트를 함께 보여 줘요. 지금은 ${sum}명이라 개수만 표시해요.`,
        `Percentages appear once at least 3 students have joined. With ${sum} ${sum === 1 ? 'student' : 'students'} so far, only counts are shown.`,
      );
      updatedEl.textContent = t(
        `최근 집계 ${formatDateTimeKo(data.updatedAt)}`,
        `Last counted ${formatDateTimeKo(data.updatedAt)}`,
      );
    } else {
      chartNote.textContent = t(
        `퍼센트는 참여 인원 ${sum}명을 기준으로 한 비율이에요. 합계가 100%가 되도록 최대잔여법으로 나눠요.`,
        `Percentages are based on ${sum} participating students. They are split with the largest remainder method so the total adds up to 100%.`,
      );
      updatedEl.textContent = t(
        `최근 집계 ${formatDateTimeKo(data.updatedAt)}`,
        `Last counted ${formatDateTimeKo(data.updatedAt)}`,
      );
    }
    undoBtn.disabled = !store.canUndoClassChange();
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
      toast(t('학급 인원 제한을 없앴어요.', 'Removed the class size limit.'), 'success');
      announce(
        t(
          '학급 인원 제한을 없앴어요. 이제 인원 제한 없이 집계해요.',
          'Removed the class size limit. You can now count without a limit.',
        ),
      );
    } else {
      toast(
        t(
          `학급 인원을 ${nextTotal}명으로 정했어요.`,
          `Class size set to ${nextTotal} ${nextTotal === 1 ? 'student' : 'students'}.`,
        ),
        'success',
      );
      announce(
        t(
          `학급 인원을 ${nextTotal}명으로 정했어요.`,
          `Class size set to ${nextTotal} ${nextTotal === 1 ? 'student' : 'students'}.`,
        ),
      );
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
    boardLabel.textContent = boardMode
      ? t('칠판 모드 끝내기', 'Exit board mode')
      : t('칠판 모드', 'Board mode');
  };

  const setBoardMode = (next: boolean) => {
    if (boardMode === next) return;
    if (next && editingTotal) setEditingTotal(false);
    boardMode = next;
    applyBoardMode();
    if (boardMode) {
      announce(
        t(
          '칠판 모드를 시작했어요. 분포를 크게 보여 줘요. 끝내려면 칠판 모드 끝내기 버튼을 누르세요.',
          'Board mode started. The distribution is shown large. To exit, press the Exit board mode button.',
        ),
      );
    } else {
      announce(t('칠판 모드를 끝냈어요.', 'Exited board mode.'));
    }
    boardBtn.focus({ preventScroll: true });
  };

  // --- 분포 편집 잠금 (실수 방지) ---
  const applyLockState = () => {
    classPageEl.classList.toggle('is-locked', editLocked);
    lockBtn.setAttribute('aria-pressed', String(editLocked));
    lockLabel.textContent = editLocked
      ? t('잠금 풀기', 'Unlock')
      : t('분포 편집 잠금', 'Lock distribution editing');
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
        ? t(
            '분포 편집을 잠갔어요. 실수로 바뀌지 않게 편집 버튼을 숨겼어요.',
            'Locked distribution editing. The edit buttons are hidden so the distribution is not changed by accident.',
          )
        : t(
            '분포 편집 잠금을 풀었어요. 이제 다시 고칠 수 있어요.',
            'Unlocked distribution editing. You can edit again now.',
          ),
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
      title: t('분포를 모두 지울까요?', 'Clear the whole distribution?'),
      message: t(
        '유형별 인원수와 학급 인원이 모두 0으로 돌아가요.',
        'The count for each type and the class size will all go back to 0.',
      ),
      detail: t(
        '이 기기의 학급 분포만 지워지고, 지난 결과 카드는 그대로 남아요. 잠시 뒤 ‘방금 집계 되돌리기’로 되돌릴 수 있지만, 새로고침하면 되돌릴 수 없어요.',
        'Only the class distribution on this device is cleared; past result cards stay as they are. You can undo it shortly with ‘Undo last tally’, but not after refreshing.',
      ),
      confirmLabel: t('모두 지우기', 'Clear all'),
      cancelLabel: t('취소', 'Cancel'),
      tone: 'danger',
      iconName: 'trash',
    });
    if (!confirmed) return;
    store.resetClassCounts();
    toast(t('학급 분포를 초기화했어요.', 'Reset the class distribution.'), 'success');
    announce(t('학급 분포를 모두 0으로 초기화했어요.', 'Reset the whole class distribution to 0.'));
  });

  // --- 방금 집계 되돌리기 ---
  undoBtn.addEventListener('click', () => {
    if (!store.undoClassChange()) return;
    toast(t('방금 한 집계를 되돌렸어요.', 'Undid the last tally change.'), 'success');
    announce(
      t('직전 학급 분포 변경을 되돌렸어요.', 'Undid the previous class distribution change.'),
    );
    undoBtn.focus({ preventScroll: true });
  });

  // --- 예시 분포로 미리보기 ---
  query<HTMLButtonElement>(root, '#load-sample').addEventListener('click', async () => {
    const existing = totalParticipants(store.get().classCounts.counts);
    if (existing > 0) {
      const confirmed = await openConfirmDialog({
        title: t('예시 분포로 바꿀까요?', 'Switch to the sample distribution?'),
        message: t(
          `지금 모아 둔 분포(${existing}명)가 예시 분포 18명으로 바뀌어요. 학급 인원도 18명이 돼요.`,
          `The distribution you have collected (${existing} ${existing === 1 ? 'student' : 'students'}) will be replaced with the 18-student sample distribution. The class size will also be set to 18.`,
        ),
        detail: t(
          '수업 전 연습용이에요. 방금 집계 되돌리기로 되돌리거나 분포 초기화로 지울 수 있어요.',
          'This is for practice before class. You can undo it with Undo last tally or clear it with Reset distribution.',
        ),
        confirmLabel: t('예시로 바꾸기', 'Use sample'),
        cancelLabel: t('취소', 'Cancel'),
        iconName: 'play',
      });
      if (!confirmed) return;
    }
    store.saveClassCounts({
      counts: { ...SAMPLE_CLASS_COUNTS },
      total: SAMPLE_CLASS_TOTAL,
      updatedAt: Date.now(),
    });
    toast(
      t(
        '예시 분포 18명을 불러왔어요. 칠판 모드·인쇄로 연습해 보세요.',
        'Loaded the 18-student sample distribution. Try practicing with board mode and printing.',
      ),
      'success',
    );
    announce(
      t(
        '예시 분포 18명을 불러왔어요. 칠판 모드와 인쇄로 수업을 미리 연습해 볼 수 있어요.',
        'Loaded the 18-student sample distribution. You can preview the lesson with board mode and print materials.',
      ),
    );
  });

  // --- 분포 스냅샷 보관함 ---
  const snapshotSummary = (counts: Record<TypeCode, number>): string => {
    let topCode: TypeCode = TYPE_CODES[0];
    for (const code of TYPE_CODES) if (counts[code] > counts[topCode]) topCode = code;
    const top = getType(topCode);
    const total = totalParticipants(counts);
    const topName = escapeHtml(top.name);
    const topCount = counts[topCode];
    return t(
      `${total}명 · 가장 많은 유형 ${topCode} ${topName} ${topCount}명`,
      `${total} ${total === 1 ? 'student' : 'students'} · Most common type: ${topCode} ${topName} (${topCount} ${topCount === 1 ? 'student' : 'students'})`,
    );
  };

  const renderSnapshots = () => {
    const snapshots = store.get().snapshots;
    if (snapshots.length === 0) {
      snapshotListEl.innerHTML = `<p class="experiment-empty snapshot-empty" data-testid="snapshot-empty">${t('아직 저장한 스냅샷이 없어요. 분포를 모은 뒤 ‘지금 분포 저장’을 눌러 보세요.', 'No saved snapshots yet. Collect a distribution, then press ‘Save current distribution’.')}</p>`;
      return;
    }
    snapshotListEl.innerHTML = `<ul class="snapshot-items">${snapshots
      .map(
        (
          snapshot,
        ) => `<li class="snapshot-item" data-testid="snapshot-item" data-id="${escapeHtml(snapshot.id)}">
          <div class="snapshot-item-copy">
            <p class="snapshot-name">${escapeHtml(snapshot.label)}</p>
            <p class="snapshot-meta">${escapeHtml(formatDateTimeKo(snapshot.savedAt))} · ${snapshotSummary(snapshot.counts)}</p>
          </div>
          <div class="snapshot-actions">
            <button class="btn btn-secondary btn-sm" type="button" data-snapshot-action="load" data-id="${escapeHtml(snapshot.id)}" data-lockable data-testid="snapshot-load">${t('불러오기', 'Load')}</button>
            <button class="btn btn-danger-ghost btn-sm" type="button" data-snapshot-action="delete" data-id="${escapeHtml(snapshot.id)}" aria-label="${escapeHtml(t(`${snapshot.label} 스냅샷 삭제`, `Delete ${snapshot.label} snapshot`))}" data-testid="snapshot-delete">${icon('trash')}<span>${t('삭제', 'Delete')}</span></button>
          </div>
        </li>`,
      )
      .join('')}</ul>`;
  };

  query<HTMLButtonElement>(root, '#save-snapshot').addEventListener('click', () => {
    const outcome = store.saveClassSnapshot(snapshotLabelInput.value);
    if (!outcome.ok) {
      toast(outcome.message, 'error');
      announce(outcome.message);
      return;
    }
    snapshotLabelInput.value = '';
    renderSnapshots();
    toast(
      t(
        `스냅샷 ‘${outcome.snapshot.label}’을 저장했어요.`,
        `Saved snapshot ‘${outcome.snapshot.label}’.`,
      ),
      'success',
    );
    announce(
      t(
        `${outcome.snapshot.label} 스냅샷을 저장했어요. 저장된 스냅샷은 ${store.get().snapshots.length}개예요.`,
        `Saved the ${outcome.snapshot.label} snapshot. You now have ${store.get().snapshots.length} ${store.get().snapshots.length === 1 ? 'snapshot' : 'snapshots'} saved.`,
      ),
    );
  });

  snapshotListEl.addEventListener('click', async (event) => {
    const target = event.target;
    if (!(target instanceof Element)) return;
    const button = target.closest<HTMLButtonElement>('[data-snapshot-action]');
    if (!button) return;
    const id = button.dataset.id;
    if (!id) return;
    const snapshot = store.get().snapshots.find((item) => item.id === id);
    if (!snapshot) return;

    if (button.dataset.snapshotAction === 'delete') {
      const confirmed = await openConfirmDialog({
        title: t('스냅샷을 삭제할까요?', 'Delete this snapshot?'),
        message: t(
          `‘${snapshot.label}’ 스냅샷을 이 기기에서 지워요.`,
          `The ‘${snapshot.label}’ snapshot will be removed from this device.`,
        ),
        detail: t(
          '지금 보고 있는 학급 분포는 그대로 남아요.',
          'The class distribution you are viewing now stays as it is.',
        ),
        confirmLabel: t('삭제', 'Delete'),
        cancelLabel: t('취소', 'Cancel'),
        tone: 'danger',
        iconName: 'trash',
      });
      if (!confirmed) return;
      store.removeClassSnapshot(id);
      renderSnapshots();
      toast(t('스냅샷을 삭제했어요.', 'Deleted the snapshot.'), 'success');
      announce(t('스냅샷을 삭제했어요.', 'Deleted the snapshot.'));
      return;
    }

    if (button.dataset.snapshotAction === 'load') {
      const currentTotal = totalParticipants(store.get().classCounts.counts);
      const snapshotTotal = totalParticipants(snapshot.counts);
      if (currentTotal > 0) {
        const confirmed = await openConfirmDialog({
          title: t('스냅샷으로 분포를 바꿀까요?', 'Replace the distribution with this snapshot?'),
          message: t(
            `지금 모아 둔 분포(${currentTotal}명)가 ‘${snapshot.label}’ 스냅샷(${snapshotTotal}명)으로 바뀌어요.`,
            `The distribution you have collected (${currentTotal} ${currentTotal === 1 ? 'student' : 'students'}) will be replaced with the ‘${snapshot.label}’ snapshot (${snapshotTotal} ${snapshotTotal === 1 ? 'student' : 'students'}).`,
          ),
          detail: t(
            '방금 집계 되돌리기로 한 번 되돌릴 수 있어요.',
            'You can undo it once with Undo last tally.',
          ),
          confirmLabel: t('불러오기', 'Load'),
          cancelLabel: t('취소', 'Cancel'),
          iconName: 'book',
        });
        if (!confirmed) return;
      }
      store.loadClassSnapshot(id);
      renderSnapshots();
      toast(
        t(`‘${snapshot.label}’ 스냅샷을 불러왔어요.`, `Loaded the ‘${snapshot.label}’ snapshot.`),
        'success',
      );
      announce(
        t(
          `${snapshot.label} 스냅샷을 지금 분포로 불러왔어요. 필요하면 방금 집계 되돌리기로 되돌릴 수 있어요.`,
          `Loaded the ${snapshot.label} snapshot as the current distribution. If needed, you can undo it with Undo last tally.`,
        ),
      );
    }
  });

  // --- 분포 백업/복원(JSON) ---
  query<HTMLButtonElement>(root, '#export-class-backup').addEventListener('click', () => {
    downloadTextFile(
      serializeClassBackup(store.exportClassBackup()),
      backupFileName(),
      'application/json;charset=utf-8',
    );
    toast(
      t(
        '분포 백업 파일을 내려받았어요. 다른 기기에서 불러올 수 있어요.',
        'Downloaded the distribution backup file. You can load it on another device.',
      ),
      'success',
    );
    announce(
      t('학급 분포 백업 파일을 내려받았어요.', 'Downloaded the class distribution backup file.'),
    );
  });

  const backupInput = query<HTMLInputElement>(root, '#class-backup-input');
  query<HTMLButtonElement>(root, '#import-class-backup').addEventListener('click', () => {
    backupInput.click();
  });
  backupInput.addEventListener('change', async () => {
    const file = backupInput.files?.[0];
    backupInput.value = '';
    if (!file) return;
    let raw: string;
    try {
      raw = await file.text();
    } catch {
      toast(t('백업 파일을 읽지 못했어요.', 'Could not read the backup file.'), 'error');
      return;
    }
    const parsed = parseClassBackup(raw);
    if (!parsed.ok) {
      toast(parsed.message, 'error');
      announce(parsed.message);
      return;
    }
    const { backup } = parsed;
    const participants = totalParticipants(backup.classCounts.counts);
    const confirmed = await openConfirmDialog({
      title: t('백업 파일로 분포를 불러올까요?', 'Load the distribution from this backup file?'),
      message: t(
        '지금 학급 분포·스냅샷·환경 실험이 백업 파일 내용으로 바뀌어요.',
        'The current class distribution, snapshots, and environment experiment will be replaced with the backup file contents.',
      ),
      detail: t(
        `참여 ${participants}명 · 스냅샷 ${backup.snapshots.length}개 · 환경 실험 ${backup.classExperiment ? `‘${backup.classExperiment.text}’` : '없음'}. 지금 분포는 방금 집계 되돌리기로 한 번 되돌릴 수 있어요.`,
        `${participants} ${participants === 1 ? 'participant' : 'participants'} · ${backup.snapshots.length} ${backup.snapshots.length === 1 ? 'snapshot' : 'snapshots'} · Environment experiment: ${backup.classExperiment ? `‘${backup.classExperiment.text}’` : 'none'}. You can undo the current distribution once with Undo last tally.`,
      ),
      confirmLabel: t('불러오기', 'Load'),
      cancelLabel: t('취소', 'Cancel'),
      iconName: 'upload',
    });
    if (!confirmed) return;
    store.restoreClassBackup(backup);
    expMode = 'view';
    expError = '';
    expReflectionDraft = '';
    renderSnapshots();
    renderClassExperiment();
    toast(
      t(
        '백업 파일에서 학급 분포를 불러왔어요.',
        'Loaded the class distribution from the backup file.',
      ),
      'success',
    );
    announce(
      t(
        `백업 파일에서 학급 분포를 불러왔어요. 참여 ${participants}명이에요.`,
        `Loaded the class distribution from the backup file. ${participants} ${participants === 1 ? 'participant' : 'participants'} included.`,
      ),
    );
  });

  // --- 학급 맞춤 문항(JSON) ---
  query<HTMLButtonElement>(root, '#open-content-editor').addEventListener('click', () => {
    openContentEditorDialog();
  });

  // --- 이번 주 우리 반 환경 실험 ---
  let expMode: 'view' | 'edit' = store.get().classExperiment ? 'view' : 'edit';
  let expDraftText = '';
  let expReflectionDraft = '';
  let expError = '';

  const presetOptions = experimentPresets
    .map((preset) => `<option value="${escapeHtml(preset)}">${escapeHtml(preset)}</option>`)
    .join('');

  function renderClassExperiment(): void {
    const entry = store.get().classExperiment;
    if (entry && expMode === 'view') {
      const due = isClassExperimentDue(entry);
      const days = Math.max(0, daysUntilClassReview(entry));
      const badge =
        entry.status === 'done'
          ? `<span class="experiment-badge is-done">${icon('check')} ${t('해냄', 'Done')}</span>`
          : `<span class="experiment-badge ${due ? 'is-due' : ''}">${due ? t('돌아볼 시간이에요', 'Time to look back') : `D-${days}`}</span>`;
      const startedAt = escapeHtml(formatDateTimeKo(entry.startedAt));
      const metaText =
        entry.status === 'done'
          ? t(
              `${startedAt} 시작 · ${escapeHtml(formatDateTimeKo(entry.completedAt ?? entry.startedAt))} 해냄`,
              `Started ${startedAt} · Done ${escapeHtml(formatDateTimeKo(entry.completedAt ?? entry.startedAt))}`,
            )
          : t(
              `${startedAt} 시작 · ${escapeHtml(formatDateTimeKo(entry.reviewAt))}에 다시 물어봐요`,
              `Started ${startedAt} · Check back on ${escapeHtml(formatDateTimeKo(entry.reviewAt))}`,
            );
      classExpPanel.innerHTML = `<article class="class-exp-card" data-testid="class-exp-card" data-status="${entry.status}">
        <div class="class-exp-head">
          <p class="class-exp-text" data-testid="class-exp-text">${escapeHtml(entry.text)}</p>
          ${badge}
        </div>
        <p class="experiment-card-meta">${metaText}</p>
        ${
          entry.status === 'done'
            ? `${entry.reflection ? `<p class="experiment-reflection-text">“${escapeHtml(entry.reflection)}”</p>` : ''}
               <div class="class-exp-actions">
                 <button class="btn btn-secondary btn-sm" type="button" data-exp-action="new" data-testid="class-exp-new" data-lockable>${icon('refresh')}<span>${t('새 실험 정하기', 'Set a new experiment')}</span></button>
               </div>`
            : `<div class="experiment-reflection">
                 <label class="field-label" for="class-exp-reflection">${t('한 줄 돌아보기', 'One-line reflection')} <span class="field-optional">${t('선택 · 최대 80자', 'Optional · up to 80 characters')}</span></label>
                 <input class="text-input" id="class-exp-reflection" data-class-exp-reflection data-testid="class-exp-reflection" type="text" maxlength="80" value="${escapeHtml(expReflectionDraft)}" placeholder="${escapeHtml(t('예: 조용한 10분이 실제로 도움이 됐어요', 'e.g. Ten quiet minutes really helped'))}" autocomplete="off" />
                 ${expError ? `<p class="field-error" role="alert" data-testid="class-exp-error">${escapeHtml(expError)}</p>` : ''}
               </div>
               <div class="class-exp-actions">
                 <button class="btn btn-primary btn-sm" type="button" data-exp-action="complete" data-testid="class-exp-complete" data-lockable>${icon('check')}<span>${t('해냈어요', 'We did it')}</span></button>
                 <button class="btn btn-secondary btn-sm" type="button" data-exp-action="reschedule" data-testid="class-exp-reschedule" data-lockable>${icon('clock')}<span>${t('일주일 더 해볼래요', 'Try for one more week')}</span></button>
                 <button class="btn btn-ghost btn-sm" type="button" data-exp-action="edit" data-testid="class-exp-edit" data-lockable>${icon('edit')}<span>${t('다른 실험 고르기', 'Choose another experiment')}</span></button>
               </div>`
        }
      </article>`;
      return;
    }

    const selectedPreset =
      expDraftText && !(experimentPresets as readonly string[]).includes(expDraftText)
        ? 'custom'
        : expDraftText || experimentPresets[0];
    const customValue = selectedPreset === 'custom' ? expDraftText : '';
    classExpPanel.innerHTML = `<form class="class-exp-form" data-class-exp-form novalidate>
      <p class="panel-text">${t('이번 주에 우리 반이 함께 해볼 환경 실험을 하나 골라요. 고른 실험은 이 기기에 저장되고 칠판 모드·홈에 보이며, 일주일 뒤 돌아볼 시간을 알려 줘요.', 'Choose one environment experiment for our class to try this week. The chosen experiment is saved on this device, appears in board mode and on Home, and reminds you to look back after one week.')}</p>
      <label class="field-label" for="class-exp-preset">${t('환경 실험 고르기', 'Choose an environment experiment')}</label>
      <select class="text-input select-input" id="class-exp-preset" data-testid="class-exp-preset">
        ${presetOptions}
        <option value="custom">${t('직접 입력', 'Type your own')}</option>
      </select>
      <label class="field-label" for="class-exp-custom">${t('직접 입력', 'Type your own')} <span class="field-optional">${t(`최대 ${CLASS_EXPERIMENT_TEXT_MAX}자`, `Up to ${CLASS_EXPERIMENT_TEXT_MAX} characters`)}</span></label>
      <input class="text-input" id="class-exp-custom" data-testid="class-exp-custom" type="text" maxlength="${CLASS_EXPERIMENT_TEXT_MAX}" value="${escapeHtml(customValue)}" placeholder="${escapeHtml(t('예: 수업 시작 전 1분 호흡하기', 'e.g. Take one minute to breathe before class starts'))}" ${selectedPreset === 'custom' ? '' : 'hidden'} autocomplete="off" />
      ${expError ? `<p class="field-error" role="alert" data-testid="class-exp-error">${escapeHtml(expError)}</p>` : ''}
      <div class="class-exp-actions">
        <button class="btn btn-primary btn-sm" type="submit" data-testid="class-exp-set" data-lockable>${icon('target')}<span>${t('이번 주 실험 정하기', 'Set this week’s experiment')}</span></button>
        ${entry ? `<button class="btn btn-ghost btn-sm" type="button" data-exp-action="cancel" data-testid="class-exp-cancel">${icon('x')}<span>${t('취소', 'Cancel')}</span></button>` : ''}
      </div>
    </form>`;
    const select = classExpPanel.querySelector<HTMLSelectElement>('#class-exp-preset');
    if (select) select.value = selectedPreset;
  }

  classExpPanel.addEventListener('change', (event) => {
    const target = event.target;
    if (target instanceof HTMLSelectElement && target.id === 'class-exp-preset') {
      const custom = classExpPanel.querySelector<HTMLInputElement>('#class-exp-custom');
      if (custom) {
        custom.hidden = target.value !== 'custom';
        if (!custom.hidden) custom.focus();
      }
    }
  });

  classExpPanel.addEventListener('input', (event) => {
    const target = event.target;
    if (!(target instanceof HTMLInputElement)) return;
    if (target.id === 'class-exp-custom') expDraftText = target.value;
    if (target.hasAttribute('data-class-exp-reflection')) expReflectionDraft = target.value;
  });

  classExpPanel.addEventListener('submit', (event) => {
    event.preventDefault();
    const select = classExpPanel.querySelector<HTMLSelectElement>('#class-exp-preset');
    const custom = classExpPanel.querySelector<HTMLInputElement>('#class-exp-custom');
    const text = select?.value === 'custom' ? (custom?.value ?? '') : (select?.value ?? '');
    const outcome = store.setClassExperiment(text);
    if (!outcome.ok) {
      expError = outcome.message;
      expDraftText = text;
      renderClassExperiment();
      toast(outcome.message, 'error');
      announce(outcome.message);
      return;
    }
    expError = '';
    expDraftText = '';
    expMode = 'view';
    renderClassExperiment();
    toast(
      outcome.created
        ? t(
            `이번 주 환경 실험을 ‘${outcome.entry.text}’으로 정했어요.`,
            `Set this week’s environment experiment to ‘${outcome.entry.text}’.`,
          )
        : t(
            '이미 같은 환경 실험을 진행하고 있어요.',
            'You are already doing the same environment experiment.',
          ),
      'success',
    );
    announce(
      outcome.created
        ? t(
            `이번 주 환경 실험을 정했어요. ${outcome.entry.text}`,
            `Set this week’s environment experiment: ${outcome.entry.text}`,
          )
        : t(
            '이미 같은 환경 실험을 진행하고 있어요.',
            'You are already doing the same environment experiment.',
          ),
    );
    query<HTMLElement>(root, '#class-experiment-title').focus({ preventScroll: true });
  });

  classExpPanel.addEventListener('click', (event) => {
    const target = event.target;
    if (!(target instanceof Element)) return;
    const button = target.closest<HTMLButtonElement>('[data-exp-action]');
    if (!button) return;
    const action = button.dataset.expAction;
    const entry = store.get().classExperiment;

    if (action === 'edit') {
      expMode = 'edit';
      expDraftText = entry?.text ?? '';
      expError = '';
      renderClassExperiment();
      classExpPanel.querySelector<HTMLSelectElement>('#class-exp-preset')?.focus();
      return;
    }
    if (action === 'cancel') {
      expMode = 'view';
      expError = '';
      renderClassExperiment();
      return;
    }
    if (action === 'new') {
      expMode = 'edit';
      expDraftText = '';
      expError = '';
      renderClassExperiment();
      classExpPanel.querySelector<HTMLSelectElement>('#class-exp-preset')?.focus();
      return;
    }
    if (!entry) return;

    const reflection =
      classExpPanel.querySelector<HTMLInputElement>('[data-class-exp-reflection]')?.value ??
      expReflectionDraft;
    if (action === 'complete') {
      expReflectionDraft = reflection;
      const outcome = store.completeClassExperiment(reflection);
      if (!outcome.ok) {
        expError = outcome.message;
        renderClassExperiment();
        toast(outcome.message, 'error');
        announce(outcome.message);
        return;
      }
      expError = '';
      expReflectionDraft = '';
      expMode = 'view';
      renderClassExperiment();
      toast(
        t(
          '이번 주 환경 실험을 해냈다고 기록했어요.',
          'Recorded this week’s environment experiment as done.',
        ),
        'success',
      );
      announce(
        t(
          '이번 주 환경 실험을 해냈다고 기록했어요.',
          'Recorded this week’s environment experiment as done.',
        ),
      );
      query<HTMLElement>(root, '#class-experiment-title').focus({ preventScroll: true });
      return;
    }
    if (action === 'reschedule') {
      expReflectionDraft = reflection;
      const outcome = store.rescheduleClassExperiment(reflection);
      if (!outcome.ok) {
        expError = outcome.message;
        renderClassExperiment();
        toast(outcome.message, 'error');
        announce(outcome.message);
        return;
      }
      expError = '';
      renderClassExperiment();
      toast(t('일주일 뒤에 다시 돌아볼게요.', 'We will look back again in one week.'), 'success');
      announce(
        t(
          '환경 실험을 일주일 더 이어가도록 미뤘어요.',
          'Postponed the environment experiment for one more week.',
        ),
      );
    }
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
  renderSnapshots();
  renderClassExperiment();
  const stopLivePanel = mountLiveRoomPanel(root);

  return () => {
    unsubscribe();
    stopLivePanel();
    document.body.classList.remove('board-mode');
  };
}
