import { UPDATE_HISTORY } from '../data/updates';
import { getLocale, pick, t } from '../i18n';
import { escapeHtml, query } from './dom';
import { icon } from './icons';

/** YYYY-MM-DD를 현재 언어의 날짜 표기로 바꾼다. 예: 2026년 12월 24일 / December 24, 2026 */
export function formatUpdateDate(date: string): string {
  const [year, month, day] = date.split('-').map(Number);
  if (!year || !month || !day) return date;
  if (getLocale() === 'en') {
    return new Intl.DateTimeFormat('en-US', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    }).format(new Date(year, month - 1, day));
  }
  return `${year}년 ${month}월 ${day}일`;
}

function updatesListHtml(): string {
  return UPDATE_HISTORY.map((day) => {
    const releases = day.releases
      .map((release) => {
        const isLatest = release === UPDATE_HISTORY[UPDATE_HISTORY.length - 1]?.releases.at(-1);
        const items = release.items
          .map((item) => `<li>${escapeHtml(pick(item.ko, item.en))}</li>`)
          .join('');
        return `<article class="update-release${isLatest ? ' is-latest' : ''}" data-testid="update-release-${escapeHtml(release.version)}">
          <header class="update-release-head">
            <span class="update-version">v${escapeHtml(release.version)}</span>
            ${isLatest ? `<span class="update-latest-badge">${escapeHtml(t('최신', 'Latest'))}</span>` : ''}
            <h4 class="update-release-title">${escapeHtml(pick(release.title.ko, release.title.en))}</h4>
          </header>
          <ul class="update-items">${items}</ul>
        </article>`;
      })
      .join('');
    return `<li class="update-day" data-testid="update-day-${escapeHtml(day.date)}">
      <div class="update-day-head">
        <span class="update-day-dot" aria-hidden="true"></span>
        <h3 class="update-date">${escapeHtml(formatUpdateDate(day.date))}</h3>
      </div>
      <div class="update-releases">${releases}</div>
    </li>`;
  }).join('');
}

/** 홈의 '업데이트 내역' 버튼으로 여는 오버레이 팝업. 날짜별 기록을 처음부터 순서대로 보여 준다. */
export function openUpdatesDialog(): void {
  const dialog = document.createElement('dialog');
  dialog.className = 'modal updates-modal';
  dialog.setAttribute('aria-labelledby', 'updates-title');

  const firstDate = UPDATE_HISTORY[0]?.date;
  const releaseCount = UPDATE_HISTORY.reduce((count, day) => count + day.releases.length, 0);
  const intro = t(
    '처음 만들어진 날부터 지금까지 이렇게 바뀌어 왔어요. 오래된 기록부터 순서대로 보여요.',
    'How this app has changed from day one to now. Oldest updates appear first.',
  );

  dialog.innerHTML = `<div class="modal-card updates-card">
    <div class="modal-head">
      <div>
        <p class="modal-kicker">${escapeHtml(t('만들어 온 기록', 'Made over time'))}</p>
        <h2 class="modal-title" id="updates-title" tabindex="-1">${escapeHtml(t('업데이트 내역', 'Update history'))}</h2>
      </div>
      <button type="button" class="icon-close-btn" id="updates-close" aria-label="${escapeHtml(t('업데이트 내역 닫기', 'Close update history'))}">${icon('x')}</button>
    </div>
    <p class="modal-message">${escapeHtml(intro)} ${escapeHtml(
      t(`지금까지 ${releaseCount}개 버전이 나왔어요.`, `${releaseCount} versions so far.`),
    )}</p>
    <ol class="updates-timeline" data-testid="updates-timeline">
      ${updatesListHtml()}
    </ol>
    <div class="modal-actions modal-actions--end">
      <button type="button" class="btn btn-primary" id="updates-close-bottom">${escapeHtml(t('닫기', 'Close'))}</button>
    </div>
  </div>`;

  document.body.appendChild(dialog);
  const close = () => {
    if (dialog.open) dialog.close();
  };
  dialog.addEventListener('close', () => dialog.remove());
  dialog.addEventListener('click', (event) => {
    if (event.target === dialog) close();
  });
  query<HTMLButtonElement>(dialog, '#updates-close').addEventListener('click', close);
  query<HTMLButtonElement>(dialog, '#updates-close-bottom').addEventListener('click', close);

  dialog.showModal();
  const title = query<HTMLElement>(dialog, '#updates-title');
  title.focus({ preventScroll: true });
  dialog.dataset.firstDate = firstDate ?? '';
}
