import { store } from '../app/store';
import { daysUntilClassReview, isClassExperimentDue } from '../domain/class-experiment';
import { contentPack, getType, getTypeOrNull } from '../domain/content';
import { daysUntilDue, isExperimentDue, pickReminderExperiment } from '../domain/experiments';
import { type AxisTrend, buildScoreTrend } from '../domain/trend';
import type { CardTheme, TypeCode } from '../domain/types';
import { t } from '../i18n';
import { announce, escapeHtml, formatDateKo, query } from './dom';
import { type IconName, icon } from './icons';
import { stampBadgeHtml } from './stamp';
import { toast } from './toast';
import { openUpdatesDialog } from './updates';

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

function axisCards(): {
  iconName: IconName;
  title: string;
  high: string;
  low: string;
  text: string;
  tone: string;
}[] {
  return [
    {
      iconName: 'clock',
      title: t('하루 중 언제', 'What time of day'),
      high: t('아침', 'Morning'),
      low: t('저녁', 'Evening'),
      text: t(
        '머리가 가장 맑게 돌아가는 시간대를 살펴봐요.',
        'Explore the time of day when your head feels clearest.',
      ),
      tone: 'sun',
    },
    {
      iconName: 'target',
      title: t('어떻게 시작', 'How you start'),
      high: t('계획', 'Plan'),
      low: t('즉흥', 'Spontaneous'),
      text: t(
        '할 일을 미리 정하는 편인지, 떠오르는 대로 하는 편인지 알아봐요.',
        'See whether you plan tasks ahead or go with what comes to mind.',
      ),
      tone: 'sky',
    },
    {
      iconName: 'users',
      title: t('누구와 함께', 'Who you study with'),
      high: t('함께', 'Together'),
      low: t('혼자', 'Solo'),
      text: t(
        '친구와 있을 때 집중이 잘되는지, 조용한 혼자만의 시간이 필요한지 살펴봐요.',
        'See whether you focus better with friends or need quiet time alone.',
      ),
      tone: 'leaf',
    },
  ];
}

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

