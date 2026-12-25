import { t } from '../i18n';
import { type IconName, icon } from './icons';

export interface ConfirmDialogOptions {
  title: string;
  message: string;
  detail?: string;
  confirmLabel: string;
  cancelLabel?: string;
  tone?: 'default' | 'danger';
  iconName?: IconName;
}

/** 2차 확인이 필요한 동작(분포 초기화, 데이터 초기화, 테스트 중단)에 쓰는 접근 가능한 확인 대화상자. */
export function openConfirmDialog(options: ConfirmDialogOptions): Promise<boolean> {
  return new Promise((resolve) => {
    const tone = options.tone ?? 'default';
    const dialog = document.createElement('dialog');
    dialog.className = 'modal confirm-modal';
    const titleId = `confirm-title-${Date.now()}`;
    const descId = `confirm-desc-${Date.now()}`;

    const card = document.createElement('div');
    card.className = 'modal-card confirm-card';

    const iconWrap = document.createElement('div');
    iconWrap.className = `confirm-icon confirm-icon--${tone}`;
    iconWrap.innerHTML = icon(options.iconName ?? (tone === 'danger' ? 'trash' : 'info'));
    card.appendChild(iconWrap);

    const heading = document.createElement('h2');
    heading.id = titleId;
    heading.className = 'modal-title';
    heading.textContent = options.title;
    card.appendChild(heading);

    const message = document.createElement('p');
    message.id = descId;
    message.className = 'modal-message';
    message.textContent = options.message;
    card.appendChild(message);

    if (options.detail) {
      const detail = document.createElement('p');
      detail.className = 'modal-detail';
      detail.textContent = options.detail;
      card.appendChild(detail);
    }

    const actions = document.createElement('div');
    actions.className = 'modal-actions';

    const cancelBtn = document.createElement('button');
    cancelBtn.type = 'button';
    cancelBtn.className = 'btn btn-secondary';
    cancelBtn.dataset.action = 'cancel';
    cancelBtn.textContent = options.cancelLabel ?? t('취소', 'Cancel');

    const confirmBtn = document.createElement('button');
    confirmBtn.type = 'button';
    confirmBtn.className = tone === 'danger' ? 'btn btn-danger' : 'btn btn-primary';
    confirmBtn.dataset.action = 'confirm';
    confirmBtn.textContent = options.confirmLabel;

    actions.append(cancelBtn, confirmBtn);
    card.appendChild(actions);
    dialog.appendChild(card);
    dialog.setAttribute('aria-labelledby', titleId);
    dialog.setAttribute('aria-describedby', descId);

    let settled = false;
    const finish = (value: boolean) => {
      if (settled) return;
      settled = true;
      if (dialog.open) dialog.close();
      dialog.remove();
      resolve(value);
    };

    cancelBtn.addEventListener('click', () => finish(false));
    confirmBtn.addEventListener('click', () => finish(true));
    dialog.addEventListener('cancel', (event) => {
      event.preventDefault();
      finish(false);
    });
    dialog.addEventListener('click', (event) => {
      if (event.target === dialog) finish(false);
    });
    // 브라우저가 ESC 등으로 강제로 닫은 경우에도 약속을 정리한다.
    dialog.addEventListener('close', () => {
      if (!settled) finish(false);
    });

    document.body.appendChild(dialog);
    dialog.showModal();
    // 파괴적 동작은 실수로 확인하지 않도록 '취소'에 먼저 초점을 둔다.
    (tone === 'danger' ? cancelBtn : confirmBtn).focus();
  });
}

/** 초점을 되돌릴 요소를 기억하면서 대화상자를 닫는다. */
export function closeDialog(dialog: HTMLDialogElement): void {
  if (dialog.open) dialog.close();
}
