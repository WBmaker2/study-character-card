import { t } from '../i18n';
import { escapeHtml } from './dom';

/** 빌드 시 생성해 public/에 둔 앱 QR 이미지 경로. 하위 경로(BASE_PATH) 배포에서도 동작한다. */
export const APP_QR_SRC = `${import.meta.env.BASE_URL}app-qr.svg`;

/** 인쇄물·학급 화면에 넣는 앱 QR 블록. 이미지 한 장과 짧은 캡션으로 이뤄진다. */
export function appQrBlockHtml(className = 'app-qr'): string {
  return `<div class="app-qr-block ${className}">
    <img class="app-qr-img" src="${APP_QR_SRC}" alt="${escapeHtml(t('공부 캐릭터 카드 앱 QR 코드', 'Study Character Card app QR code'))}" width="72" height="72" />
    <span class="app-qr-caption">${escapeHtml(t('공부 캐릭터 카드 열기', 'Open Study Character Card'))}</span>
  </div>`;
}
