import './styles/main.css';
import {
  applyPwaUpdate,
  dismissPwaUpdate,
  initPwa,
  offlineStatusLabel,
  subscribePwa,
} from './app/pwa';
import { currentRoute, navigate, onRouteChange, type Route } from './app/router';
import { localStore, store } from './app/store';
import { setContentLocale } from './domain/content';
import type { Settings } from './domain/types';
import { applyLocale, DEFAULT_LOCALE, type Locale, t } from './i18n';
import { renderClassDistribution } from './ui/class-distribution';
import { announce, query } from './ui/dom';
import { renderExamRoutine } from './ui/exam-routine';
import { renderExperiments } from './ui/experiments';
import { renderHome } from './ui/home';
import { brandMark, icon } from './ui/icons';
import { renderJoin } from './ui/join';
import { renderResult } from './ui/result';
import { openSettingsDialog } from './ui/settings';
import { renderTest } from './ui/test';
import { toast } from './ui/toast';

type Cleanup = (() => void) | null;

let activeLocale: Locale = DEFAULT_LOCALE;

function setText(id: string, text: string): void {
  const el = document.getElementById(id);
  if (el) el.textContent = text;
}

/** index.html의 정적 문구(헤더·푸터·저장 안내·PWA 배너)를 현재 언어로 맞춘다. */
function applyChromeCopy(): void {
  document.title = t(
    '공부 캐릭터 카드 · 9문항 공부 습관 테스트',
    'Study Character Card · 9-question study habit test',
  );
  setText('skip-link', t('본문 바로가기', 'Skip to main content'));
  document
    .querySelector('.brand')
    ?.setAttribute('aria-label', t('공부 캐릭터 카드 홈', 'Study Character Card home'));
  document.getElementById('header-nav')?.setAttribute('aria-label', t('주요 메뉴', 'Main menu'));
  document
    .getElementById('nav-class')
    ?.setAttribute('aria-label', t('우리 반 분포', 'Class distribution'));
  setText('nav-class-label', t('우리 반 분포', 'Class distribution'));
  document.getElementById('open-settings')?.setAttribute('aria-label', t('설정', 'Settings'));
  setText(
    'storage-warning-text',
    t(
      '이 브라우저에서는 기록이 저장되지 않아요. 탭을 닫으면 지난 결과·실험 노트·학급 분포가 사라져요.',
      'Records cannot be saved in this browser. If you close the tab, past results, experiment notes, and class distribution will disappear.',
    ),
  );
  setText('storage-warning-close', t('확인', 'OK'));
  setText(
    'footer-line-text',
    t('재미로 보는 공부 습관 힌트 · 진단 아님', 'A playful study-habit hint · not a diagnosis'),
  );
  setText('footer-local-text', t('이 기기에만 저장돼요', 'Saved only on this device'));
  setText(
    'pwa-banner-text',
    t(
      '새 버전이 준비됐어요. 새로고침하면 최신 내용으로 바뀌어요.',
      'A new version is ready. Reload to get the latest content.',
    ),
  );
  setText('pwa-reload', t('새로고침', 'Reload'));
  setText('pwa-dismiss', t('나중에', 'Later'));
}

function applySettings(settings: Settings): void {
  const root = document.documentElement;
  root.dataset.fontSize = settings.fontSize;
  root.dataset.reducedMotion = settings.reducedMotion ? 'true' : 'false';
  if (settings.locale !== activeLocale) {
    activeLocale = applyLocale(settings.locale);
    setContentLocale(activeLocale);
    applyChromeCopy();
    setupStaticChrome();
  }
}

function setupStaticChrome(): void {
  applyChromeCopy();
  const brandWrap = document.getElementById('brand-mark');
  if (brandWrap) brandWrap.innerHTML = brandMark();
  const navIcon = document.getElementById('nav-class-icon');
  if (navIcon) navIcon.innerHTML = icon('users');
  const settingsIcon = document.getElementById('open-settings-icon');
  if (settingsIcon) settingsIcon.innerHTML = icon('settings');
  const versionEl = document.getElementById('app-version');
  if (versionEl)
    versionEl.textContent = `v${typeof __APP_VERSION__ === 'string' ? __APP_VERSION__ : '1.3.0'}`;
}

