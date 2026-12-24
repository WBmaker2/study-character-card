import { store } from '../app/store';
import { contentPack, getType, getTypeOrNull } from '../domain/content';
import { daysUntilDue, isExperimentDue, pickReminderExperiment } from '../domain/experiments';
import type { CardTheme, TypeCode } from '../domain/types';
import { announce, escapeHtml, formatDateKo, query } from './dom';
import { type IconName, icon } from './icons';
import { stampBadgeHtml } from './stamp';
import { toast } from './toast';

interface SampleSpec {
  code: TypeCode;
  theme: CardTheme;
  position: 'left' | 'center' | 'right';
  tape: 'left' | 'right' | 'center';
}

const SAMPLE_CARDS: SampleSpec[] = [
  { code: 'MPT', theme: 'sunset', position: 'left', tape: 'left' },
  { code: 'EPS', theme: 'basic', position: 'center', tape: 'center' },
  { code: 'EIS', theme: 'forest', position: 'right', tape: 'right' },
];

const AXIS_CARDS: {
  iconName: IconName;
  title: string;
  high: string;
  low: string;
  text: string;
  tone: string;
}[] = [
  {
    iconName: 'clock',
    title: '하루 중 언제',
    high: '아침',
    low: '저녁',
    text: '머리가 가장 맑게 돌아가는 시간대를 살펴봐요.',
    tone: 'sun',
  },
  {
    iconName: 'target',
    title: '어떻게 시작',
    high: '계획',
    low: '즉흥',
    text: '할 일을 미리 정하는 편인지, 떠오르는 대로 하는 편인지 알아봐요.',
    tone: 'sky',
  },
  {
    iconName: 'users',
    title: '누구와 함께',
    high: '함께',
    low: '혼자',
    text: '친구와 있을 때 집중이 잘되는지, 조용한 혼자만의 시간이 필요한지 살펴봐요.',
    tone: 'leaf',
  },
];

function sampleCardHtml(sample: SampleSpec): string {
  const type = getType(sample.code);
  const meta = contentPack.axes;
  const axisWords = [
    sample.code[0] === meta.morning.highChar ? meta.morning.highLabel : meta.morning.lowLabel,
    sample.code[1] === meta.planner.highChar ? meta.planner.highLabel : meta.planner.lowLabel,
    sample.code[2] === meta.together.highChar ? meta.together.highLabel : meta.together.lowLabel,
  ];
  return `<div class="mini-card mini-card--${sample.position}" data-theme="${sample.theme}">
    <span class="tape tape--${sample.tape}" aria-hidden="true"></span>
    <div class="mini-card-top">
      <span class="mini-card-kicker">STUDY CHARACTER</span>
      ${stampBadgeHtml(sample.code, sample.theme, 'mini-card-stamp')}
    </div>
    <span class="mini-card-code">${type.code}</span>
    <strong class="mini-card-name">${escapeHtml(type.name)}</strong>
    <p class="mini-card-axis">${escapeHtml(axisWords.join(' · '))}</p>
    <span class="mini-card-rule" aria-hidden="true"></span>
  </div>`;
}

