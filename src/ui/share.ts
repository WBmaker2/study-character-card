import { getType } from '../domain/content';
import type { TestResult, Tone } from '../domain/types';
import { t } from '../i18n';
import { dataUrlToBlob, isIosLike, isMobileDevice, pngFileName } from './dom';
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
  title.textContent = t('카드 이미지를 저장하는 방법', 'How to save the card image');
  message.textContent =
    options.message ??
    t(
      '이미지를 길게 눌러 저장하거나 인쇄로 저장해 주세요. 컴퓨터에서는 이미지를 오른쪽 클릭해 저장할 수도 있어요.',
      'Long-press the image to save it, or save it with Print. On a computer you can also right-click the image to save it.',
    );

  if (dataUrl) {
    const img = document.createElement('img');
    img.src = dataUrl;
    img.alt = t('저장할 공부 캐릭터 카드 이미지', 'Study Character Card image to save');
    img.className = 'save-fallback-image';
    body.appendChild(img);
  }

  const printBtn = document.createElement('button');
  printBtn.type = 'button';
  printBtn.className = 'btn btn-primary';
  printBtn.textContent = t('인쇄로 저장하기', 'Save with Print');
  printBtn.addEventListener('click', () => {
    dialog.close();
    window.setTimeout(() => window.print(), 50);
  });

  const closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.className = 'btn btn-secondary';
  closeBtn.textContent = t('닫기', 'Close');
  closeBtn.addEventListener('click', () => dialog.close());

  actions.append(closeBtn, printBtn);
  dialog.addEventListener('close', () => dialog.remove());
  document.body.appendChild(dialog);
  dialog.showModal();
  closeBtn.focus();
}

export type SavePngResult = { ok: true; png: CardPng } | { ok: false; reason: 'ios' | 'failed' };

/**
 * PNG 저장. 데스크톱에서는 다운로드를 바로 시작하고,
 * iOS 계열이거나 실패 시에는 길게 눌러 저장·인쇄 안내 대화상자를 띄운다.
 * (모바일에서 공유 시트를 쓸 수 있으면 saveCardToGallery가 사진함 저장 흐름을 맡는다.)
 */