function setup(): void {
  activeLocale = applyLocale(store.get().settings.locale);
  setContentLocale(activeLocale);
  // 이 기기에 저장된 학급 맞춤 문항이 있으면 검증 후 기본 콘텐츠 대신 적용한다.
  store.restoreCustomContent();
  setupStaticChrome();
  applySettings(store.get().settings);

  // 해시 라우팅: #/home, #/test, #/result, #/class
  const main = query<HTMLElement>(document, '#main');
  const navClass = query<HTMLAnchorElement>(document, '#nav-class');
  let cleanup: Cleanup = null;

  const renderRoute = (route: Route, initial: boolean) => {
    if (cleanup) cleanup();
    cleanup = null;

    document.body.dataset.route = route.name;
    const isClass = route.name === 'class';
    navClass.classList.toggle('is-active', isClass);
    if (isClass) navClass.setAttribute('aria-current', 'page');
    else navClass.removeAttribute('aria-current');

    main.innerHTML = '';
    if (!initial) window.scrollTo(0, 0);

    if (route.name === 'home') {
      cleanup = renderHome(main);
    } else if (route.name === 'test') {
      cleanup = renderTest(main);
    } else if (route.name === 'result') {
      const rawAt = route.query.get('at');
      const at = rawAt && /^\d+$/.test(rawAt) ? Number(rawAt) : null;
      const rawShared = route.query.get('d');
      cleanup = renderResult(main, { at, sharedCode: rawShared === null ? undefined : rawShared });
    } else if (route.name === 'experiments') {
      cleanup = renderExperiments(main);
    } else if (route.name === 'exam-routine') {
      cleanup = renderExamRoutine(main, { type: route.query.get('type') });
    } else if (route.name === 'join') {
      cleanup = renderJoin(main, { code: route.query.get('code') });
    } else {
      cleanup = renderClassDistribution(main);
    }

    // 화면이 바뀌면 새 화면의 제목으로 초점을 옮겨, 키보드·스크린리더 사용자가 위치를 알 수 있게 한다.
    // (문항 화면과 결과 화면은 각자 더 알맞은 요소로 초점을 옮긴다.)
    const active = document.activeElement;
    const ownsFocus = active && active !== document.body && main.contains(active);
    if (
      !initial &&
      !ownsFocus &&
      (route.name === 'home' ||
        route.name === 'class' ||
        route.name === 'experiments' ||
        route.name === 'exam-routine' ||
        route.name === 'join')
    ) {
      const heading = main.querySelector<HTMLElement>('h1');
      if (heading) {
        heading.tabIndex = -1;
        heading.focus({ preventScroll: true });
      }
    }
  };

  const handleHashChange = () => {
    renderRoute(currentRoute(), false);
  };

  onRouteChange(handleHashChange);

  const openSettings = () => {
    openSettingsDialog({
      onSettingsChanged: () => {
        applySettings(store.get().settings);
      },
      onDataReset: () => {
        applySettings(store.get().settings);
        navigate('/home');
        window.setTimeout(() => {
          toast(
            t('이 기기의 데이터를 모두 지웠어요.', 'Erased all data on this device.'),
            'success',
          );
          announce(
            t(
              '이 기기의 데이터를 모두 지웠어요. 시작 화면으로 돌아왔어요.',
              'Erased all data on this device. Back to the start screen.',
            ),
          );
        }, 120);
      },
    });
  };
  query<HTMLButtonElement>(document, '#open-settings').addEventListener('click', openSettings);

  if (!window.location.hash) {
    window.history.replaceState(
      null,
      '',
      `${window.location.pathname}${window.location.search}#/home`,
    );
  }
  renderRoute(currentRoute(), true);

  window.addEventListener('beforeunload', () => {
    if (cleanup) cleanup();
  });

  setupPwaUi();
}

/** PWA 상태(오프라인 준비·새 버전 알림)와 저장 불가 안내를 화면에 연결한다. */
function setupPwaUi(): void {
  initPwa();

  const offlineEl = document.getElementById('offline-status');
  const bannerEl = document.getElementById('pwa-update-banner');
  const reloadBtn = document.getElementById('pwa-reload');
  const dismissBtn = document.getElementById('pwa-dismiss');

  subscribePwa((state) => {
    if (offlineEl) {
      offlineEl.textContent = offlineStatusLabel(state.offlineStatus);
      offlineEl.dataset.status = state.offlineStatus;
    }
    if (bannerEl) {
      bannerEl.hidden = !(state.needRefresh && !state.updateDismissed);
    }
  });

  reloadBtn?.addEventListener('click', () => {
    void applyPwaUpdate();
  });
  dismissBtn?.addEventListener('click', () => {
    dismissPwaUpdate();
    toast(
      t(
        '새 버전은 다음에 다시 알려 드릴게요.',
        'We will remind you about the new version next time.',
      ),
      'info',
    );
  });

  // localStorage를 쓸 수 없는 브라우저(사생활 보호 모드 등)에서는 기록이 남지 않음을 미리 알린다.
  const warningEl = document.getElementById('storage-warning');
  const warningClose = document.getElementById('storage-warning-close');
  if (warningEl && !localStore.persistent) {
    warningEl.hidden = false;
    warningClose?.addEventListener('click', () => {
      warningEl.hidden = true;
    });
  }
}

setup();
