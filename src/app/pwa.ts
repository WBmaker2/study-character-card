import { registerSW } from 'virtual:pwa-register';

export type OfflineStatus = 'preparing' | 'ready' | 'update' | 'unsupported';

export interface PwaState {
  offlineStatus: OfflineStatus;
  offlineReady: boolean;
  needRefresh: boolean;
  updateDismissed: boolean;
  installAvailable: boolean;
  installed: boolean;
}

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

const initialState: PwaState = {
  offlineStatus: 'preparing',
  offlineReady: false,
  needRefresh: false,
  updateDismissed: false,
  installAvailable: false,
  installed: false,
};

let state: PwaState = { ...initialState };
let initialized = false;
let updateSW: ((reloadPage?: boolean) => Promise<void>) | null = null;
let deferredPrompt: BeforeInstallPromptEvent | null = null;
const listeners = new Set<(next: PwaState) => void>();

function emit(): void {
  for (const listener of listeners) listener(state);
}

function setState(patch: Partial<PwaState>): void {
  state = { ...state, ...patch };
  emit();
}

export function getPwaState(): Readonly<PwaState> {
  return state;
}

export function subscribePwa(listener: (next: PwaState) => void): () => void {
  listeners.add(listener);
  listener(state);
  return () => listeners.delete(listener);
}

import { t } from '../i18n';

export function offlineStatusLabel(status: OfflineStatus): string {
  switch (status) {
    case 'ready':
      return t('오프라인 사용 가능', 'Offline ready');
    case 'update':
      return t('오프라인 사용 가능 · 새 버전 준비됨', 'Offline ready · update available');
    case 'unsupported':
      return t('온라인 연결 필요', 'Internet connection needed');
    default:
      return t('오프라인 준비 중…', 'Preparing offline…');
  }
}

/** 서비스 워커 등록과 설치 프롬프트 감지를 시작한다. 앱 시작 시 한 번만 호출한다. */
export function initPwa(): void {
  if (initialized || typeof window === 'undefined') return;
  initialized = true;

  const standalone =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(display-mode: standalone)').matches;
  state = { ...state, installed: standalone };

  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    deferredPrompt = event as BeforeInstallPromptEvent;
    setState({ installAvailable: true, installed: false });
  });
  window.addEventListener('appinstalled', () => {
    deferredPrompt = null;
    setState({ installAvailable: false, installed: true });
  });

  if (!('serviceWorker' in navigator)) {
    setState({ offlineStatus: 'unsupported' });
    return;
  }

  // 이미 서비스 워커가 이 페이지를 제어하고 있다면 앱 셸이 캐시되어 있다는 뜻이다.
  // (새 버전으로 새로고침한 직후처럼 onOfflineReady 콜백이 다시 오지 않는 경우를 보완)
  if (navigator.serviceWorker.controller) {
    state = { ...state, offlineReady: true, offlineStatus: 'ready' };
  }
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (navigator.serviceWorker.controller && !state.needRefresh) {
      setState({ offlineReady: true, offlineStatus: 'ready' });
    }
  });

  try {
    updateSW = registerSW({
      immediate: true,
      onOfflineReady() {
        setState({
          offlineReady: true,
          offlineStatus: state.needRefresh ? 'update' : 'ready',
        });
      },
      onNeedRefresh() {
        setState({
          needRefresh: true,
          updateDismissed: false,
          offlineStatus: 'update',
        });
      },
      onRegisterError() {
        if (!state.offlineReady) setState({ offlineStatus: 'unsupported' });
      },
    });
  } catch {
    setState({ offlineStatus: 'unsupported' });
  }
  emit();
}

/** 새 버전으로 새로고침한다. (새 서비스 워커 활성화 후 페이지 다시 불러오기) */
export async function applyPwaUpdate(): Promise<void> {
  if (!updateSW) {
    window.location.reload();
    return;
  }
  await updateSW(true);
}

/** 이번 방문에서는 업데이트 배너를 숨긴다. (다음 방문 때 다시 확인) */
export function dismissPwaUpdate(): void {
  setState({ updateDismissed: true });
}

export type InstallPromptResult = 'accepted' | 'dismissed' | 'unavailable';

/** 브라우저 설치 프롬프트를 띄운다. (beforeinstallprompt를 잡은 경우에만 동작) */
export async function promptPwaInstall(): Promise<InstallPromptResult> {
  const prompt = deferredPrompt;
  if (!prompt) return 'unavailable';
  try {
    await prompt.prompt();
    const choice = await prompt.userChoice;
    deferredPrompt = null;
    setState({ installAvailable: false });
    return choice.outcome;
  } catch {
    deferredPrompt = null;
    setState({ installAvailable: false });
    return 'unavailable';
  }
}