export function openPastResultsDialog(): void {
  const dialog = document.createElement('dialog');
  dialog.className = 'modal past-modal';
  dialog.setAttribute('aria-labelledby', 'past-modal-title');

  const card = document.createElement('div');
  card.className = 'modal-card past-card';

  const head = document.createElement('div');
  head.className = 'modal-head';
  const titles = document.createElement('div');
  const kicker = document.createElement('p');
  kicker.className = 'modal-kicker';
  kicker.textContent = '이 기기에만 저장됨';
  const title = document.createElement('h2');
  title.className = 'modal-title';
  title.id = 'past-modal-title';
  title.tabIndex = -1;
  title.textContent = '지난 결과';
  titles.append(kicker, title);
  head.appendChild(titles);

  const closeIcon = document.createElement('button');
  closeIcon.type = 'button';
  closeIcon.className = 'icon-close-btn';
  closeIcon.setAttribute('aria-label', '지난 결과 닫기');
  closeIcon.innerHTML = icon('x');
  closeIcon.addEventListener('click', () => dialog.close());
  head.appendChild(closeIcon);
  card.appendChild(head);

  const body = document.createElement('div');
  body.className = 'past-body';
  card.appendChild(body);

  const buildEmpty = () => {
    const empty = document.createElement('div');
    empty.className = 'past-empty';
    const emptyIcon = document.createElement('span');
    emptyIcon.className = 'past-empty-icon';
    emptyIcon.innerHTML = icon('book');
    const emptyTitle = document.createElement('p');
    emptyTitle.className = 'past-empty-title';
    emptyTitle.textContent = '아직 만든 카드가 없어요';
    const emptyText = document.createElement('p');
    emptyText.className = 'past-empty-text';
    emptyText.textContent =
      '9문항에 답하면 나만의 공부 캐릭터 카드를 받을 수 있어요. 약 2분이면 충분해요.';
    const emptyBtn = document.createElement('a');
    emptyBtn.className = 'btn btn-primary';
    emptyBtn.href = '#/test';
    emptyBtn.textContent = '테스트 시작하기';
    emptyBtn.addEventListener('click', () => dialog.close());
    empty.append(emptyIcon, emptyTitle, emptyText, emptyBtn);
    return empty;
  };

  const renderBody = () => {
    const results = store.get().results;
    body.innerHTML = '';
    if (results.length === 0) {
      body.appendChild(buildEmpty());
      return;
    }

    const intro = document.createElement('p');
    intro.className = 'modal-message';
    intro.textContent =
      '최근 5개까지 이 기기에 저장돼요. 유형 코드·세 축 점수·날짜만 남고, 고른 답변은 저장하지 않아요.';
    body.appendChild(intro);

    const list = document.createElement('ul');
    list.className = 'past-list';
    list.dataset.testid = 'past-list';

    results.forEach((result) => {
      const type = getTypeOrNull(result.typeCode);
      const isCurrentVersion = result.contentVersion === contentPack.version && type !== null;
      const item = document.createElement('li');
      item.className = 'past-item';
      item.dataset.testid = `past-item-${result.answeredAt}`;

      if (isCurrentVersion && type) {
        const link = document.createElement('a');
        link.className = 'past-link';
        link.href = `#/result?at=${result.answeredAt}`;
        link.dataset.testid = 'past-result-link';
        link.innerHTML = `${stampBadgeHtml(result.typeCode, store.get().settings.theme, 'past-stamp')}
          <span class="past-info">
            <span class="past-code">${escapeHtml(type.code)}</span>
            <span class="past-name">${escapeHtml(type.name)}</span>
          </span>
          <span class="past-date">${escapeHtml(formatDateKo(result.answeredAt))}</span>
          <span class="past-arrow">${icon('arrowRight')}</span>`;
        link.addEventListener('click', () => dialog.close());
        item.appendChild(link);
      } else {
        const unavailable = document.createElement('div');
        unavailable.className = 'past-link past-link--disabled';
        const code = document.createElement('span');
        code.className = 'past-code';
        code.textContent = result.typeCode;
        const info = document.createElement('span');
        info.className = 'past-info';
        const name = document.createElement('span');
        name.className = 'past-name';
        name.textContent = '지난 결과는 이전 버전이에요';
        const date = document.createElement('span');
        date.className = 'past-date';
        date.textContent = formatDateKo(result.answeredAt);
        info.appendChild(name);
        unavailable.append(code, info, date);
        item.appendChild(unavailable);
      }

      const deleteBtn = document.createElement('button');
      deleteBtn.type = 'button';
      deleteBtn.className = 'past-delete';
      deleteBtn.dataset.testid = 'past-delete';
      deleteBtn.setAttribute(
        'aria-label',
        `${isCurrentVersion && type ? type.name : result.typeCode} 결과 삭제`,
      );
      deleteBtn.title = '삭제';
      deleteBtn.innerHTML = icon('trash');
      deleteBtn.addEventListener('click', () => {
        store.removeResult(result.answeredAt);
        renderBody();
        toast('지난 결과를 삭제했어요.', 'success');
        announce('지난 결과를 삭제했어요.');
        title.focus({ preventScroll: true });
      });
      item.appendChild(deleteBtn);
      list.appendChild(item);
    });
    body.appendChild(list);
  };

  renderBody();

  const actions = document.createElement('div');
  actions.className = 'modal-actions modal-actions--end';
  const closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.className = 'btn btn-secondary';
  closeBtn.textContent = '닫기';
  closeBtn.addEventListener('click', () => dialog.close());
  actions.appendChild(closeBtn);
  card.appendChild(actions);

  dialog.appendChild(card);
  dialog.addEventListener('close', () => dialog.remove());
  dialog.addEventListener('click', (event) => {
    if (event.target === dialog) dialog.close();
  });
  document.body.appendChild(dialog);
  dialog.showModal();
  closeIcon.focus();
}