export async function saveCardPng(
  cardEl: HTMLElement,
  result: TestResult,
  prebuilt?: CardPng,
): Promise<SavePngResult> {
  let png: CardPng | null = prebuilt ?? null;
  if (!png) {
    try {
      png = await generateCardPng(cardEl, result);
    } catch (error) {
      console.error('카드 PNG 생성 실패', error);
      showImageFallbackDialog(null, {
        message: t(
          '이미지를 바로 만들지 못했어요. 인쇄로 저장하거나 잠시 뒤 다시 시도해 주세요.',
          'Could not create the image right away. Save with Print or try again in a moment.',
        ),
      });
      return { ok: false, reason: 'failed' };
    }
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

/**
 * 휴대폰에서는 'PNG 저장'을 공유 시트(사진함 저장) 흐름으로 쓸지 결정한다.
 * 웹은 사진함에 직접 쓸 수 없어서, 공유 시트의 '이미지 저장'을 거쳐 사진 앱에 넣는다.
 */
export function isGalleryShareAvailable(): boolean {
  return isMobileDevice() && canShareImage();
}

export type ShareResult = 'shared' | 'cancelled' | 'failed' | 'unsupported';

async function sharePngFile(png: CardPng, result: TestResult): Promise<ShareResult> {
  if (!canShareImage()) return 'unsupported';
  const type = getType(result.typeCode);
  try {
    const file = new File([dataUrlToBlob(png.dataUrl)], png.fileName, { type: 'image/png' });
    if (!navigator.canShare({ files: [file] })) return 'unsupported';
    await navigator.share({
      files: [file],
      title: t(`공부 캐릭터 카드 · ${type.name}`, `Study Character Card · ${type.name}`),
      text: t(
        `나의 공부 캐릭터는 ${type.name} (${type.code})! 재미로 보는 공부 습관 힌트예요.`,
        `My study character is ${type.name} (${type.code})! This is a playful study-habit hint.`,
      ),
    });
    return 'shared';
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') return 'cancelled';
    console.error('공유 실패', error);
    return 'failed';
  }
}

export async function shareCardImage(
  cardEl: HTMLElement,
  result: TestResult,
  prebuilt?: CardPng,
): Promise<ShareResult> {
  if (!canShareImage()) return 'unsupported';
  let png: CardPng | null = prebuilt ?? null;
  if (!png) {
    try {
      png = await generateCardPng(cardEl, result);
    } catch (error) {
      console.error('공유용 카드 이미지 생성 실패', error);
      showImageFallbackDialog(null, {
        message: t(
          '공유할 이미지를 만들지 못했어요. 인쇄로 저장하거나 잠시 뒤 다시 시도해 주세요.',
          'Could not create the image to share. Save with Print or try again in a moment.',
        ),
      });
      return 'failed';
    }
  }
  return sharePngFile(png, result);
}

export type SaveGalleryResult =
  | { ok: true; png: CardPng }
  | { ok: false; reason: 'cancelled' | 'unsupported' | 'failed'; png?: CardPng };

/**
 * 휴대폰 사진함 저장 흐름.
 * PNG를 만든 뒤 공유 시트를 열어 '이미지 저장'을 고르게 한다.
 * 미리 만들어 둔 PNG(prebuilt)가 있으면 사용자 탭 직후 바로 공유 시트를 열어 활성화 만료를 줄인다.
 * 공유 시트를 열지 못하면 이미지를 길게 눌러 저장하거나 인쇄할 수 있는 대체 안내를 보여 준다.
 */
export async function saveCardToGallery(
  cardEl: HTMLElement,
  result: TestResult,
  prebuilt?: CardPng,
): Promise<SaveGalleryResult> {
  if (!canShareImage()) return { ok: false, reason: 'unsupported' };
  let png: CardPng | null = prebuilt ?? null;
  if (!png) {
    try {
      png = await generateCardPng(cardEl, result);
    } catch (error) {
      console.error('카드 PNG 생성 실패', error);
      showImageFallbackDialog(null, {
        message: t(
          '이미지를 바로 만들지 못했어요. 인쇄로 저장하거나 잠시 뒤 다시 시도해 주세요.',
          'Could not create the image right away. Save with Print or try again in a moment.',
        ),
      });
      return { ok: false, reason: 'failed' };
    }
  }
  const outcome = await sharePngFile(png, result);
  if (outcome === 'shared') return { ok: true, png };
  if (outcome === 'cancelled') return { ok: false, reason: 'cancelled', png };
  if (outcome === 'unsupported') return { ok: false, reason: 'unsupported', png };
  showImageFallbackDialog(png.dataUrl, {
    message: t(
      '공유 시트를 열지 못했어요. 이미지를 길게 눌러 저장하거나 인쇄로 저장해 주세요.',
      'Could not open the share sheet. Long-press the image to save it, or save it with Print.',
    ),
  });
  return { ok: false, reason: 'failed', png };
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
  title.textContent = t('요약을 직접 복사해 주세요', 'Copy the summary yourself');
  title.id = 'copy-modal-title';
  const message = document.createElement('p');
  message.className = 'modal-message';
  message.textContent = t(
    '아래 내용을 길게 눌러 전체 선택한 뒤 복사해 주세요.',
    'Long-press the text below, select all, and copy it.',
  );
  const textarea = document.createElement('textarea');
  textarea.className = 'copy-textarea';
  textarea.readOnly = true;
  textarea.rows = 10;
  textarea.value = text; // 사용자 입력이 아닌 정적 요약이지만 항상 value로만 넣는다.
  textarea.setAttribute(
    'aria-label',
    t('공부 캐릭터 카드 텍스트 요약', 'Study Character Card text summary'),
  );
  const actions = document.createElement('div');
  actions.className = 'modal-actions';
  const closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.className = 'btn btn-primary';
  closeBtn.textContent = t('닫기', 'Close');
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