/** 지난 결과 3축 점수 변화를 작은 선 그래프 3개로 그린다. (높이 = 왼쪽 아침·계획·함께 기준 0~9점) */
function trendPanelHtml(trend: AxisTrend[]): string {
  const width = 220;
  const height = 76;
  const padX = 18;
  const padTop = 18;
  const padBottom = 18;
  const plotHeight = height - padTop - padBottom;
  const baseline = padTop + plotHeight;

  const charts = trend
    .map((item) => {
      const count = item.points.length;
      const stepX = count > 1 ? (width - padX * 2) / (count - 1) : 0;
      const coords = item.points.map((point, index) => ({
        x: padX + index * stepX,
        y: padTop + plotHeight * (1 - point.score / 9),
        point,
      }));
      const polyline = coords
        .map((coord) => `${coord.x.toFixed(1)},${coord.y.toFixed(1)}`)
        .join(' ');
      const dots = coords
        .map(
          (coord) =>
            `<circle cx="${coord.x.toFixed(1)}" cy="${coord.y.toFixed(1)}" r="4"></circle>
             <text x="${coord.x.toFixed(1)}" y="${Math.max(11, coord.y - 8).toFixed(1)}" text-anchor="middle">${coord.point.score}</text>`,
        )
        .join('');
      const summary = t(
        `${item.highLabel}·${item.lowLabel} 점수: ${item.points.map((point) => `${point.score}점`).join(' → ')}. 최근 결과는 ${item.points[count - 1].text}예요.`,
        `${item.highLabel}–${item.lowLabel} scores: ${item.points.map((point) => point.score).join(' → ')}. The latest result is ${item.points[count - 1].text}.`,
      );
      const latest = item.points[count - 1];
      return `<figure class="trend-card" data-testid="trend-${item.axis}">
        <figcaption class="trend-card-head">
          <span class="trend-card-axis"><strong>${escapeHtml(item.highLabel)}</strong><span aria-hidden="true"> ↔ </span><strong>${escapeHtml(item.lowLabel)}</strong></span>
          <span class="trend-card-latest">${escapeHtml(latest.text)}</span>
        </figcaption>
        <svg class="trend-svg" viewBox="0 0 ${width} ${height}" aria-hidden="true" focusable="false">
          <line class="trend-baseline" x1="${padX - 6}" y1="${baseline}" x2="${width - padX + 6}" y2="${baseline}"></line>
          <polyline class="trend-line" points="${polyline}"></polyline>
          <g class="trend-dots">${dots}</g>
        </svg>
        <figcaption class="trend-card-ends" aria-hidden="true"><span>${escapeHtml(t(`${item.highLabel} 쪽이 높아요`, `${item.highLabel} side is higher`))}</span><span>${escapeHtml(t(`${item.lowLabel} 쪽이 높아요`, `${item.lowLabel} side is higher`))}</span></figcaption>
        <p class="sr-only">${escapeHtml(summary)}</p>
      </figure>`;
    })
    .join('');

  return `<section class="trend-panel" data-testid="trend-panel" aria-labelledby="trend-title">
    <h3 class="trend-title" id="trend-title">${icon('chart')}<span>${escapeHtml(t('세 축 변화', 'Three-axis trends'))}</span></h3>
    <p class="trend-note">${escapeHtml(t('오래된 결과에서 최근 순서로 이어요. 높이가 높을수록 왼쪽(아침·계획·함께) 성향이에요. 점수 변화는 성장·퇴보가 아니에요.', 'Shown from the oldest result to the newest. Higher points mean a stronger tendency toward the left side (Morning, Plan, Together). Score changes are not growth or regression.'))}</p>
    <div class="trend-grid">${charts}</div>
  </section>`;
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
  kicker.textContent = t('이 기기에만 저장됨', 'Saved only on this device');
  const title = document.createElement('h2');
  title.className = 'modal-title';
  title.id = 'past-modal-title';
  title.tabIndex = -1;
  title.textContent = t('지난 결과', 'Past results');
  titles.append(kicker, title);
  head.appendChild(titles);

  const closeIcon = document.createElement('button');
  closeIcon.type = 'button';
  closeIcon.className = 'icon-close-btn';
  closeIcon.setAttribute('aria-label', t('지난 결과 닫기', 'Close past results'));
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
    emptyTitle.textContent = t('아직 만든 카드가 없어요', 'No cards made yet');
    const emptyText = document.createElement('p');
    emptyText.className = 'past-empty-text';
    emptyText.textContent = t(
      '9문항에 답하면 나만의 공부 캐릭터 카드를 받을 수 있어요. 약 2분이면 충분해요.',
      'Answer 9 questions to get your own study character card. About 2 minutes is all it takes.',
    );
    const emptyBtn = document.createElement('a');
    emptyBtn.className = 'btn btn-primary';
    emptyBtn.href = '#/test';
    emptyBtn.textContent = t('테스트 시작하기', 'Start the test');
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
    intro.textContent = t(
      '최근 5개까지 이 기기에 저장돼요. 유형 코드·세 축 점수·날짜만 남고, 고른 답변은 저장하지 않아요.',
      'The latest 5 results are saved on this device. Only the type code, three-axis scores, and date are kept; your answers are not saved.',
    );
    body.appendChild(intro);

    const trend = buildScoreTrend(results);
    if (trend) {
      const trendWrap = document.createElement('div');
      trendWrap.innerHTML = trendPanelHtml(trend);
      if (trendWrap.firstElementChild) body.appendChild(trendWrap.firstElementChild);
    }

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
        name.textContent = t(
          '지난 결과는 이전 버전이에요',
          'This past result is from an older version',
        );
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
        t(
          `${isCurrentVersion && type ? type.name : result.typeCode} 결과 삭제`,
          `Delete ${isCurrentVersion && type ? type.name : result.typeCode} result`,
        ),
      );
      deleteBtn.title = t('삭제', 'Delete');
      deleteBtn.innerHTML = icon('trash');
      deleteBtn.addEventListener('click', () => {
        store.removeResult(result.answeredAt);
        renderBody();
        toast(t('지난 결과를 삭제했어요.', 'Deleted the past result.'), 'success');
        announce(t('지난 결과를 삭제했어요.', 'Deleted the past result.'));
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
  closeBtn.textContent = t('닫기', 'Close');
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
  const classExperiment =
    data.classExperiment && data.classExperiment.status === 'active' ? data.classExperiment : null;
  const classExperimentDue = classExperiment ? isClassExperimentDue(classExperiment) : false;
  const classExperimentDays = classExperiment
    ? Math.max(0, daysUntilClassReview(classExperiment))
    : 0;

  root.innerHTML = `
    <div class="page home-page">
      <section class="home-hero" aria-labelledby="home-title">
        <div class="hero-copy">
          <p class="eyebrow"><span class="eyebrow-stamp">${t('9문항', '9 questions')}</span><span>${t('약 2분', 'About 2 min')}</span><span class="eyebrow-sep" aria-hidden="true">/</span><span>${t('정답 없음', 'No right answers')}</span></p>
          <h1 class="hero-title" id="home-title">
            ${t('공부할 때, 나는', 'When I study, what kind of')}
            <span class="hero-title-line"><span class="hero-mark">${t('어떤 캐릭터', 'character')}</span>${t('일까?', ' am I?')}</span>
          </h1>
          <p class="hero-lead">
            ${t('아침형? 저녁형? 계획형? 즉흥형?', 'Morning type? Night type? Planner? Spontaneous?')}<br />
            ${t('9가지 질문으로 나에게 편한 공부 환경을 찾아 카드로 만들어 봐요.', 'Find the study environment that feels right for you with 9 questions and turn it into a card.')}
          </p>
          <div class="hero-note" role="note">
            <span class="hero-note-icon">${icon('info')}</span>
            <p><strong>${t('재미로 보는 공부 습관 힌트예요.', 'A playful study-habit hint.')}</strong> ${t('나를 진단하거나 점수를 매기는 검사가 아니에요. 오늘 컨디션에 따라 결과가 달라질 수 있어요.', 'This is not a test that diagnoses or scores you. Results can change with your condition today.')}</p>
          </div>
          <div class="hero-actions">
            <a class="btn btn-primary btn-lg btn-pulse" href="#/test" data-testid="start-test">
              <span>${t('테스트 시작하기', 'Start the test')}</span>${icon('arrowRight')}
            </a>
            <button class="btn btn-secondary btn-lg" id="open-past-btn" type="button" data-testid="open-past">
              <span>${t('지난 결과 보기', 'View past results')}</span>
              <span class="count-badge" aria-label="${t(`저장된 결과 ${results.length}개`, `${results.length} saved result${results.length === 1 ? '' : 's'}`)}">${results.length}</span>
            </button>
            <a class="btn btn-ghost btn-lg hero-note-btn" href="#/experiments" data-testid="open-experiments">
              ${icon('book')}<span>${t('실험 노트', 'Experiment note')}</span>
              <span class="count-badge count-badge--soft" aria-hidden="true" data-experiment-badge>${activeExperiments.length}</span>
              <span class="sr-only" data-experiment-count-label>${t(`${activeExperiments.length}개 진행 중`, `${activeExperiments.length} in progress`)}</span>
            </a>
            <a class="btn btn-ghost btn-lg hero-note-btn" href="#/exam-routine" data-testid="open-exam-routine">
              ${icon('calendar')}<span>${t('시험 기간 루틴', 'Exam-period routine')}</span>
            </a>
          </div>
          <p class="privacy-note">${icon('lock')}<span>${t('이름·학교·연락처는 묻지 않아요. 모든 기록은 이 기기에만 저장돼요.', 'We do not ask for your name, school, or contact info. All records are saved only on this device.')}</span></p>
        </div>

        <figure class="hero-art" aria-labelledby="hero-art-caption">
          <div class="hero-art-stage" aria-hidden="true">
            <span class="art-blob" aria-hidden="true"></span>
            <span class="art-sticker">${t('카드 예시', 'Card examples')}</span>
            ${SAMPLE_CARDS.map(sampleCardHtml).join('')}
            <span class="art-doodle art-doodle--star" aria-hidden="true">${icon('sparkles')}</span>
          </div>
          <figcaption id="hero-art-caption" class="hero-art-caption">
            ${t('카드 예시: 햇살 아침 메이트(MPT), 밤의 조용한 전략가(EPS), 심야 번개 몰입러(EIS)', `Card examples: ${getType('MPT').name} (MPT), ${getType('EPS').name} (EPS), ${getType('EIS').name} (EIS)`)}
          </figcaption>
        </figure>
      </section>

      ${
        reminder
          ? `<section class="experiment-reminder" aria-labelledby="experiment-reminder-title" data-testid="experiment-reminder">
              <span class="experiment-reminder-icon" aria-hidden="true">${icon('target')}</span>
              <div class="experiment-reminder-copy">
                <p class="experiment-reminder-kicker">${t('이번 주 실험', "This week's experiment")}${reminderDue ? t(' · 돌아볼 시간', ' · time to review') : ''}</p>
                <h2 class="experiment-reminder-title" id="experiment-reminder-title">${reminderDue ? t('저장한 실험을 돌아볼 시간이에요', 'Time to look back on your saved experiment') : t('저장한 실험을 이어가고 있어요', 'You are keeping your saved experiment going')}</h2>
                <p class="experiment-reminder-text">${escapeHtml(reminder.experiment)}</p>
                <p class="experiment-reminder-meta">${escapeHtml(reminder.typeCode)} ${escapeHtml(reminderType?.name ?? '')} · ${reminderDue ? t('지금 돌아볼 수 있어요', 'You can review it now') : `D-${reminderDays}`}${activeExperiments.length > 1 ? t(` · 외 ${activeExperiments.length - 1}개`, ` · +${activeExperiments.length - 1} more`) : ''}</p>
              </div>
              <a class="btn btn-secondary experiment-reminder-btn" href="#/experiments" data-testid="reminder-open-experiments">
                <span>${reminderDue ? t('돌아보기', 'Review') : t('실험 노트 열기', 'Open experiment note')}</span>${icon('arrowRight')}
              </a>
            </section>`
          : ''
      }

      <section class="axis-section" aria-labelledby="axis-heading">
        <div class="section-head">
          <p class="section-kicker">${t('이런 걸 살펴봐요', 'What we look at')}</p>
          <h2 class="section-title" id="axis-heading">${t('세 가지 축으로 내 공부 리듬을 찾아요', 'Find your study rhythm across three axes')}</h2>
        </div>
        <div class="axis-card-grid">
          ${axisCards()
            .map(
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
            )
            .join('')}
        </div>
      </section>

      <section class="teacher-band" aria-labelledby="teacher-heading">
        <div class="teacher-band-copy">
          <p class="teacher-kicker">${icon('users')}<span>${t('교사용 · 학급활동', 'For teachers · class activity')}</span></p>
          <h2 class="teacher-title" id="teacher-heading">${t('한 기기로 우리 반 분포를 만들어요', 'Build your class distribution on one device')}</h2>
          <p class="teacher-text">
            ${t('손들기 빠른 집계로 유형을 세거나, 기기를 돌려가며 학생이 결과 화면에서 익명으로 추가할 수 있어요. 나온 분포로 “우리 반에 어떤 공부 환경이 필요할까?”를 함께 이야기해 봐요.', 'Count types with quick hand tally, or pass the device around so students can add anonymously from the result screen. Use the distribution to talk together about what study environment your class needs.')}
          </p>
          ${
            classExperiment
              ? `<p class="teacher-experiment" data-testid="home-class-experiment">${icon('target')}<span><strong>${t('이번 주 우리 반 환경 실험:', "This week's class experiment:")}</strong> ${escapeHtml(classExperiment.text)} · ${classExperimentDue ? t('돌아볼 시간이에요', 'time to review') : `D-${classExperimentDays}`}</span></p>`
              : ''
          }
          <p class="teacher-privacy">${icon('lock')}<span>${t('이름·답변·점수는 모으지 않고 유형 카운트만 이 기기에 저장해요.', 'No names, answers, or scores are collected; only type counts are saved on this device.')}</span></p>
        </div>
        <div class="teacher-band-action">
          <span class="teacher-stamp" aria-hidden="true">${t('함께<br />토론', 'Talk<br />together')}</span>
          <a class="btn btn-yellow btn-lg" href="#/class" data-testid="go-class">
            <span>${t('우리 반 분포 만들기', 'Build class distribution')}</span>${icon('arrowRight')}
          </a>
        </div>
      </section>

      <section class="home-updates" aria-labelledby="home-updates-title" data-testid="home-updates">
        <div class="home-updates-copy">
          <p class="section-kicker">${t('만들어 온 기록', 'Made over time')}</p>
          <h2 class="home-updates-title" id="home-updates-title">${t('처음부터 지금까지 이렇게 바뀌었어요', 'See how it has grown from day one')}</h2>
          <p class="home-updates-text">${t('날짜별로 어떤 점이 달라졌는지 모아 볼 수 있어요.', 'Check what changed on each date.')}</p>
        </div>
        <button type="button" class="btn btn-secondary btn-lg" id="open-updates" data-testid="open-updates">
          ${icon('refresh')}<span>${t('업데이트 내역', 'Update history')}</span>
        </button>
      </section>

      <p class="home-disclaimer" data-testid="home-disclaimer">${icon('info')}<span><strong>${t('재미로 보는 공부 습관 힌트예요.', 'A playful study-habit hint.')}</strong> ${t('학습 능력·성격·진로 적성을 진단하는 검사가 아니며, 결과를 성적·행동 평가에 쓰지 않아요.', 'This is not a test of learning ability, personality, or career aptitude, and results are not for grades or behavior assessments.')}</span></p>
    </div>
  `;

  query<HTMLButtonElement>(root, '#open-past-btn').addEventListener('click', openPastResultsDialog);
  query<HTMLButtonElement>(root, '#open-updates').addEventListener('click', openUpdatesDialog);

  // 지난 결과 대화상자에서 결과를 지우면 홈의 개수 배지도 바로 맞춘다.
  const pastBadge = query<HTMLElement>(root, '#open-past-btn .count-badge');
  const experimentBadge = query<HTMLElement>(root, '[data-experiment-badge]');
  const experimentCountLabel = query<HTMLElement>(root, '[data-experiment-count-label]');
  const unsubscribe = store.subscribe((next) => {
    pastBadge.textContent = String(next.results.length);
    pastBadge.setAttribute(
      'aria-label',
      t(
        `저장된 결과 ${next.results.length}개`,
        `${next.results.length} saved result${next.results.length === 1 ? '' : 's'}`,
      ),
    );
    const activeCount = next.experiments.filter((entry) => entry.status === 'active').length;
    experimentBadge.textContent = String(activeCount);
    experimentCountLabel.textContent = t(`${activeCount}개 진행 중`, `${activeCount} in progress`);
  });
  return unsubscribe;
}