export function renderHome(root: HTMLElement): () => void {
  const data = store.get();
  const results = data.results;
  const activeExperiments = data.experiments.filter((entry) => entry.status === 'active');
  const reminder = pickReminderExperiment(data.experiments);
  const reminderDue = reminder ? isExperimentDue(reminder) : false;
  const reminderType = reminder ? getTypeOrNull(reminder.typeCode) : null;
  const reminderDays = reminder ? Math.max(0, daysUntilDue(reminder)) : 0;

  root.innerHTML = `
    <div class="page home-page">
      <section class="home-hero" aria-labelledby="home-title">
        <div class="hero-copy">
          <p class="eyebrow"><span class="eyebrow-stamp">9문항</span><span>약 2분</span><span class="eyebrow-sep" aria-hidden="true">/</span><span>정답 없음</span></p>
          <h1 class="hero-title" id="home-title">
            공부할 때, 나는
            <span class="hero-title-line"><span class="hero-mark">어떤 캐릭터</span>일까?</span>
          </h1>
          <p class="hero-lead">
            아침형? 저녁형? 계획형? 즉흥형?<br />
            9가지 질문으로 나에게 편한 공부 환경을 찾아 카드로 만들어 봐요.
          </p>
          <div class="hero-note" role="note">
            <span class="hero-note-icon">${icon('info')}</span>
            <p><strong>재미로 보는 공부 습관 힌트예요.</strong> 나를 진단하거나 점수를 매기는 검사가 아니에요. 오늘 컨디션에 따라 결과가 달라질 수 있어요.</p>
          </div>
          <div class="hero-actions">
            <a class="btn btn-primary btn-lg btn-pulse" href="#/test" data-testid="start-test">
              <span>테스트 시작하기</span>${icon('arrowRight')}
            </a>
            <button class="btn btn-secondary btn-lg" id="open-past-btn" type="button" data-testid="open-past">
              <span>지난 결과 보기</span>
              <span class="count-badge" aria-label="저장된 결과 ${results.length}개">${results.length}</span>
            </button>
            <a class="btn btn-ghost btn-lg hero-note-btn" href="#/experiments" data-testid="open-experiments">
              ${icon('book')}<span>실험 노트</span>
              <span class="count-badge count-badge--soft" aria-hidden="true" data-experiment-badge>${activeExperiments.length}</span>
              <span class="sr-only" data-experiment-count-label>${activeExperiments.length}개 진행 중</span>
            </a>
          </div>
          <p class="privacy-note">${icon('lock')}<span>이름·학교·연락처는 묻지 않아요. 모든 기록은 이 기기에만 저장돼요.</span></p>
        </div>

        <figure class="hero-art" aria-labelledby="hero-art-caption">
          <div class="hero-art-stage" aria-hidden="true">
            <span class="art-blob" aria-hidden="true"></span>
            <span class="art-sticker">카드 예시</span>
            ${SAMPLE_CARDS.map(sampleCardHtml).join('')}
            <span class="art-doodle art-doodle--star" aria-hidden="true">${icon('sparkles')}</span>
          </div>
          <figcaption id="hero-art-caption" class="hero-art-caption">
            카드 예시: 햇살 아침 메이트(MPT), 밤의 조용한 전략가(EPS), 심야 번개 몰입러(EIS)
          </figcaption>
        </figure>
      </section>

      ${
        reminder
          ? `<section class="experiment-reminder" aria-labelledby="experiment-reminder-title" data-testid="experiment-reminder">
              <span class="experiment-reminder-icon" aria-hidden="true">${icon('target')}</span>
              <div class="experiment-reminder-copy">
                <p class="experiment-reminder-kicker">이번 주 실험${reminderDue ? ' · 돌아볼 시간' : ''}</p>
                <h2 class="experiment-reminder-title" id="experiment-reminder-title">${reminderDue ? '저장한 실험을 돌아볼 시간이에요' : '저장한 실험을 이어가고 있어요'}</h2>
                <p class="experiment-reminder-text">${escapeHtml(reminder.experiment)}</p>
                <p class="experiment-reminder-meta">${escapeHtml(reminder.typeCode)} ${escapeHtml(reminderType?.name ?? '')} · ${reminderDue ? '지금 돌아볼 수 있어요' : `D-${reminderDays}`}${activeExperiments.length > 1 ? ` · 외 ${activeExperiments.length - 1}개` : ''}</p>
              </div>
              <a class="btn btn-secondary experiment-reminder-btn" href="#/experiments" data-testid="reminder-open-experiments">
                <span>${reminderDue ? '돌아보기' : '실험 노트 열기'}</span>${icon('arrowRight')}
              </a>
            </section>`
          : ''
      }

      <section class="axis-section" aria-labelledby="axis-heading">
        <div class="section-head">
          <p class="section-kicker">이런 걸 살펴봐요</p>
          <h2 class="section-title" id="axis-heading">세 가지 축으로 내 공부 리듬을 찾아요</h2>
        </div>
        <div class="axis-card-grid">
          ${AXIS_CARDS.map(
            (item, index) => `
            <article class="axis-card axis-card--${item.tone}">
              <div class="axis-card-top">
                <span class="axis-card-icon">${icon(item.iconName)}</span>
                <span class="axis-card-index" aria-hidden="true">${String(index + 1).padStart(2, '0')}</span>
              </div>
              <h3 class="axis-card-title">${item.title}</h3>
              <p class="axis-pair"><span class="axis-pill axis-pill--high">${item.high}</span><span class="axis-connector" aria-hidden="true">${icon('arrowRight')}</span><span class="axis-pill axis-pill--low">${item.low}</span></p>
              <p class="axis-card-text">${item.text}</p>
            </article>`,
          ).join('')}
        </div>
      </section>

      <section class="teacher-band" aria-labelledby="teacher-heading">
        <div class="teacher-band-copy">
          <p class="teacher-kicker">${icon('users')}<span>교사용 · 학급활동</span></p>
          <h2 class="teacher-title" id="teacher-heading">한 기기로 우리 반 분포를 만들어요</h2>
          <p class="teacher-text">
            손들기 빠른 집계로 유형을 세거나, 기기를 돌려가며 학생이 결과 화면에서 익명으로 추가할 수 있어요.
            나온 분포로 “우리 반에 어떤 공부 환경이 필요할까?”를 함께 이야기해 봐요.
          </p>
          <p class="teacher-privacy">${icon('lock')}<span>이름·답변·점수는 모으지 않고 유형 카운트만 이 기기에 저장해요.</span></p>
        </div>
        <div class="teacher-band-action">
          <span class="teacher-stamp" aria-hidden="true">함께<br />토론</span>
          <a class="btn btn-yellow btn-lg" href="#/class" data-testid="go-class">
            <span>우리 반 분포 만들기</span>${icon('arrowRight')}
          </a>
        </div>
      </section>
    </div>
  `;

  query<HTMLButtonElement>(root, '#open-past-btn').addEventListener('click', openPastResultsDialog);

  // 지난 결과 대화상자에서 결과를 지우면 홈의 개수 배지도 바로 맞춘다.
  const pastBadge = query<HTMLElement>(root, '#open-past-btn .count-badge');
  const experimentBadge = query<HTMLElement>(root, '[data-experiment-badge]');
  const experimentCountLabel = query<HTMLElement>(root, '[data-experiment-count-label]');
  const unsubscribe = store.subscribe((next) => {
    pastBadge.textContent = String(next.results.length);
    pastBadge.setAttribute('aria-label', `저장된 결과 ${next.results.length}개`);
    const activeCount = next.experiments.filter((entry) => entry.status === 'active').length;
    experimentBadge.textContent = String(activeCount);
    experimentCountLabel.textContent = `${activeCount}개 진행 중`;
  });
  return unsubscribe;
}
