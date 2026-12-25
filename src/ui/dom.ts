const HTML_ESCAPES: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

/** 콘텐츠팩의 정적 문자열을 HTML 템플릿에 넣을 때 사용한다. 사용자 입력(별명)은 반드시 textContent로만 넣는다. */
export function escapeHtml(value: string): string {
  return String(value).replace(/[&<>"']/g, (char) => HTML_ESCAPES[char] ?? char);
}

export function pad2(value: number): string {
  return String(value).padStart(2, '0');
}

import { getLocale } from '../i18n';

/** 예: 2026. 12. 24. / Dec 24, 2026 */
export function formatDateKo(timestamp: number): string {
  const date = new Date(timestamp);
  if (getLocale() === 'en') {
    return new Intl.DateTimeFormat('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    }).format(date);
  }
  return `${date.getFullYear()}. ${date.getMonth() + 1}. ${date.getDate()}.`;
}

/** 예: 2026.12.24 (카드 날짜 표시용) */
export function formatDateDot(timestamp: number): string {
  const date = new Date(timestamp);
  return `${date.getFullYear()}.${pad2(date.getMonth() + 1)}.${pad2(date.getDate())}`;
}

/** 예: 2026. 12. 24. 오후 3:05 / Dec 24, 2026, 3:05 PM */
export function formatDateTimeKo(timestamp: number): string {
  const date = new Date(timestamp);
  if (getLocale() === 'en') {
    return new Intl.DateTimeFormat('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    }).format(date);
  }
  const hours = date.getHours();
  const period = hours < 12 ? '오전' : '오후';
  const hour12 = hours % 12 === 0 ? 12 : hours % 12;
  return `${formatDateKo(timestamp)} ${period} ${hour12}:${pad2(date.getMinutes())}`;
}

/** PNG 파일명용 YYYYMMDD */
export function formatDateCompact(timestamp: number): string {
  const date = new Date(timestamp);
  return `${date.getFullYear()}${pad2(date.getMonth() + 1)}${pad2(date.getDate())}`;
}

export function pngFileName(typeCode: string, timestamp: number): string {
  return `study-character_${typeCode}_${formatDateCompact(timestamp)}.png`;
}

export function query<T extends Element = HTMLElement>(root: ParentNode, selector: string): T {
  const element = root.querySelector<T>(selector);
  if (!element) throw new Error(`요소를 찾을 수 없습니다: ${selector}`);
  return element;
}

export function queryAll<T extends Element = HTMLElement>(root: ParentNode, selector: string): T[] {
  return Array.from(root.querySelectorAll<T>(selector));
}

/** 스크린리더용 전역 알림 영역에 메시지를 보낸다. */
export function announce(message: string): void {
  const region = document.getElementById('live-region');
  if (!region) return;
  region.textContent = '';
  window.setTimeout(() => {
    region.textContent = message;
  }, 40);
}

export function prefersReducedMotion(): boolean {
  const root = document.documentElement;
  if (root.dataset.reducedMotion === 'true') return true;
  return typeof window.matchMedia === 'function'
    ? window.matchMedia('(prefers-reduced-motion: reduce)').matches
    : false;
}

export function dataUrlToBlob(dataUrl: string): Blob {
  const [header, body] = dataUrl.split(',');
  const mimeMatch = /data:([^;]+)/.exec(header ?? '');
  const mime = mimeMatch?.[1] ?? 'image/png';
  const binary = atob(body ?? '');
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return new Blob([bytes], { type: mime });
}

export function isIosLike(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent;
  return /iPad|iPhone|iPod/.test(ua) || (ua.includes('Macintosh') && navigator.maxTouchPoints > 1);
}

/** 휴대폰·태블릿 등 모바일 기기인지 판별한다. (iOS 계열, Android/Mobile UA, 터치 중심 기기) */
export function isMobileDevice(): boolean {
  if (typeof navigator === 'undefined') return false;
  if (isIosLike()) return true;
  const ua = navigator.userAgent;
  if (/Android|Mobile/i.test(ua)) return true;
  const uaData = (navigator as Navigator & { userAgentData?: { mobile?: boolean } }).userAgentData;
  if (uaData?.mobile === true) return true;
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(pointer: coarse)').matches &&
    navigator.maxTouchPoints > 0
  );
}
