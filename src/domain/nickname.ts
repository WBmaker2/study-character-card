import { t } from '../i18n';

export const MAX_NICKNAME_LENGTH = 8;

const EMOJI_PATTERN = /\p{Extended_Pictographic}|\p{Emoji_Presentation}|\uFE0F|\u200D|\u20E3/u;

function hasControlCharacter(value: string): boolean {
  for (const char of value) {
    const code = char.codePointAt(0) ?? 0;
    if (code < 0x20 || code === 0x7f) return true;
  }
  return false;
}

export type NicknameValidation = { ok: true; value: string } | { ok: false; message: string };

/**
 * 카드에 넣을 별명을 검사한다.
 * - 선택 입력, 최대 8자
 * - 이모지·줄바꿈·제어문자 불가
 * - HTML은 저장 전에 이스케이프하지 않고, 화면에 넣을 때 항상 textContent로만 렌더한다.
 */
export function validateNickname(raw: string): NicknameValidation {
  if (typeof raw !== 'string') {
    return { ok: false, message: t('별명을 다시 확인해 주세요.', 'Please check your name again.') };
  }

  if (/[\r\n]/.test(raw)) {
    return {
      ok: false,
      message: t('별명에는 줄바꿈을 넣을 수 없어요.', 'Your name cannot contain line breaks.'),
    };
  }
  if (hasControlCharacter(raw)) {
    return {
      ok: false,
      message: t(
        '별명에 쓸 수 없는 문자가 들어 있어요.',
        'Your name contains a character that cannot be used.',
      ),
    };
  }

  const value = raw.trim().replace(/\s+/g, ' ');

  if (EMOJI_PATTERN.test(value)) {
    return {
      ok: false,
      message: t('이모지와 줄바꿈은 넣을 수 없어요.', 'Emoji and line breaks are not allowed.'),
    };
  }
  if ([...value].length > MAX_NICKNAME_LENGTH) {
    return {
      ok: false,
      message: t(
        `별명은 ${MAX_NICKNAME_LENGTH}자까지 쓸 수 있어요.`,
        `Your name can be up to ${MAX_NICKNAME_LENGTH} characters.`,
      ),
    };
  }
  return { ok: true, value };
}

/** 저장된 별명을 안전하게 읽는다. 잘못된 값은 빈 문자열로 처리한다. */
export function readStoredNickname(value: unknown): string {
  if (typeof value !== 'string') return '';
  const checked = validateNickname(value);
  return checked.ok ? checked.value : '';
}
