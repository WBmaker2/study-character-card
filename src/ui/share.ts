import { getType } from '../domain/content';
import type { TestResult, Tone } from '../domain/types';
import { dataUrlToBlob, isIosLike, pngFileName } from './dom';
import { buildTextSummary, CARD_FIXED_WIDTH } from './result-card';

export interface CardPng {
  dataUrl: string;
  fileName: string;
  width: number;
  height: number;
}

export async function generateCardPng(cardEl: HTMLElement, result: TestResult): Promise<CardPng> {
  // html-to-image는 카드 저장 버튼을 처음 누를 때만 동적으로 불러온다. (초기 전송량 절약)
  const { toPng } = await import('html-to-image');
  const width = CARD_FIXED_WIDTH;
  const height = Math.max(1, Math.round(cardEl.offsetHeight));
  const backgroundColor = getComputedStyle(cardEl).backgroundColor || '#ffffff';
  const dataUrl = await toPng(cardEl, {
    width,
    height,
    pixelRatio: 2,
    backgroundColor,
    cacheBust: false,
    // 시스템 산세리프만 사용하므로 웹폰트를 불러오지 않는다. (네트워크 요청 0건 유지)
    skipFonts: true,
    style: {
      transform: 'none',
      margin: '0',
      borderRadius: '0',
    },
  });
  return {
    dataUrl,
    fileName: pngFileName(result.typeCode, result.answeredAt),
    width: width * 2,
    height: height * 2,
  };
}

export function triggerDownload(dataUrl: string, fileName: string): void {
  const link = document.createElement('a');
  link.href = dataUrl;
  link.download = fileName;
  link.rel = 'noopener';
  link.className = 'sr-only';
  document.body.appendChild(link);
  link.click();
  link.remove();
}

