import './styles/main.css';
import { registerSW } from 'virtual:pwa-register';
import { currentRoute, navigate, onRouteChange, type Route } from './app/router';
import { store } from './app/store';
import type { Settings } from './domain/types';
import { renderClassDistribution } from './ui/class-distribution';
import { announce, query } from './ui/dom';
import { renderHome } from './ui/home';
import { brandMark, icon } from './ui/icons';
import { renderResult } from './ui/result';
import { openSettingsDialog } from './ui/settings';
import { renderTest } from './ui/test';
import { toast } from './ui/toast';

type Cleanup = (() => void) | null;

function applySettings(settings: Settings): void {
  const root = document.documentElement;
  root.dataset.fontSize = settings.fontSize;
  root.dataset.reducedMotion = settings.reducedMotion ? 'true' : 'false';
}

function setupStaticChrome(): void {
  const brandWrap = document.getElementById('brand-mark');
  if (brandWrap) brandWrap.innerHTML = brandMark();
  const navIcon = document.getElementById('nav-class-icon');
  if (navIcon) navIcon.innerHTML = icon('users');
  const settingsIcon = document.getElementById('open-settings-icon');
  if (settingsIcon) settingsIcon.innerHTML = icon('settings');
  const versionEl = document.getElementById('app-version');
  if (versionEl) versionEl.textContent = `v${typeof __APP_VERSION__ === 'string' ? __APP_VERSION__ : '1.0.0'}`;
}

function setup(): void {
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
      renderHome(main);
    } else if (route.name === 'test') {
      cleanup = renderTest(main);
    } else if (route.name === 'result') {
      const rawAt = route.query.get('at');
      const at = rawAt && /^\d+$/.test(rawAt) ? Number(rawAt) : null;
      cleanup = renderResult(main, { at });
    } else {
      cleanup = renderClassDistribution(main);
    }

    // 화면이 바뀌면 새 화면의 제목으로 초점을 옮겨, 키보드·스크린리더 사용자가 위치를 알 수 있게 한다.
    // (문항 화면과 결과 화면은 각자 더 알맞은 요소로 초점을 옮긴다.)
    const active = document.activeElement;
    const ownsFocus = active && active !== document.body && main.contains(active);
    if (!initial && !ownsFocus && (route.name === 'home' || route.name === 'class')) {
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
          toast('이 기기의 데이터를 모두 지웠어요.', 'success');
          announce('이 기기의 데이터를 모두 지웠어요. 시작 화면으로 돌아왔어요.');
        }, 120);
      },
    });
  };
  query<HTMLButtonElement>(document, '#open-settings').addEventListener('click', openSettings);

  if (!window.location.hash) {
    window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}#/home`);
  }
  renderRoute(currentRoute(), true);

  window.addEventListener('beforeunload', () => {
    if (cleanup) cleanup();
  });

  // PWA: 오프라인 캐시를 준비하고 새 버전이 있으면 자동으로 바꾼다.
  try {
    registerSW({ immediate: true });
  } catch {
    // 서비스 워커를 지원하지 않는 브라우저에서도 앱은 그대로 동작한다.
  }
}

setup();
