import {
  getPwaState,
  offlineStatusLabel,
  type PwaState,
  promptPwaInstall,
  subscribePwa,
} from '../app/pwa';
import { store } from '../app/store';
import { contentPack } from '../domain/content';
import { EXPLANATION_TONE_LABELS, type FontSizeSetting, TONES, type Tone } from '../domain/types';
import { openConfirmDialog } from './dialogs';
import { announce, isIosLike, query } from './dom';
import { icon } from './icons';

export interface SettingsDialogCallbacks {
  onSettingsChanged: () => void;
  onDataReset: () => void;
}

function installAreaHtml(state: PwaState): string {
  if (state.installed) {
    return `<p class="settings-install-note">${icon('check')}<span>앱으로 실행 중이에요. 홈 화면에서 바로 열 수 있어요.</span></p>`;
  }
  if (state.installAvailable) {
    return `<button class="btn btn-primary btn-block" id="install-app" type="button" data-testid="install-app">${icon('download')}<span>홈 화면에 설치</span></button>
      <p class="field-help">설치하면 앱처럼 열리고 오프라인에서도 사용할 수 있어요.</p>`;
  }
  if (isIosLike()) {
    return `<p class="settings-install-note">${icon('info')}<span>아이폰·아이패드는 브라우저의 <strong>공유</strong> 버튼을 누른 뒤 <strong>홈 화면에 추가</strong>를 선택하세요.</span></p>`;
  }
  return `<p class="settings-install-note">${icon('info')}<span>브라우저 메뉴에서 <strong>앱 설치</strong> 또는 <strong>홈 화면에 추가</strong>를 선택하면 앱처럼 열 수 있어요.</span></p>`;
}

