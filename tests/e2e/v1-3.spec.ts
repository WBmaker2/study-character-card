import AxeBuilder from '@axe-core/playwright';
import { expect, type Page, test } from '@playwright/test';

const NS = 'study-character:v1';
const MIT_ANSWERS = [3, 2, 2, 1, 2, 3, 2, 1, 2] as const; // 아침 6 · 계획 3 · 함께 6 → MIT

type SpeechEvent = { type: string; text?: string; lang?: string };

async function expectNoAxeViolations(page: Page, label: string): Promise<void> {
  const results = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze();
  const summary = results.violations.map((violation) => ({
    id: violation.id,
    impact: violation.impact,
    targets: violation.nodes.map((node) => node.target),
  }));
  expect(summary, `${label} axe 위반: ${JSON.stringify(summary)}`).toEqual([]);
}

async function installSpeechStub(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const events: SpeechEvent[] = [];
    (window as unknown as { __speechEvents: typeof events }).__speechEvents = events;
    class FakeUtterance {
      text: string;
      lang = '';
      rate = 1;
      onend: (() => void) | null = null;
      onerror: (() => void) | null = null;
      constructor(text: string) {
        this.text = text;
      }
    }
    Object.defineProperty(window, 'speechSynthesis', {
      value: {
        cancel() {
          events.push({ type: 'cancel' });
        },
        speak(utterance: FakeUtterance) {
          events.push({ type: 'speak', text: utterance.text, lang: utterance.lang });
        },
      },
      configurable: true,
    });
    Object.defineProperty(window, 'SpeechSynthesisUtterance', {
      value: FakeUtterance,
      configurable: true,
    });
  });
}

async function speechEvents(page: Page): Promise<SpeechEvent[]> {
  return page.evaluate(
    () => (window as unknown as { __speechEvents?: SpeechEvent[] }).__speechEvents ?? [],
  );
}

