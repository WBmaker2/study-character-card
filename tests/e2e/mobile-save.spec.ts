import { expect, type Page, test } from '@playwright/test';

const IPHONE_UA =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1';
const LEGACY_IPHONE_UA =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 14_8 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/14.1.2 Mobile/15E148 Safari/604.1';
const ANDROID_UA =
  'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36';
const MIT_ANSWERS = [3, 2, 2, 1, 2, 3, 2, 1, 2] as const;

interface SharedPayload {
  title: string;
  text: string;
  files: { name: string; type: string; size: number }[];
}

async function mockMobileShare(page: Page, userAgent: string): Promise<void> {
  await page.addInitScript((ua) => {
    Object.defineProperty(navigator, 'userAgent', { get: () => ua, configurable: true });
    Object.defineProperty(navigator, 'maxTouchPoints', { get: () => 5, configurable: true });
    const state = { mode: 'ok' as 'ok' | 'cancel' | 'fail', shares: [] as SharedPayload[] };
    (window as unknown as { __shareState: typeof state }).__shareState = state;
    Object.defineProperty(navigator, 'canShare', {
      configurable: true,
      value: (data?: ShareData) => Array.isArray(data?.files) && data.files.length > 0,
    });
    Object.defineProperty(navigator, 'share', {
      configurable: true,
      value: async (data: ShareData) => {
        if (state.mode === 'cancel') throw new DOMException('cancelled', 'AbortError');
        if (state.mode === 'fail') throw new DOMException('not allowed', 'NotAllowedError');
        state.shares.push({
          title: data.title ?? '',
          text: data.text ?? '',
          files: (data.files ?? []).map((file) => ({
            name: file.name,
            type: file.type,
            size: file.size,
          })),
        });
      },
    });
  }, userAgent);
}

async function reachResult(page: Page): Promise<void> {
  await page.goto('/#/home');
  await page.getByTestId('start-test').click();
  for (let index = 0; index < MIT_ANSWERS.length; index += 1) {
    await page.getByTestId(`option-${MIT_ANSWERS[index]}`).click();
    if (index < MIT_ANSWERS.length - 1) {
      await expect(page.getByTestId('progress-count')).toContainText(`${index + 2} / 9`);
    }
  }
  await expect(page.getByTestId('character-card')).toBeVisible();
  await expect(page).toHaveURL(/#\/result$/);
}

async function readShares(page: Page): Promise<SharedPayload[]> {
  return page.evaluate(
    () => (window as unknown as { __shareState: { shares: SharedPayload[] } }).__shareState.shares,
  );
}

test.describe('모바일 사진함 저장 — PNG 저장이 공유 시트(이미지 저장)로 이어진다', () => {
  test('iPhone: 사진함에 저장 버튼 → 공유 시트 호출, 취소·실패에 대응한다', async ({ page }) => {
    test.setTimeout(60_000);
    await mockMobileShare(page, IPHONE_UA);
    await reachResult(page);

    const saveBtn = page.getByTestId('save-png');
    await expect(saveBtn).toHaveAttribute('data-mode', 'gallery');
    await expect(saveBtn).toContainText('사진함에 저장');
    await expect(saveBtn).toHaveAttribute('aria-describedby', 'save-mode-help');
    await expect(page.getByTestId('save-mode-help')).toContainText('이미지 저장');
    await expect(page.getByTestId('share-card')).toHaveCount(0);

    // 1) 공유 시트 호출 성공: PNG 파일이 공유 데이터에 담긴다.
    await saveBtn.click();
    await expect(page.locator('#toast')).toContainText('공유 시트로 카드를 보냈어요');
    await expect(saveBtn).toContainText('사진함에 저장');
    const shares = await readShares(page);
    expect(shares).toHaveLength(1);
    expect(shares[0].title).toContain('공부 캐릭터 카드');
    expect(shares[0].text).toContain('MIT');
    expect(shares[0].files).toHaveLength(1);
    expect(shares[0].files[0].name).toMatch(/^study-character_MIT_\d{8}\.png$/);
    expect(shares[0].files[0].type).toBe('image/png');
    expect(shares[0].files[0].size).toBeGreaterThan(10_000);

    // 2) 사용자가 공유 시트를 취소하면 조용히 안내만 한다.
    await page.evaluate(() => {
      (window as unknown as { __shareState: { mode: string } }).__shareState.mode = 'cancel';
    });
    await saveBtn.click();
    await expect(page.locator('#toast')).toContainText('사진함 저장을 취소했어요');
    await expect(page.locator('dialog.save-fallback-modal[open]')).toHaveCount(0);
    await expect(saveBtn).toContainText('사진함에 저장');

    // 3) 공유 시트를 열지 못하면 길게 눌러 저장·인쇄 안내 대화상자로 대체한다.
    await page.evaluate(() => {
      (window as unknown as { __shareState: { mode: string } }).__shareState.mode = 'fail';
    });
    await saveBtn.click();
    const fallback = page.locator('dialog.save-fallback-modal[open]');
    await expect(fallback).toBeVisible();
    await expect(fallback).toContainText('공유 시트를 열지 못했어요');
    await expect(fallback.locator('.save-fallback-image')).toBeVisible();
    await fallback.getByRole('button', { name: '닫기' }).click();
    await expect(fallback).toHaveCount(0);
    await expect(saveBtn).toContainText('사진함에 저장');
  });

  test('Android: 사진함에 저장 버튼이 공유 시트로 PNG를 보낸다', async ({ page }) => {
    test.setTimeout(60_000);
    await mockMobileShare(page, ANDROID_UA);
    await reachResult(page);

    const saveBtn = page.getByTestId('save-png');
    await expect(saveBtn).toContainText('사진함에 저장');
    await expect(saveBtn).toHaveAttribute('data-mode', 'gallery');
    await expect(page.getByTestId('share-card')).toHaveCount(0);
    await saveBtn.click();
    await expect(page.locator('#toast')).toContainText('공유 시트로 카드를 보냈어요');
    const shares = await readShares(page);
    expect(shares).toHaveLength(1);
    expect(shares[0].files[0].name).toMatch(/^study-character_MIT_\d{8}\.png$/);
    expect(shares[0].files[0].size).toBeGreaterThan(10_000);
  });

  test('구형 iPhone(공유 시트 미지원): 기존처럼 길게 눌러 저장 안내 대화상자를 띄운다', async ({
    page,
  }) => {
    test.setTimeout(60_000);
    await page.addInitScript((ua) => {
      Object.defineProperty(navigator, 'userAgent', { get: () => ua, configurable: true });
      Object.defineProperty(navigator, 'maxTouchPoints', { get: () => 5, configurable: true });
      Object.defineProperty(navigator, 'share', { configurable: true, value: undefined });
      Object.defineProperty(navigator, 'canShare', { configurable: true, value: undefined });
    }, LEGACY_IPHONE_UA);
    await reachResult(page);

    const saveBtn = page.getByTestId('save-png');
    await expect(saveBtn).toHaveAttribute('data-mode', 'file');
    await expect(saveBtn).toContainText('PNG 저장');
    await expect(page.getByTestId('save-mode-help')).toContainText('길게 눌러');
    await expect(page.getByTestId('share-card')).toHaveCount(0);

    await saveBtn.click();
    const fallback = page.locator('dialog.save-fallback-modal[open]');
    await expect(fallback).toBeVisible();
    await expect(fallback.locator('.save-fallback-image')).toBeVisible();
    await expect(fallback).toContainText('카드 이미지를 저장하는 방법');
    await fallback.getByRole('button', { name: '닫기' }).click();
    await expect(fallback).toHaveCount(0);
  });
});
