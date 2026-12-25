import {
  getPwaState,
  offlineStatusLabel,
  type PwaState,
  promptPwaInstall,
  subscribePwa,
} from '../app/pwa';
import { store } from '../app/store';
import { contentPack } from '../domain/content';
import { type FontSizeSetting, TONES, type Tone } from '../domain/types';
import { resolveLocale, t } from '../i18n';
import { openConfirmDialog } from './dialogs';
import { announce, isIosLike, query } from './dom';
import { icon } from './icons';

export interface SettingsDialogCallbacks {
  onSettingsChanged: () => void;
  onDataReset: () => void;
}

function toneLabel(tone: Tone): string {
  return tone === 'senior'
    ? t('중·고등', 'Middle–High')
    : t('기본 (초·중)', 'Standard (elem–middle)');
}

function installAreaHtml(state: PwaState): string {
  if (state.installed) {
    return `<p class="settings-install-note">${icon('check')}<span>${t('앱으로 실행 중이에요. 홈 화면에서 바로 열 수 있어요.', 'Running as an app. You can open it right from your home screen.')}</span></p>`;
  }
  if (state.installAvailable) {
    return `<button class="btn btn-primary btn-block" id="install-app" type="button" data-testid="install-app">${icon('download')}<span>${t('홈 화면에 설치', 'Install to home screen')}</span></button>
      <p class="field-help">${t('설치하면 앱처럼 열리고 오프라인에서도 사용할 수 있어요.', 'Install it to open like an app and use it offline.')}</p>`;
  }
  if (isIosLike()) {
    return `<p class="settings-install-note">${icon('info')}<span>${t('아이폰·아이패드는 브라우저의 <strong>공유</strong> 버튼을 누른 뒤 <strong>홈 화면에 추가</strong>를 선택하세요.', 'On iPhone and iPad, tap <strong>Share</strong> in the browser, then choose <strong>Add to Home Screen</strong>.')}</span></p>`;
  }
  return `<p class="settings-install-note">${icon('info')}<span>${t('브라우저 메뉴에서 <strong>앱 설치</strong> 또는 <strong>홈 화면에 추가</strong>를 선택하면 앱처럼 열 수 있어요.', 'Choose <strong>Install app</strong> or <strong>Add to Home Screen</strong> from the browser menu to open it like an app.')}</span></p>`;
}