test.describe('v1.3.0 — 업데이트 내역·이름 입력·자동 읽어주기·영어·오프라인', () => {
  test('홈의 업데이트 내역 버튼을 누르면 날짜별 기록 오버레이 팝업이 열리고 닫힌다', async ({
    page,
  }) => {
    await page.goto('/#/home');
    const openBtn = page.getByTestId('open-updates');
    await expect(openBtn).toBeVisible();
    await openBtn.click();

    const dialog = page.locator('dialog.updates-modal[open]');
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole('heading', { level: 2, name: '업데이트 내역' })).toBeVisible();
    await expect(dialog.locator(`[data-testid="update-day-2026-12-24"]`)).toBeVisible();
    await expect(dialog.locator('.update-date')).toHaveText('2026년 12월 24일');

    const versions = await dialog
      .locator('.update-release')
      .evaluateAll((nodes) => nodes.map((node) => node.getAttribute('data-testid')));
    expect(versions).toEqual([
      'update-release-1.0.0',
      'update-release-1.1.0',
      'update-release-1.2.0',
      'update-release-1.2.1',
      'update-release-1.3.0',
    ]);
    await expect(dialog.locator('[data-testid="update-release-1.3.0"]')).toContainText('최신');
    await expect(dialog.locator('[data-testid="update-release-1.3.0"]')).toContainText(
      '업데이트 내역·영어 지원·문항 자동 읽어주기·이름 입력',
    );
    await expectNoAxeViolations(page, '업데이트 내역 팝업');

    await dialog.getByRole('button', { name: '업데이트 내역 닫기' }).click();
    await expect(dialog).toHaveCount(0);

    // ESC로 닫기
    await openBtn.click();
    await expect(dialog).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);

    // 배경(백드롭) 클릭으로 닫기
    await openBtn.click();
    await expect(dialog).toBeVisible();
    await page.mouse.click(4, 4);
    await expect(dialog).toHaveCount(0);
  });

  test('설문 시작 시 이름을 입력하면 결과 카드에 내 이름이 나온다', async ({ page }) => {
    await installSpeechStub(page);
    await page.goto('/#/home');
    await page.getByTestId('start-test').click();

    const nameInput = page.getByTestId('test-name-input');
    await expect(page.getByTestId('test-start-bar')).toBeVisible();
    await expect(nameInput).toHaveValue('');

    // 잘못된 이름은 저장하지 않고 안내한다.
    await nameInput.fill('하늘😀');
    await expect(page.getByTestId('test-name-error')).toContainText('이모지');
    expect(
      await page.evaluate(
        (ns) => JSON.parse(localStorage.getItem(`${ns}:settings`) ?? '{}').nickname ?? '',
        NS,
      ),
    ).toBe('');

    await nameInput.fill('하늘');
    await expect
      .poll(async () =>
        page.evaluate(
          (ns) => JSON.parse(localStorage.getItem(`${ns}:settings`) ?? '{}').nickname,
          NS,
        ),
      )
      .toBe('하늘');

    for (let index = 0; index < MIT_ANSWERS.length; index += 1) {
      await page.getByTestId(`option-${MIT_ANSWERS[index]}`).click();
      if (index < MIT_ANSWERS.length - 1) {
        await expect(page.getByTestId('progress-count')).toContainText(`${index + 2} / 9`);
      }
    }
    await expect(page.getByTestId('character-card')).toBeVisible();
    await expect(page.locator('[data-card-nickname]')).toHaveText('하늘');
    await expect(page.locator('[data-card-nickname-line]')).toContainText('하늘님의 카드');
    await expect(page.getByTestId('nickname-input')).toHaveValue('하늘');

    // 결과 화면에서 이름을 지우면 카드의 이름 줄도 사라진다.
    await page.getByTestId('nickname-clear').click();
    await expect(page.locator('[data-card-nickname-line]')).toBeHidden();
  });

  test('문항을 처음 볼 때 자동으로 한 번 읽어주고, 끄기 버튼을 누르면 앞으로 읽지 않는다', async ({
    page,
  }) => {
    await installSpeechStub(page);
    await page.goto('/#/test');
    await expect(page.getByTestId('progress-count')).toContainText('1 / 9');
    await expectNoAxeViolations(page, '문항 화면(이름 입력·읽어주기)');

    const speakBtn = page.getByTestId('speak-question');
    const toggleBtn = page.getByTestId('toggle-auto-read');
    await expect(speakBtn).toContainText('읽기 중지');
    await expect(toggleBtn).toContainText('읽어주기 끄기');
    await expect
      .poll(async () => (await speechEvents(page)).filter((event) => event.type === 'speak').length)
      .toBe(1);
    let events = await speechEvents(page);
    expect(events.find((event) => event.type === 'speak')).toEqual({
      type: 'speak',
      text: '나는 아침에 일어나면 공부가 더 잘된다.',
      lang: 'ko-KR',
    });

    // 다음 문항도 처음 볼 때 자동으로 읽는다.
    await page.getByTestId('option-3').click();
    await expect(page.getByTestId('progress-count')).toContainText('2 / 9');
    await expect
      .poll(async () => (await speechEvents(page)).filter((event) => event.type === 'speak').length)
      .toBe(2);
    events = await speechEvents(page);
    expect(events.filter((event) => event.type === 'speak').at(-1)?.text).toBe(
      '나는 밤늦게까지 공부하는 게 더 편하다.',
    );

    // 이전 문항으로 돌아가도 다시 읽지 않는다.
    await page.locator('#test-back').click();
    await expect(page.getByTestId('progress-count')).toContainText('1 / 9');
    await page.waitForTimeout(60);
    expect((await speechEvents(page)).filter((event) => event.type === 'speak').length).toBe(2);
    await page.locator('#test-next').click();
    await expect(page.getByTestId('progress-count')).toContainText('2 / 9');
    await page.waitForTimeout(60);
    expect((await speechEvents(page)).filter((event) => event.type === 'speak').length).toBe(2);

    // 읽어주기 끄기: 현재 읽기를 멈추고 설정에 저장한다.
    await toggleBtn.click();
    await expect(toggleBtn).toContainText('읽어주기 켜기');
    await expect(speakBtn).toContainText('문항 읽어주기');
    expect(
      await page.evaluate(
        (ns) => JSON.parse(localStorage.getItem(`${ns}:settings`) ?? '{}').autoRead,
        NS,
      ),
    ).toBe(false);

    // 앞으로 새 문항은 자동으로 읽지 않는다.
    await page.getByTestId('option-0').click();
    await expect(page.getByTestId('progress-count')).toContainText('3 / 9');
    await page.waitForTimeout(60);
    expect((await speechEvents(page)).filter((event) => event.type === 'speak').length).toBe(2);
    await expect(speakBtn).toContainText('문항 읽어주기');

    // 수동 '문항 읽어주기'는 계속 동작한다.
    await speakBtn.click();
    await expect(speakBtn).toContainText('읽기 중지');
    events = await speechEvents(page);
    expect(events.at(-1)).toEqual({
      type: 'speak',
      text: '시험 전날도 아침 일찍 일어나 준비하는 편이다.',
      lang: 'ko-KR',
    });

    // 끈 상태는 새로고침 후에도 유지된다.
    await page.reload();
    await expect(page.getByTestId('toggle-auto-read')).toContainText('읽어주기 켜기');
    await page.waitForTimeout(60);
    expect(
      (await speechEvents(page)).filter(
        (event) =>
          event.type === 'speak' && event.text === '시험 전날도 아침 일찍 일어나 준비하는 편이다.',
      ).length,
    ).toBe(0);
  });

  test('설정에서 English로 바꾸면 홈·문항·결과 카드가 영어로 바뀌고 다시 한국어로 돌아온다', async ({
    page,
  }) => {
    await installSpeechStub(page);
    await page.goto('/#/home');
    await expect(page.getByRole('heading', { level: 1 })).toContainText('어떤 캐릭터');

    await page.locator('#open-settings').click();
    const settings = page.locator('dialog.settings-modal[open]');
    await expect(settings).toBeVisible();
    await settings.locator('label:has([data-testid="setting-locale-en"])').click();
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
    await expect(page.getByRole('heading', { level: 1 })).toContainText('what kind of');
    await expect(page.getByTestId('open-updates')).toContainText('Update history');
    await expect(page.getByTestId('offline-status')).toBeVisible();

    await page.getByTestId('open-updates').click();
    const updatesDialog = page.locator('dialog.updates-modal[open]');
    await expect(updatesDialog).toContainText('Update history');
    await expect(updatesDialog).toContainText('December 24, 2026');
    await expect(updatesDialog).toContainText('Latest');
    await page.keyboard.press('Escape');
    await expect(updatesDialog).toHaveCount(0);

    await page.evaluate(() => {
      window.location.hash = '#/class';
    });
    await expect(page.locator('#class-title')).toContainText(
      'Our Class Study Character Distribution',
    );
    await page.evaluate(() => {
      window.location.hash = '#/exam-routine?type=MIT';
    });
    await expect(page.locator('#exam-title')).toContainText('Exam Routine Card');
    await expect(page.getByTestId('exam-card')).toContainText('Morning Chatter Runner');
    await page.evaluate(() => {
      window.location.hash = '#/home';
    });

    await page.getByTestId('start-test').click();
    await expect(page.getByTestId('test-name-input')).toBeVisible();
    await page.getByTestId('test-name-input').fill('Minji');
    await expect(page.locator('.question-text')).toHaveText(
      'When I wake up in the morning, I study better.',
    );
    await expect(page.getByTestId('option-0')).toContainText('Not at all');
    await expect(page.getByTestId('option-3')).toContainText('Very much');
    await expect(page.getByTestId('toggle-auto-read')).toContainText('Turn off read-aloud');
    await expect
      .poll(async () => (await speechEvents(page)).filter((event) => event.type === 'speak').length)
      .toBe(1);
    expect((await speechEvents(page)).find((event) => event.type === 'speak')).toEqual({
      type: 'speak',
      text: 'When I wake up in the morning, I study better.',
      lang: 'en-US',
    });

    for (let index = 0; index < MIT_ANSWERS.length; index += 1) {
      await page.getByTestId(`option-${MIT_ANSWERS[index]}`).click();
      if (index < MIT_ANSWERS.length - 1) {
        await expect(page.getByTestId('progress-count')).toContainText(`${index + 2} / 9`);
      }
    }
    await expect(page.getByTestId('character-card')).toBeVisible();
    await expect(page.getByTestId('card-name')).toHaveText('Morning Chatter Runner');
    await expect(page.locator('[data-card-nickname]')).toHaveText('Minji');
    await expect(page.locator('[data-card-nickname-line]')).toContainText("Minji's card");

    // 다시 한국어로 바꾸면 같은 결과가 한국어 콘텐츠로 보인다.
    await page.locator('#open-settings').click();
    const settings2 = page.locator('dialog.settings-modal[open]');
    await expect(settings2).toContainText('Settings');
    await settings2.locator('label:has([data-testid="setting-locale-ko"])').click();
    await expect(page.locator('html')).toHaveAttribute('lang', 'ko');
    await expect(page.getByTestId('card-name')).toHaveText('아침 왁자지껄 러너');
    await expect(page.locator('[data-card-nickname-line]')).toContainText('Minji님의 카드');
  });

  test('오프라인 새로고침 후에도 업데이트 내역 팝업과 시험 기간 루틴이 열린다', async ({
    page,
    context,
  }) => {
    test.setTimeout(60_000);
    await page.goto('/#/home');
    await expect(page.getByTestId('offline-status')).toHaveText('오프라인 사용 가능');
    if (!(await page.evaluate(() => Boolean(navigator.serviceWorker.controller)))) {
      await page.reload();
      await page.waitForFunction(() => Boolean(navigator.serviceWorker.controller));
    }
    await context.setOffline(true);
    await page.reload();

    await expect(page.getByTestId('open-updates')).toBeVisible();
    await page.getByTestId('open-updates').click();
    await expect(page.locator('dialog.updates-modal[open]')).toContainText('업데이트 내역');
    await page.keyboard.press('Escape');
    await expect(page.locator('dialog.updates-modal[open]')).toHaveCount(0);

    await page.evaluate(() => {
      window.location.hash = '#/exam-routine';
    });
    await expect(page.getByTestId('exam-card')).toBeVisible();
    await expect(page.getByTestId('exam-card')).toContainText('시험 3일 전');
    await context.setOffline(false);
  });
});
