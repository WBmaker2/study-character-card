import { expect, type Page, test } from '@playwright/test';

/**
 * 스크린샷 기반 시각 회귀 테스트.
 * 시스템 폰트 렌더링이 OS마다 달라 기준 이미지는 로컬(macOS Chromium)에서 만든다.
 * 실행: `npm run test:visual` (VISUAL=1일 때만 동작, 일반 test:e2e/CI에서는 건너뜀)
 * 기준 이미지 갱신: `npm run test:visual -- --update-snapshots` 또는 `VISUAL=1 npx playwright test tests/e2e/visual.spec.ts --update-snapshots`
 */
const MIT_ANSWERS = [3, 2, 2, 1, 2, 3, 2, 1, 2] as const;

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
}

test.describe('시각 회귀 — 카드 테마 3종 · 홈 320px · 예시 분포 학급 화면', () => {
  test.skip(process.env.VISUAL !== '1', 'VISUAL=1일 때만 실행 (기준 이미지는 로컬에서 생성)');
  test.use({ deviceScaleFactor: 1 });

  test('결과 카드 테마 3종', async ({ page }) => {
    await reachResult(page);
    const card = page.getByTestId('character-card');
    await expect(page.locator('#result-title')).toBeFocused();
    await expect(card).toHaveScreenshot('result-card-basic.png', {
      animations: 'disabled',
      maxDiffPixelRatio: 0.02,
    });
    await page.locator('.theme-option:nth-child(2) .theme-option-body').click();
    await expect(card).toHaveAttribute('data-theme', 'sunset');
    await expect(card).toHaveScreenshot('result-card-sunset.png', {
      animations: 'disabled',
      maxDiffPixelRatio: 0.02,
    });
    await page.locator('.theme-option:nth-child(3) .theme-option-body').click();
    await expect(card).toHaveAttribute('data-theme', 'forest');
    await expect(card).toHaveScreenshot('result-card-forest.png', {
      animations: 'disabled',
      maxDiffPixelRatio: 0.02,
    });
  });

  test('홈 화면 320px 폭', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 800 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/#/home');
    await expect(page.getByTestId('start-test')).toBeVisible();
    await expect(page).toHaveScreenshot('home-320.png', {
      fullPage: true,
      animations: 'disabled',
      maxDiffPixelRatio: 0.02,
    });
  });

  test('예시 분포 학급 화면 1280px', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 960 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/#/class');
    await page.getByTestId('load-sample').click();
    await expect(page.getByTestId('participants-count')).toHaveText('18');
    const chart = page.locator('.class-chart');
    await expect(chart).toHaveScreenshot('class-chart-sample.png', {
      animations: 'disabled',
      maxDiffPixelRatio: 0.02,
    });
  });
});

test.describe('시각 회귀 v1.3 — 신규 화면·영어 홈', () => {
  test.skip(process.env.VISUAL !== '1', 'VISUAL=1일 때만 실행 (기준 이미지는 로컬에서 생성)');
  test.use({ deviceScaleFactor: 1 });

  test('시험 기간 루틴 카드', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 960 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/#/exam-routine?type=MIT');
    await expect(page.getByTestId('exam-card')).toBeVisible();
    await expect(page.getByTestId('exam-card')).toHaveScreenshot('exam-routine-1280.png', {
      animations: 'disabled',
      maxDiffPixelRatio: 0.02,
    });
  });

  test('수업 타이머 대화상자', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 960 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.clock.install();
    await page.goto('/#/class');
    await page.getByTestId('open-guide').click();
    await page.locator('.guide-modal').getByTestId('timer-flow-short').click();
    const timer = page.locator('dialog.timer-modal[open]');
    await expect(timer).toBeVisible();
    await expect(timer.locator('.timer-card')).toHaveScreenshot('lesson-timer.png', {
      animations: 'disabled',
      maxDiffPixelRatio: 0.02,
    });
  });

  test('QR 전달 대화상자', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 960 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await reachResult(page);
    await page.getByTestId('nickname-input').fill('민지');
    await page.getByTestId('share-qr').click();
    const dialog = page.locator('dialog.share-qr-modal[open]');
    await expect(dialog).toBeVisible();
    await expect(dialog.getByTestId('share-qr-box').locator('svg')).toBeVisible();
    await expect(dialog.locator('.share-qr-card')).toHaveScreenshot('share-qr-dialog.png', {
      animations: 'disabled',
      maxDiffPixelRatio: 0.02,
    });
  });

  test('업데이트 내역 팝업', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 1400 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/#/home');
    await page.getByTestId('open-updates').click();
    const dialog = page.locator('dialog.updates-modal[open]');
    await expect(dialog).toBeVisible();
    await expect(dialog.locator('.updates-card')).toHaveScreenshot('updates-dialog.png', {
      animations: 'disabled',
      maxDiffPixelRatio: 0.02,
    });
  });

  test('영어 홈 화면 320px', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 900 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.addInitScript(() => {
      localStorage.setItem('study-character:v1:settings', JSON.stringify({ locale: 'en' }));
    });
    await page.goto('/#/home');
    await expect(page.getByTestId('start-test')).toContainText('Start the test');
    await expect(page).toHaveScreenshot('home-320-en.png', {
      fullPage: true,
      animations: 'disabled',
      maxDiffPixelRatio: 0.02,
    });
  });
});