/** 설정 대화상자: 언어·보기·움직임·말투, 앱 설치·오프라인, 안내·면책, 데이터 초기화(2차 확인). */
export function openSettingsDialog(callbacks: SettingsDialogCallbacks): void {
  if (document.querySelector('dialog.settings-modal[open]')) return;
  const settings = store.get().settings;
  const osReducedMotion =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const version = typeof __APP_VERSION__ === 'string' ? __APP_VERSION__ : '1.3.0';

  const toneOptions = TONES.map(
    (tone) => `<label class="segmented-option">
      <input type="radio" name="setting-tone" value="${tone}" data-testid="setting-tone-${tone}" ${settings.tone === tone ? 'checked' : ''} />
      <span>${toneLabel(tone)}</span>
    </label>`,
  ).join('');

  const dialog = document.createElement('dialog');
  dialog.className = 'modal settings-modal';
  dialog.setAttribute('aria-labelledby', 'settings-title');

  dialog.innerHTML = `<div class="modal-card settings-card">
    <div class="modal-head">
      <div>
        <p class="modal-kicker">${t('이 기기에만 저장됨', 'Saved only on this device')}</p>
        <h2 class="modal-title" id="settings-title">${t('설정', 'Settings')}</h2>
      </div>
      <button type="button" class="icon-close-btn" data-action="close" aria-label="${t('설정 닫기', 'Close settings')}">${icon('x')}</button>
    </div>

    <section class="settings-section" aria-labelledby="settings-view-title">
      <h3 class="settings-section-title" id="settings-view-title">${icon('settings')}<span>${t('보기 · 움직임 · 말투', 'Display · motion · tone')}</span></h3>

      <fieldset class="settings-fieldset">
        <legend class="switch-label">${t('언어', 'Language')}</legend>
        <div class="segmented" role="radiogroup" aria-label="${t('언어', 'Language')}">
          <label class="segmented-option">
            <input type="radio" name="setting-locale" value="ko" data-testid="setting-locale-ko" ${settings.locale === 'ko' ? 'checked' : ''} />
            <span>한국어</span>
          </label>
          <label class="segmented-option">
            <input type="radio" name="setting-locale" value="en" data-testid="setting-locale-en" ${settings.locale === 'en' ? 'checked' : ''} />
            <span>English</span>
          </label>
        </div>
        <p class="switch-help">${t('화면 문구와 문항을 고른 언어로 보여 줘요. 바꾸면 화면을 다시 불러와요.', 'Shows screen text and questions in the selected language. The page reloads when you change it.')}</p>
      </fieldset>

      <label class="switch-row" for="setting-reduced-motion">
        <span class="switch-text">
          <span class="switch-label">${t('모션 줄이기', 'Reduce motion')}</span>
          <span class="switch-help">${t('문항 전환과 카드 등장 애니메이션을 바로 없앨 수 있어요.', 'Turn off question transitions and card entrance animations.')}</span>
        </span>
        <span class="switch-control">
          <input type="checkbox" id="setting-reduced-motion" data-testid="setting-reduced-motion" ${settings.reducedMotion ? 'checked' : ''} />
          <span class="switch-track" aria-hidden="true"><span class="switch-thumb"></span></span>
        </span>
      </label>
      ${osReducedMotion ? `<p class="settings-os-note">${icon('info')}<span>${t("기기 설정이 '모션 줄이기'라서 애니메이션이 자동으로 꺼져 있어요.", 'Your device has Reduce Motion on, so animations are already turned off.')}</span></p>` : ''}

      <fieldset class="settings-fieldset">
        <legend class="switch-label">${t('글자 크기', 'Text size')}</legend>
        <div class="segmented" role="radiogroup" aria-label="${t('글자 크기', 'Text size')}">
          <label class="segmented-option">
            <input type="radio" name="setting-font-size" value="md" ${settings.fontSize === 'md' ? 'checked' : ''} />
            <span>${t('기본', 'Default')}</span>
          </label>
          <label class="segmented-option">
            <input type="radio" name="setting-font-size" value="lg" ${settings.fontSize === 'lg' ? 'checked' : ''} />
            <span>${t('크게 (1.25배)', 'Large (1.25×)')}</span>
          </label>
        </div>
        <p class="switch-help">${t('문항, 선택지, 결과 카드 글자가 1.25배 커져요.', 'Text in questions, options, and the result card grows 1.25 times.')}</p>
      </fieldset>

      <fieldset class="settings-fieldset">
        <legend class="switch-label">${t('설명 말투', 'Explanation tone')}</legend>
        <div class="segmented tone-segmented" role="radiogroup" aria-label="${t('설명 말투', 'Explanation tone')}">${toneOptions}</div>
        <p class="switch-help">${t('결과 카드의 설명·팁·실험 문구가 선택한 말투로 바뀌어요.', 'Changes the description, tips, and experiment text on the result card.')}</p>
      </fieldset>

      <label class="switch-row" for="setting-easy-read">
        <span class="switch-text">
          <span class="switch-label">${t('쉬운 말 문항', 'Easy-read questions')}</span>
          <span class="switch-help">${t('문항을 더 짧고 쉬운 말로 보여 줘요. 채점과 결과는 같아요.', 'Shows shorter, easier questions. Scoring and results stay the same.')}</span>
        </span>
        <span class="switch-control">
          <input type="checkbox" id="setting-easy-read" data-testid="setting-easy-read" ${settings.easyRead ? 'checked' : ''} />
          <span class="switch-track" aria-hidden="true"><span class="switch-thumb"></span></span>
        </span>
      </label>
    </section>

    <section class="settings-section" aria-labelledby="settings-pwa-title">
      <h3 class="settings-section-title" id="settings-pwa-title">${icon('download')}<span>${t('앱 설치 · 오프라인', 'Install app · offline')}</span></h3>
      <p class="settings-pwa-status"><span>${t('오프라인 상태', 'Offline status')}</span><strong data-pwa-offline data-testid="settings-offline-status">${offlineStatusLabel(getPwaState().offlineStatus)}</strong></p>
      <p class="settings-copy">${t('첫 방문 후에는 인터넷 없이도 테스트·카드·실험 노트·학급 분포를 쓸 수 있어요. 새 버전이 준비되면 화면 아래에서 알려 드려요.', 'After your first visit, you can take the test and use cards, the experiment note, and class distribution without internet. When a new version is ready, we let you know at the bottom of the screen.')}</p>
      <div class="settings-install-area" data-pwa-install>${installAreaHtml(getPwaState())}</div>
    </section>

    <section class="settings-section" aria-labelledby="settings-about-title">
      <h3 class="settings-section-title" id="settings-about-title">${icon('info')}<span>${t('안내와 면책', 'Notes and disclaimer')}</span></h3>
      <p class="settings-copy"><strong>${contentPack.disclaimer}</strong> ${t('결과는 학습 능력·성격·진로 적성을 판단하는 점수가 아니에요.', 'The result is not a score of learning ability, personality, or career aptitude.')}</p>
      <div class="settings-note">
        <p class="settings-note-title">${icon('users')}<span>${t('교사용 안내', 'For teachers')}</span></p>
        <p class="settings-copy">${t('결과를 학생의 성적, 행동 평가, 상담 기록에 넣지 말아 주세요. 학급 분포는 익명 카운트로만 사용하고, 서로 다른 공부 환경을 존중하는 대화의 씨앗으로 써 주세요.', 'Please do not use results as grades, behavior assessments, or counseling records. Use the class distribution only as anonymous counts and as a starting point for respecting different study environments.')}</p>
      </div>
      <p class="settings-copy settings-copy--muted">${icon('lock')}<span>${t('이름·학교·학년·연락처를 묻지 않고, 입력한 정보를 서버로 보내지 않아요. 지난 결과에는 유형 코드·세 축 점수·날짜만 이 기기에 저장돼요.', 'We do not ask for your name, school, grade, or contact info, and we do not send what you enter to a server. Past results save only the type code, three axis scores, and date on this device.')}</span></p>
      <p class="settings-version">${t('공부 캐릭터 카드', 'Study Character Card')} <strong>v${version}</strong> · ${t('오프라인에서도 동작해요', 'works offline too')}</p>
    </section>

    <section class="settings-section settings-section--danger" aria-labelledby="settings-data-title">
      <h3 class="settings-section-title" id="settings-data-title">${icon('trash')}<span>${t('데이터 초기화', 'Reset data')}</span></h3>
      <p class="settings-copy">${t('지난 결과, 실험 노트, 학급 분포·스냅샷·환경 실험, 학급 맞춤 문항, 별명, 설정을 이 기기에서 모두 지워요. 되돌릴 수 없어요.', 'Erases past results, experiment note, class distribution, snapshots, class experiment, custom content, name, and settings from this device. This cannot be undone.')}</p>
      <button type="button" class="btn btn-danger-ghost btn-block" id="reset-all-data" data-testid="reset-all-data">${icon('trash')}<span>${t('이 기기의 데이터 모두 지우기', 'Erase all data on this device')}</span></button>
    </section>

    <div class="modal-actions">
      <button type="button" class="btn btn-primary" data-action="close">${t('닫기', 'Close')}</button>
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
          announce(t('홈 화면에 설치를 시작했어요.', 'Started installing to your home screen.'));
        } else if (outcome === 'dismissed') {
          announce(
            t(
              '설치를 취소했어요. 나중에 설정에서 다시 설치할 수 있어요.',
              'Installation cancelled. You can install again later from Settings.',
            ),
          );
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

  const localeInputs = Array.from(
    dialog.querySelectorAll<HTMLInputElement>('input[name="setting-locale"]'),
  );
  localeInputs.forEach((input) => {
    input.addEventListener('change', () => {
      if (!input.checked) return;
      const locale = resolveLocale(input.value);
      if (locale === store.get().settings.locale) return;
      store.updateSettings({ locale });
      callbacks.onSettingsChanged();
      // 모든 모듈이 새 언어로 다시 초기화되도록 화면을 다시 불러온다.
      window.location.reload();
    });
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
        ? t(
            '쉬운 말 문항을 켰어요. 테스트 문항이 더 쉬운 말로 보여요.',
            'Easy-read questions on. Test questions now use simpler wording.',
          )
        : t(
            '쉬운 말 문항을 껐어요. 기본 문항으로 보여요.',
            'Easy-read questions off. Questions now use the original wording.',
          ),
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
      announce(
        t(
          `설명 말투를 ${toneLabel(tone)}로 바꿨어요.`,
          `Explanation tone set to ${toneLabel(tone)}.`,
        ),
      );
    });
  });

  query<HTMLButtonElement>(dialog, '#reset-all-data').addEventListener('click', async () => {
    const confirmed = await openConfirmDialog({
      title: t('이 기기의 데이터를 모두 지울까요?', 'Erase all data on this device?'),
      message: t(
        '지난 결과 카드, 실험 노트, 학급 분포, 별명, 설정이 모두 사라져요.',
        'Past result cards, the experiment note, class distribution, name, and settings will all disappear.',
      ),
      detail: t(
        '되돌릴 수 없어요. 지금 보고 있는 결과 화면도 닫히고 시작 화면으로 돌아가요.',
        'This cannot be undone. The result screen will close and you will return to the start screen.',
      ),
      confirmLabel: t('모두 지우기', 'Erase everything'),
      cancelLabel: t('취소', 'Cancel'),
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
