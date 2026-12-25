import { encodeResultShare } from '../domain/share-code';
import type { CardTheme, TestResult, Tone } from '../domain/types';
import { t } from '../i18n';
import { announce, query } from './dom';
import { icon } from './icons';
import { renderQrSvg } from './qr';
import { showTextCopyDialog } from './share';
import { toast } from './toast';

export interface ResultShareDialogInput {
  result: TestResult;
  theme: CardTheme;
  tone: Tone;
  nickname: string;
}

/**
 * 결과 카드를 서버 없이 다른 기기로 옮기는 QR·링크 대화상자.
 * 링크에는 유형·점수·날짜·테마·말투(선택 시 별명)만 압축해 담고 저장하지 않는다.
 */
export function openResultShareDialog(input: ResultShareDialogInput): void {
  if (document.querySelector('dialog.share-qr-modal[open]')) return;
  const hasNickname = input.nickname.trim().length > 0;
  const dialog = document.createElement('dialog');
  dialog.className = 'modal share-qr-modal';
  dialog.setAttribute('aria-labelledby', 'share-qr-title');
  dialog.setAttribute('aria-describedby', 'share-qr-desc');

  dialog.innerHTML = `<div class="modal-card share-qr-card">
    <div class="modal-head">
      <div>
        <p class="modal-kicker">${t('서버에 저장하지 않아요', 'Not saved on a server')}</p>
        <h2 class="modal-title" id="share-qr-title">${t('QR로 다른 기기로 옮기기', 'Move to another device by QR')}</h2>
      </div>
      <button type="button" class="icon-close-btn" data-action="close" aria-label="${t('QR로 옮기기 닫기', 'Close move by QR')}">${icon('x')}</button>
    </div>
    <p class="modal-message" id="share-qr-desc">${t('휴대폰 카메라로 QR을 찍거나 링크를 열면 같은 카드가 다른 기기에 나타나요. 링크를 아는 사람은 이 카드를 볼 수 있어요.', 'Scan the QR with a phone camera or open the link to show the same card on another device. Anyone with the link can see this card.')}</p>

    <div class="share-qr-layout">
      <figure class="share-qr-figure">
        <div class="share-qr-box" data-testid="share-qr-box" role="img" aria-label="${t('결과 카드 링크 QR 코드', 'Result card link QR code')}"><span class="share-qr-loading">${t('QR 만드는 중…', 'Making QR…')}</span></div>
        <figcaption>${t('QR을 찍으면 카드가 열려요', 'Scan the QR to open the card')}</figcaption>
      </figure>
      <div class="share-qr-controls">
        ${
          hasNickname
            ? `<label class="check-row share-qr-nickname">
                <input type="checkbox" id="share-include-nickname" data-testid="share-include-nickname" checked />
                <span class="check-box" aria-hidden="true">${icon('check')}</span>
                <span>${t('별명 포함', 'Include name')}</span>
              </label>`
            : ''
        }
        <label class="field-label" for="share-link-input">${t('카드 링크', 'Card link')}</label>
        <input class="text-input share-link-input" id="share-link-input" data-testid="share-link" type="text" readonly />
        <button type="button" class="btn btn-primary btn-block" id="copy-share-link" data-testid="copy-share-link">${icon('copy')}<span>${t('링크 복사', 'Copy link')}</span></button>
        <p class="field-help">${t('같은 기기에서 다시 열어도 카드를 볼 수 있어요.', 'You can open the card again on this device too.')}</p>
        <p class="share-qr-status" data-share-qr-status role="status"></p>
      </div>
    </div>

    <div class="modal-actions">
      <button type="button" class="btn btn-secondary" data-action="close">${t('닫기', 'Close')}</button>
    </div>
  </div>`;

  const qrBox = query<HTMLElement>(dialog, '[data-testid="share-qr-box"]');
  const linkInput = query<HTMLInputElement>(dialog, '#share-link-input');
  const statusEl = query<HTMLElement>(dialog, '[data-share-qr-status]');
  const nicknameToggle = dialog.querySelector<HTMLInputElement>('#share-include-nickname');

  let qrToken = 0;
  const currentLink = (): string => {
    const includeNickname = hasNickname && (nicknameToggle?.checked ?? true);
    const include = includeNickname ? input.nickname.trim() : '';
    const code = encodeResultShare({
      result: input.result,
      theme: input.theme,
      tone: input.tone,
      nickname: include,
    });
    return `${window.location.origin}${window.location.pathname}#/result?d=${encodeURIComponent(code)}`;
  };

  let currentValue = '';

  const refresh = () => {
    currentValue = currentLink();
    linkInput.value = currentValue;
    statusEl.textContent = '';
    qrToken += 1;
    const token = qrToken;
    qrBox.innerHTML = `<span class="share-qr-loading">${t('QR 만드는 중…', 'Making QR…')}</span>`;
    renderQrSvg(currentValue, 240)
      .then((svg) => {
        if (token !== qrToken || !dialog.open) return;
        qrBox.innerHTML = svg;
      })
      .catch((error) => {
        if (token !== qrToken) return;
        console.error('QR 만들기 실패', error);
        qrBox.innerHTML = '';
        const fallback = document.createElement('span');
        fallback.className = 'share-qr-loading';
        fallback.textContent = t(
          'QR를 만들지 못했어요. 아래 링크를 복사해 주세요.',
          'Could not make the QR. Please copy the link below.',
        );
        qrBox.appendChild(fallback);
      });
  };

  nicknameToggle?.addEventListener('change', refresh);
  linkInput.addEventListener('focus', () => linkInput.select());
  linkInput.addEventListener('click', () => linkInput.select());

  query<HTMLButtonElement>(dialog, '#copy-share-link').addEventListener('click', async () => {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(currentValue);
        statusEl.textContent = t('링크를 복사했어요.', 'Link copied.');
        toast(t('카드 링크를 복사했어요.', 'Copied the card link.'), 'success');
        announce(t('카드 링크를 복사했어요.', 'Copied the card link.'));
        return;
      }
    } catch {
      // 아래 직접 복사 안내로 이어간다.
    }
    showTextCopyDialog(currentValue);
  });

  const close = () => dialog.close();
  dialog.addEventListener('click', (event) => {
    const target = event.target;
    if (target === dialog) {
      close();
      return;
    }
    if (target instanceof Element && target.closest('[data-action="close"]')) close();
  });
  dialog.addEventListener('close', () => {
    qrToken += 1;
    dialog.remove();
  });

  document.body.appendChild(dialog);
  dialog.showModal();
  refresh();
  dialog.querySelector<HTMLButtonElement>('.icon-close-btn')?.focus();
}