/** 설정 대화상자: 보기·움직임·말투, 앱 설치·오프라인, 안내·면책, 데이터 초기화(2차 확인). */
export function openSettingsDialog(callbacks: SettingsDialogCallbacks): void {
  if (document.querySelector('dialog.settings-modal[open]')) return;
  const settings = store.get().settings;
  const osReducedMotion =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const version = typeof __APP_VERSION__ === 'string' ? __APP_VERSION__ : '1.2.0';

  const toneOptions = TONES.map(
    (tone) => `<label class="segmented-option">
      <input type="radio" name="setting-tone" value="${tone}" data-testid="setting-tone-${tone}" ${settings.tone === tone ? 'checked' : ''} />
      <span>${EXPLANATION_TONE_LABELS[tone]}</span>
    </label>`,
  ).join('');

  const dialog = document.createElement('dialog');
  dialog.className = 'modal settings-modal';
  dialog.setAttribute('aria-labelledby', 'settings-title');

  dialog.innerHTML = `<div class="modal-card settings-card">
    <div class="modal-head">
      <div>
        <p class="modal-kicker">이 기기에만 저장됨</p>
        <h2 class="modal-title" id="settings-title">설정</h2>
      </div>
      <button type="button" class="icon-close-btn" data-action="close" aria-label="설정 닫기">${icon('x')}</button>
    </div>

    <section class="settings-section" aria-labelledby="settings-view-title">
      <h3 class="settings-section-title" id="settings-view-title">${icon('settings')}<span>보기 · 움직임 · 말투</span></h3>

      <label class="switch-row" for="setting-reduced-motion">
        <span class="switch-text">
          <span class="switch-label">모션 줄이기</span>
          <span class="switch-help">문항 전환과 카드 등장 애니메이션을 바로 없앨 수 있어요.</span>
        </span>
        <span class="switch-control">
          <input type="checkbox" id="setting-reduced-motion" data-testid="setting-reduced-motion" ${settings.reducedMotion ? 'checked' : ''} />
          <span class="switch-track" aria-hidden="true"><span class="switch-thumb"></span></span>
        </span>
      </label>
      ${osReducedMotion ? `<p class="settings-os-note">${icon('info')}<span>기기 설정이 '모션 줄이기'라서 애니메이션이 자동으로 꺼져 있어요.</span></p>` : ''}

      <fieldset class="settings-fieldset">
        <legend class="switch-label">글자 크기</legend>
        <div class="segmented" role="radiogroup" aria-label="글자 크기">
          <label class="segmented-option">
            <input type="radio" name="setting-font-size" value="md" ${settings.fontSize === 'md' ? 'checked' : ''} />
            <span>기본</span>
          </label>
          <label class="segmented-option">
            <input type="radio" name="setting-font-size" value="lg" ${settings.fontSize === 'lg' ? 'checked' : ''} />
            <span>크게 (1.25배)</span>
          </label>
        </div>
        <p class="switch-help">문항, 선택지, 결과 카드 글자가 1.25배 커져요.</p>
      </fieldset>

      <fieldset class="settings-fieldset">
        <legend class="switch-label">설명 말투</legend>
        <div class="segmented tone-segmented" role="radiogroup" aria-label="설명 말투">${toneOptions}</div>
        <p class="switch-help">결과 카드의 설명·팁·실험 문구가 선택한 말투로 바뀌어요.</p>
      </fieldset>

      <label class="switch-row" for="setting-easy-read">
        <span class="switch-text">
          <span class="switch-label">쉬운 말 문항</span>
          <span class="switch-help">문항을 더 짧고 쉬운 말로 보여 줘요. 채점과 결과는 같아요.</span>
        </span>
        <span class="switch-control">
          <input type="checkbox" id="setting-easy-read" data-testid="setting-easy-read" ${settings.easyRead ? 'checked' : ''} />
          <span class="switch-track" aria-hidden="true"><span class="switch-thumb"></span></span>
        </span>
      </label>
    </section>

    <section class="settings-section" aria-labelledby="settings-pwa-title">
      <h3 class="settings-section-title" id="settings-pwa-title">${icon('download')}<span>앱 설치 · 오프라인</span></h3>
      <p class="settings-pwa-status"><span>오프라인 상태</span><strong data-pwa-offline data-testid="settings-offline-status">${offlineStatusLabel(getPwaState().offlineStatus)}</strong></p>
      <p class="settings-copy">첫 방문 후에는 인터넷 없이도 테스트·카드·실험 노트·학급 분포를 쓸 수 있어요. 새 버전이 준비되면 화면 아래에서 알려 드려요.</p>
      <div class="settings-install-area" data-pwa-install>${installAreaHtml(getPwaState())}</div>
    </section>

    <section class="settings-section" aria-labelledby="settings-about-title">
      <h3 class="settings-section-title" id="settings-about-title">${icon('info')}<span>안내와 면책</span></h3>
      <p class="settings-copy"><strong>${contentPack.disclaimer}</strong> 결과는 학습 능력·성격·진로 적성을 판단하는 점수가 아니에요.</p>
      <div class="settings-note">
        <p class="settings-note-title">${icon('users')}<span>교사용 안내</span></p>
        <p class="settings-copy">결과를 학생의 성적, 행동 평가, 상담 기록에 넣지 말아 주세요. 학급 분포는 익명 카운트로만 사용하고, 서로 다른 공부 환경을 존중하는 대화의 씨앗으로 써 주세요.</p>
      </div>
      <p class="settings-copy settings-copy--muted">${icon('lock')}<span>이름·학교·학년·연락처를 묻지 않고, 입력한 정보를 서버로 보내지 않아요. 지난 결과에는 유형 코드·세 축 점수·날짜만 이 기기에 저장돼요.</span></p>
      <p class="settings-version">공부 캐릭터 카드 <strong>v${version}</strong> · 오프라인에서도 동작해요</p>
    </section>

    <section class="settings-section settings-section--danger" aria-labelledby="settings-data-title">
      <h3 class="settings-section-title" id="settings-data-title">${icon('trash')}<span>데이터 초기화</span></h3>
      <p class="settings-copy">지난 결과, 실험 노트, 학급 분포·스냅샷·환경 실험, 학급 맞춤 문항, 별명, 설정을 이 기기에서 모두 지워요. 되돌릴 수 없어요.</p>
      <button type="button" class="btn btn-danger-ghost btn-block" id="reset-all-data" data-testid="reset-all-data">${icon('trash')}<span>이 기기의 데이터 모두 지우기</span></button>
    </section>

    <div class="modal-actions">
      <button type="button" class="btn btn-primary" data-action="close">닫기</button>
    </div>
  </div>`;

  document.body.appendChild(dialog);

  const close = () => dialog.close();
  dialog.addEventListener('click', (event) => {
    const target = event.target;
    if (target === dialog) {
      close();
      return;
    }
    if (!(target instanceof Element)) return;
    if (target.closest('#install-app')) {
      void (async () => {
        const outcome = await promptPwaInstall();
        if (outcome === 'accepted') {
          announce('홈 화면에 설치를 시작했어요.');
        } else if (outcome === 'dismissed') {
          announce('설치를 취소했어요. 나중에 설정에서 다시 설치할 수 있어요.');
        }
      })();
      return;
    }
    if (target.closest('[data-action="close"]')) close();
  });

  const offlineEl = query<HTMLElement>(dialog, '[data-pwa-offline]');
  const installAreaEl = query<HTMLElement>(dialog, '[data-pwa-install]');
  const stopPwa = subscribePwa((state) => {
    offlineEl.textContent = offlineStatusLabel(state.offlineStatus);
    installAreaEl.innerHTML = installAreaHtml(state);
  });

  dialog.addEventListener('close', () => {
    stopPwa();
    dialog.remove();
  });

  const motionInput = query<HTMLInputElement>(dialog, '#setting-reduced-motion');
  motionInput.addEventListener('change', () => {
    store.updateSettings({ reducedMotion: motionInput.checked });
    callbacks.onSettingsChanged();
  });

  const fontInputs = Array.from(
    dialog.querySelectorAll<HTMLInputElement>('input[name="setting-font-size"]'),
  );
  fontInputs.forEach((input) => {
    input.addEventListener('change', () => {
      if (!input.checked) return;
      const value: FontSizeSetting = input.value === 'lg' ? 'lg' : 'md';
      store.updateSettings({ fontSize: value });
      callbacks.onSettingsChanged();
    });
  });

  const easyReadInput = query<HTMLInputElement>(dialog, '#setting-easy-read');
  easyReadInput.addEventListener('change', () => {
    store.updateSettings({ easyRead: easyReadInput.checked });
    callbacks.onSettingsChanged();
    announce(
      easyReadInput.checked
        ? '쉬운 말 문항을 켰어요. 테스트 문항이 더 쉬운 말로 보여요.'
        : '쉬운 말 문항을 껐어요. 기본 문항으로 보여요.',
    );
  });

  const toneInputs = Array.from(
    dialog.querySelectorAll<HTMLInputElement>('input[name="setting-tone"]'),
  );
  toneInputs.forEach((input) => {
    input.addEventListener('change', () => {
      if (!input.checked) return;
      const tone: Tone = input.value === 'senior' ? 'senior' : 'basic';
      store.updateSettings({ tone });
      callbacks.onSettingsChanged();
      announce(`설명 말투를 ${EXPLANATION_TONE_LABELS[tone]}로 바꿨어요.`);
    });
  });

  query<HTMLButtonElement>(dialog, '#reset-all-data').addEventListener('click', async () => {
    const confirmed = await openConfirmDialog({
      title: '이 기기의 데이터를 모두 지울까요?',
      message: '지난 결과 카드, 실험 노트, 학급 분포, 별명, 설정이 모두 사라져요.',
      detail: '되돌릴 수 없어요. 지금 보고 있는 결과 화면도 닫히고 시작 화면으로 돌아가요.',
      confirmLabel: '모두 지우기',
      cancelLabel: '취소',
      tone: 'danger',
      iconName: 'trash',
    });
    if (!confirmed) return;
    store.clearAllData();
    callbacks.onSettingsChanged();
    close();
    callbacks.onDataReset();
  });

  dialog.showModal();
  dialog.querySelector<HTMLButtonElement>('.icon-close-btn')?.focus();
}