/** Blob 데이터를 파일로 내려받는다. (캘린더 .ics, 백업 JSON, 콘텐츠 템플릿 등) */
export function downloadBlobFile(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  link.rel = 'noopener';
  link.className = 'sr-only';
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

/** 글자를 UTF-8 파일로 내려받는다. */
export function downloadTextFile(
  text: string,
  fileName: string,
  mimeType: string = 'text/plain;charset=utf-8',
): void {
  downloadBlobFile(new Blob([text], { type: mimeType }), fileName);
}

function createFallbackDialog(): {
  dialog: HTMLDialogElement;
  card: HTMLElement;
  title: HTMLElement;
  message: HTMLElement;
  body: HTMLElement;
  actions: HTMLElement;
} {
  const dialog = document.createElement('dialog');
  dialog.className = 'modal save-fallback-modal';
  const card = document.createElement('div');
  card.className = 'modal-card save-fallback-card';
  const title = document.createElement('h2');
  title.className = 'modal-title';
  const message = document.createElement('p');
  message.className = 'modal-message';
  const body = document.createElement('div');
  body.className = 'save-fallback-body';
  const actions = document.createElement('div');
  actions.className = 'modal-actions';
  card.append(title, message, body, actions);
  dialog.appendChild(card);
  dialog.setAttribute('aria-labelledby', 'save-fallback-title');
  title.id = 'save-fallback-title';
  return { dialog, card, title, message, body, actions };
}

/** PNG 저장이 막혔을 때: 이미지를 길게 눌러 저장하거나 인쇄로 저장하도록 안내한다. */
export function showImageFallbackDialog(
  dataUrl: string | null,
  options: { message?: string } = {},
): void {
  const { dialog, title, message, body, actions } = createFallbackDialog();
  title.textContent = '카드 이미지를 저장하는 방법';
  message.textContent =
    options.message ??
    '이미지를 길게 눌러 저장하거나 인쇄로 저장해 주세요. 컴퓨터에서는 이미지를 오른쪽 클릭해 저장할 수도 있어요.';

  if (dataUrl) {
    const img = document.createElement('img');
    img.src = dataUrl;
    img.alt = '저장할 공부 캐릭터 카드 이미지';
    img.className = 'save-fallback-image';
    body.appendChild(img);
  }

  const printBtn = document.createElement('button');
  printBtn.type = 'button';
  printBtn.className = 'btn btn-primary';
  printBtn.textContent = '인쇄로 저장하기';
  printBtn.addEventListener('click', () => {
    dialog.close();
    window.setTimeout(() => window.print(), 50);
  });

  const closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.className = 'btn btn-secondary';
  closeBtn.textContent = '닫기';
  closeBtn.addEventListener('click', () => dialog.close());

  actions.append(closeBtn, printBtn);
  dialog.addEventListener('close', () => dialog.remove());
  document.body.appendChild(dialog);
  dialog.showModal();
  closeBtn.focus();
}

export type SavePngResult = { ok: true; png: CardPng } | { ok: false; reason: 'ios' | 'failed' };

/**
 * PNG 저장. 데스크톱/안드로이드에서는 다운로드를 바로 시작하고,
 * iOS 계열이나 실패 시에는 길게 눌러 저장·인쇄 안내 대화상자를 띄운다.
 */
export async function saveCardPng(cardEl: HTMLElement, result: TestResult): Promise<SavePngResult> {
  let png: CardPng | null = null;
  try {
    png = await generateCardPng(cardEl, result);
  } catch (error) {
    console.error('카드 PNG 생성 실패', error);
    showImageFallbackDialog(null, {
      message: '이미지를 바로 만들지 못했어요. 인쇄로 저장하거나 잠시 뒤 다시 시도해 주세요.',
    });
    return { ok: false, reason: 'failed' };
  }

  if (isIosLike()) {
    showImageFallbackDialog(png.dataUrl);
    return { ok: false, reason: 'ios' };
  }

  try {
    triggerDownload(png.dataUrl, png.fileName);
    return { ok: true, png };
  } catch (error) {
    console.error('카드 PNG 다운로드 실패', error);
    showImageFallbackDialog(png.dataUrl);
    return { ok: false, reason: 'failed' };
  }
}

/** Web Share API로 이미지 파일 공유가 가능한지 확인한다. */
export function canShareImage(): boolean {
  if (typeof navigator === 'undefined' || typeof navigator.share !== 'function') return false;
  if (typeof navigator.canShare !== 'function' || typeof File !== 'function') return false;
  try {
    const probe = new File([new Blob(['x'], { type: 'image/png' })], 'probe.png', {
      type: 'image/png',
    });
    return navigator.canShare({ files: [probe] });
  } catch {
    return false;
  }
}

export type ShareResult = 'shared' | 'cancelled' | 'failed' | 'unsupported';

export async function shareCardImage(
  cardEl: HTMLElement,
  result: TestResult,
): Promise<ShareResult> {
  if (!canShareImage()) return 'unsupported';
  const type = getType(result.typeCode);
  let png: CardPng;
  try {
    png = await generateCardPng(cardEl, result);
  } catch (error) {
    console.error('공유용 카드 이미지 생성 실패', error);
    showImageFallbackDialog(null, {
      message: '공유할 이미지를 만들지 못했어요. 인쇄로 저장하거나 잠시 뒤 다시 시도해 주세요.',
    });
    return 'failed';
  }

  try {
    const file = new File([dataUrlToBlob(png.dataUrl)], png.fileName, { type: 'image/png' });
    if (!navigator.canShare({ files: [file] })) return 'unsupported';
    await navigator.share({
      files: [file],
      title: `공부 캐릭터 카드 · ${type.name}`,
      text: `나의 공부 캐릭터는 ${type.name} (${type.code})! 재미로 보는 공부 습관 힌트예요.`,
    });
    return 'shared';
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') return 'cancelled';
    console.error('공유 실패', error);
    return 'failed';
  }
}

/** 텍스트 요약을 클립보드에 복사한다. 클립보드가 막힌 환경에서는 직접 복사 대화상자를 연다. */
export async function copyTextSummary(
  result: TestResult,
  options: { nickname?: string; tone?: Tone } = {},
): Promise<boolean> {
  const text = buildTextSummary(result, options);
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // 아래 대체 대화상자로 이어간다.
  }
  showTextCopyDialog(text);
  return false;
}

export function showTextCopyDialog(text: string): void {
  const dialog = document.createElement('dialog');
  dialog.className = 'modal copy-modal';
  const card = document.createElement('div');
  card.className = 'modal-card';
  const title = document.createElement('h2');
  title.className = 'modal-title';
  title.textContent = '요약을 직접 복사해 주세요';
  title.id = 'copy-modal-title';
  const message = document.createElement('p');
  message.className = 'modal-message';
  message.textContent = '아래 내용을 길게 눌러 전체 선택한 뒤 복사해 주세요.';
  const textarea = document.createElement('textarea');
  textarea.className = 'copy-textarea';
  textarea.readOnly = true;
  textarea.rows = 10;
  textarea.value = text; // 사용자 입력이 아닌 정적 요약이지만 항상 value로만 넣는다.
  textarea.setAttribute('aria-label', '공부 캐릭터 카드 텍스트 요약');
  const actions = document.createElement('div');
  actions.className = 'modal-actions';
  const closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.className = 'btn btn-primary';
  closeBtn.textContent = '닫기';
  closeBtn.addEventListener('click', () => dialog.close());
  actions.appendChild(closeBtn);
  card.append(title, message, textarea, actions);
  dialog.appendChild(card);
  dialog.setAttribute('aria-labelledby', 'copy-modal-title');
  dialog.addEventListener('close', () => dialog.remove());
  document.body.appendChild(dialog);
  dialog.showModal();
  textarea.focus();
  textarea.select();
}
