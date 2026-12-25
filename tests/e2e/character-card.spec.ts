import AxeBuilder from '@axe-core/playwright';
import { expect, type Page, test } from '@playwright/test';

const NS = 'study-character:v1';
const MIT_ANSWERS = [3, 2, 2, 1, 2, 3, 2, 1, 2] as const; // 아침 6 · 계획 3 · 함께 6 → MIT
const MPT_ANSWERS = [3, 3, 3, 3, 3, 3, 3, 3, 3] as const; // 아침 6 · 계획 6 · 함께 6 → MPT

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

async function pdfPageCount(page: Page): Promise<number> {
  const pdf = await page.pdf({ printBackground: true, preferCSSPageSize: true });
  return (pdf.toString('latin1').match(/\/Type\s*\/Page\b/g) ?? []).length;
}

async function answerAll(page: Page, answers: readonly number[]): Promise<void> {
  for (let index = 0; index < answers.length; index += 1) {
    await page.getByTestId(`option-${answers[index]}`).click();
    if (index < answers.length - 1) {
      await expect(page.getByTestId('progress-count')).toContainText(`${index + 2} / 9`);
    }
  }
  await expect(page.getByTestId('character-card')).toBeVisible();
}

async function reachResult(page: Page, answers: readonly number[] = MIT_ANSWERS): Promise<void> {
  await page.goto('/#/home');
  await page.getByTestId('start-test').click();
  await expect(page.getByTestId('progress-count')).toContainText('1 / 9');
  await answerAll(page, answers);
  await expect(page).toHaveURL(/#\/result$/);
}

test.describe('공부 캐릭터 카드 — 핵심 흐름', () => {
  test('시작 → 9문항 응답 → 결과 카드에 유형 코드·이름·3축 점수·팁·면책 문구가 보인다', async ({
    page,
  }) => {
    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1 })).toContainText('어떤 캐릭터');
    await expect(
      page.locator('.hero-note').getByText('재미로 보는 공부 습관 힌트예요.'),
    ).toBeVisible();

    await page.getByTestId('start-test').click();
    await expect(page.getByTestId('progress-count')).toContainText('1 / 9');
    await expect(page.getByTestId('remaining-count')).toContainText('8문항 남았어요');
    await expect(page.locator('#question-fieldset')).toBeFocused();

    await answerAll(page, MIT_ANSWERS);
    await expect(page).toHaveURL(/#\/result$/);

    // 스크린리더가 유형 이름을 먼저 읽도록 결과 제목에 초점이 간다.
    await expect(page.locator('#result-title')).toBeFocused();
    await expect(page.getByTestId('result-title')).toContainText('MIT');
    await expect(page.getByTestId('result-title')).toContainText('아침 왁자지껄 러너');
    await expect(page.getByTestId('card-code')).toHaveText('MIT');
    await expect(page.getByTestId('card-name')).toHaveText('아침 왁자지껄 러너');
    await expect(page.getByTestId('axis-score-morning')).toContainText('아침 쪽 6/9');
    await expect(page.getByTestId('axis-score-morning')).toContainText('아침 6 · 저녁 3');
    await expect(page.getByTestId('axis-score-planner')).toContainText('즉흥 쪽 6/9');
    await expect(page.getByTestId('axis-score-planner')).toContainText('계획 3 · 즉흥 6');
    await expect(page.getByTestId('axis-score-together')).toContainText('함께 쪽 6/9');
    await expect(page.getByTestId('axis-table-planner')).toContainText('계획 3 · 즉흥 6');
    await expect(page.getByTestId('axis-table-planner')).toContainText('즉흥 쪽 6/9');
    await expect(page.getByTestId('character-card')).toContainText('공부 팁');
    await expect(page.getByTestId('character-card')).toContainText('오늘 해볼 실험');
    await expect(page.getByTestId('character-card')).toContainText('함께 공부할 때');
    await expect(page.getByTestId('character-card')).toContainText(
      '재미로 보는 공부 습관 힌트 · 진단 아님',
    );

    // 지난 결과에는 유형 코드·축 점수·날짜만 저장되고, 답변 원문이나 별명은 저장되지 않는다.
    const saved = await page.evaluate(
      (ns) => ({
        results: JSON.parse(localStorage.getItem(`${ns}:myResults`) ?? '[]') as Record<
          string,
          unknown
        >[],
        raw: localStorage.getItem(`${ns}:myResults`) ?? '',
      }),
      NS,
    );
    expect(saved.results).toHaveLength(1);
    expect(saved.results[0].typeCode).toBe('MIT');
    expect(Object.keys(saved.results[0]).sort()).toEqual([
      'answeredAt',
      'contentVersion',
      'scores',
      'typeCode',
    ]);
    expect(saved.raw).not.toContain('answers');
    expect(saved.raw).not.toContain('nickname');
  });

  test('이전으로 돌아가 답을 바꾸면 결과가 바뀐다', async ({ page }) => {
    await page.goto('/#/test');
    // Q1~Q8을 모두 0으로 답하면 Q9로 넘어간다. (모두 0이면 EIS가 나올 조합)
    for (let index = 0; index < 8; index += 1) {
      await page.getByTestId('option-0').click();
      await expect(page.getByTestId('progress-count')).toContainText(`${index + 2} / 9`);
    }

    // Q9에서 이전으로 두 번 돌아가 Q7의 답을 3으로 바꾼다.
    await page.locator('#test-back').click();
    await expect(page.getByTestId('progress-count')).toContainText('8 / 9');
    await expect(page.locator('input[name="study-answer"]:checked')).toHaveValue('0');
    await expect(page.locator('#test-next')).toBeVisible();

    await page.locator('#test-back').click();
    await expect(page.getByTestId('progress-count')).toContainText('7 / 9');
    await page.getByTestId('option-3').click();

    // Q8은 이미 고른 답(0)을 유지한 채 다음으로 넘어간다.
    await expect(page.getByTestId('progress-count')).toContainText('8 / 9');
    await page.locator('#test-next').click();
    await expect(page.getByTestId('progress-count')).toContainText('9 / 9');

    await page.getByTestId('option-3').click();
    await expect(page.getByTestId('character-card')).toBeVisible();
    // 아침 3(E) · 계획 3(I) · 함께 9(T) → EIT (모두 0이었다면 EIS)
    await expect(page.getByTestId('card-code')).toHaveText('EIT');
    await expect(page.getByTestId('card-name')).toHaveText('불꽃 마감 메이트');
    await expect(page.getByTestId('axis-score-together')).toContainText('함께 쪽 9/9');
    await expect(page.getByTestId('axis-score-morning')).toContainText('저녁 쪽 6/9');
    await expect(page.getByTestId('axis-score-morning')).toContainText('아침 3 · 저녁 6');
  });

  test('카드 꾸미기: 별명·테마·날짜 표시와 별명 검증', async ({ page }) => {
    await reachResult(page);
    const input = page.getByTestId('nickname-input');
    const card = page.getByTestId('character-card');

    await input.fill('민지');
    await expect(card.locator('[data-card-nickname]')).toHaveText('민지');
    await expect(card.locator('[data-card-nickname-line]')).toBeVisible();

    // 이모지는 카드에 들어가지 않고 오류 안내를 보여 준다.
    await input.fill('민지😀');
    await expect(page.locator('#nickname-error')).toContainText('이모지');
    await expect(card.locator('[data-card-nickname]')).toHaveText('민지');
    await input.fill('민지');

    // HTML은 태그가 아니라 글자 그대로(텍스트로만) 렌더된다. (<b>별</b>은 정확히 8자)
    await input.fill('<b>별</b>');
    await expect(card.locator('b')).toHaveCount(0);
    await expect(card.locator('[data-card-nickname]')).toHaveText('<b>별</b>');

    // 8자를 넘으면(붙여넣기·스크립트 입력 등) 오류를 보여 주고 마지막으로 유효했던 별명을 유지한다.
    await input.evaluate((element) => {
      const field = element as HTMLInputElement;
      field.value = '가나다라마바사아자';
      field.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await expect(page.locator('#nickname-error')).toContainText('8자');
    await expect(card.locator('[data-card-nickname]')).toHaveText('<b>별</b>');
    await input.fill('하늘');

    await page.locator('.theme-option:nth-child(2) .theme-option-body').click();
    await expect(card).toHaveAttribute('data-theme', 'sunset');
    await page.locator('.theme-option:nth-child(3) .theme-option-body').click();
    await expect(card).toHaveAttribute('data-theme', 'forest');
    await expect(page.locator('.theme-option:nth-child(3) input')).toBeChecked();

    await page.locator('#show-date').uncheck({ force: true });
    await expect(card.locator('[data-card-date]')).toBeHidden();
    await page.locator('#show-date').check({ force: true });
    await expect(card.locator('[data-card-date]')).toHaveText(/^\d{4}\.\d{2}\.\d{2}$/);

    // 별명은 카드에만 저장되고 지난 결과 저장소에는 들어가지 않는다.
    const rawResults = await page.evaluate(
      (ns) => localStorage.getItem(`${ns}:myResults`) ?? '',
      NS,
    );
    expect(rawResults).not.toContain('하늘');
    await expect(page.getByTestId('nickname-clear')).toBeVisible();
  });

  test('PNG 저장 시 study-character_*.png 파일이 내려받아진다', async ({ page }) => {
    await reachResult(page);
    const downloadPromise = page.waitForEvent('download');
    await page.getByTestId('save-png').click();
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toMatch(/^study-character_MIT_\d{8}\.png$/);
    const path = await download.path();
    expect(path).toBeTruthy();
    const { stat } = await import('node:fs/promises');
    const stats = await stat(path as string);
    expect(stats.size).toBeGreaterThan(10_000);
    await expect(page.locator('#toast')).toContainText('PNG 이미지를 저장했어요');
  });

  test('요약 복사는 유형 이름·3축 점수·팁·면책 문구를 담고, 인쇄 화면에서는 카드만 보인다', async ({
    page,
    context,
  }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await reachResult(page);

    await page.getByTestId('copy-summary').click();
    await expect(page.locator('#toast')).toContainText('텍스트 요약을 복사했어요');
    const clipboard = await page.evaluate(() => navigator.clipboard.readText());
    expect(clipboard).toContain('아침 왁자지껄 러너 (MIT)');
    expect(clipboard).toContain('아침 쪽 6/9 (아침 6 · 저녁 3)');
    expect(clipboard).toContain('즉흥 쪽 6/9 (계획 3 · 즉흥 6)');
    expect(clipboard).toContain('함께 쪽 6/9 (함께 6 · 혼자 3)');
    expect(clipboard).toContain('공부 팁:');
    expect(clipboard).toContain('진단');

    await page.emulateMedia({ media: 'print' });
    await expect(page.locator('.result-panel')).toBeHidden();
    await expect(page.locator('.result-head')).toBeHidden();
    await expect(page.locator('.app-header')).toBeHidden();
    await expect(page.locator('.card-scale')).toBeVisible();
    const printStyles = await page.evaluate(() => {
      const scale = getComputedStyle(document.querySelector('.card-scale') as HTMLElement);
      const card = document.querySelector('[data-testid="character-card"]') as HTMLElement;
      return {
        transform: scale.transform,
        position: scale.position,
        cardWidth: card.offsetWidth,
        htmlFont: getComputedStyle(document.documentElement).fontSize,
      };
    });
    expect(printStyles.transform).toBe('none');
    expect(printStyles.position).toBe('static');
    expect(printStyles.cardWidth).toBe(360);
    await page.emulateMedia({ media: 'screen' });
  });

  test('결과 화면에서 학급 분포에 익명으로 추가하고 취소할 수 있으며, 다음 학생 시작은 답과 별명을 초기화한다', async ({
    page,
  }) => {
    await reachResult(page);
    await page.getByTestId('nickname-input').fill('민지');

    const toggle = page.getByTestId('toggle-class');
    await expect(toggle).toHaveAttribute('aria-pressed', 'false');
    await expect(page.getByTestId('next-student')).toBeHidden();

    await toggle.click();
    await expect(toggle).toHaveAttribute('aria-pressed', 'true');
    await expect(toggle).toContainText('추가됨 · 누르면 취소');
    await expect(page.getByTestId('class-add-status')).toContainText('추가됨');
    await expect(page.getByTestId('next-student')).toBeVisible();
    expect(
      await page.evaluate(
        (ns) => JSON.parse(localStorage.getItem(`${ns}:classCounts`) ?? '{}').counts.MIT,
        NS,
      ),
    ).toBe(1);

    // 한 번 더 누르면 취소(감소)된다.
    await toggle.click();
    await expect(toggle).toHaveAttribute('aria-pressed', 'false');
    await expect(page.getByTestId('class-add-status')).toContainText('취소');
    await expect(page.getByTestId('next-student')).toBeHidden();
    expect(
      await page.evaluate(
        (ns) => JSON.parse(localStorage.getItem(`${ns}:classCounts`) ?? '{}').counts.MIT,
        NS,
      ),
    ).toBe(0);

    await toggle.click();
    await expect(toggle).toHaveAttribute('aria-pressed', 'true');
    await page.getByTestId('next-student').click();
    await expect(page).toHaveURL(/#\/home$/);
    await expect(page.getByTestId('start-test')).toBeVisible();

    const afterNext = await page.evaluate(
      (ns) => ({
        session: sessionStorage.getItem(`${ns}:session`),
        settings: JSON.parse(localStorage.getItem(`${ns}:settings`) ?? '{}'),
        lastNickname: localStorage.getItem(`${ns}:lastNickname`),
        counts: JSON.parse(localStorage.getItem(`${ns}:classCounts`) ?? '{}').counts,
        results: JSON.parse(localStorage.getItem(`${ns}:myResults`) ?? '[]') as unknown[],
      }),
      NS,
    );
    expect(afterNext.session).toBeNull();
    expect(afterNext.settings.nickname).toBe('');
    expect(afterNext.lastNickname).toBeNull();
    expect(afterNext.counts.MIT).toBe(1);
    expect(afterNext.results).toHaveLength(1);

    // 새 테스트는 처음부터 시작한다.
    await page.getByTestId('start-test').click();
    await expect(page.getByTestId('progress-count')).toContainText('1 / 9');
    await expect(page.locator('input[name="study-answer"]:checked')).toHaveCount(0);
  });
});

test.describe('학급 분포 (한 기기 집계)', () => {
  test('손들기 빠른 집계 +/−, 3명 이상 퍼센트 합 100, 2명 이하 개수만 표시', async ({ page }) => {
    await page.goto('/#/class');
    await expect(page.getByRole('heading', { level: 1 })).toContainText('우리 반 공부 캐릭터 분포');
    await page.getByTestId('open-tally').click();
    const dialog = page.locator('.tally-modal');
    await expect(dialog).toBeVisible();

    const plusMps = dialog.getByRole('button', { name: '고요한 아침 설계자 한 명 추가' });
    const minusMps = dialog.getByRole('button', { name: '고요한 아침 설계자 한 명 빼기' });
    const plusMit = dialog.getByRole('button', { name: '아침 왁자지껄 러너 한 명 추가' });

    await plusMps.click();
    await plusMps.click();
    await plusMit.click();
    await expect(dialog.locator('[data-tally-summary]')).toContainText('지금까지 3명 집계');
    await expect(dialog.locator('.stepper-input[data-code="MPS"]')).toHaveValue('2');
    await expect(minusMps).toBeEnabled();

    await dialog.getByRole('button', { name: '분포 보기' }).click();
    await expect(dialog).toBeHidden();

    // 3명 이상: 정수 퍼센트가 보이고 합이 100이다.
    await expect(page.getByTestId('participants-count')).toHaveText('3');
    await expect(page.getByTestId('type-row-MPS')).toContainText('2명');
    await expect(page.getByTestId('type-row-MPS')).toContainText('(67%)');
    await expect(page.getByTestId('type-row-MIT')).toContainText('1명');
    await expect(page.getByTestId('type-row-MIT')).toContainText('(33%)');
    const percents = await page.locator('[data-pct]').allTextContents();
    const sum = percents
      .map((text) => Number(text.replace(/[^\d]/g, '')))
      .reduce((total, value) => total + value, 0);
    expect(sum).toBe(100);

    // 축별 분포: 아침형 3 · 저녁형 0 / 계획형 2 · 즉흥형 1 / 함께형 1 · 혼자형 2
    await expect(page.locator('[data-axis-split="morning"]')).toContainText('아침형 3명');
    await expect(page.locator('[data-axis-split="morning"]')).toContainText('저녁형 0명');
    await expect(page.locator('[data-axis-split="planner"]')).toContainText('계획형 2명');
    await expect(page.locator('[data-axis-split="planner"]')).toContainText('즉흥형 1명');
    await expect(page.locator('[data-axis-split="together"]')).toContainText('함께형 1명');
    await expect(page.locator('[data-axis-split="together"]')).toContainText('혼자형 2명');

    // 2명으로 줄이면 퍼센트를 숨기고 개수만 표시한다.
    await page.getByTestId('open-tally').click();
    await dialog.getByRole('button', { name: '아침 왁자지껄 러너 한 명 빼기' }).click();
    await dialog.getByRole('button', { name: '분포 보기' }).click();
    await expect(page.getByTestId('participants-count')).toHaveText('2');
    await expect(page.getByTestId('type-row-MPS')).not.toContainText('%');
    await expect(page.locator('[data-pct="MPS"]')).toBeHidden();
    await expect(page.locator('[data-chart-note]')).toContainText('3명 이상이 되면 퍼센트');
  });

  test('인원 수 수정·분포 초기화(2차 확인)·새로고침 유지·오프라인 새로고침', async ({
    page,
    context,
  }) => {
    await page.goto('/#/class');
    await page.getByTestId('open-tally').click();
    const dialog = page.locator('.tally-modal');
    await dialog.getByRole('button', { name: '고요한 아침 설계자 한 명 추가' }).click();
    await dialog.getByRole('button', { name: '고요한 아침 설계자 한 명 추가' }).click();
    await dialog.getByRole('button', { name: '아침 왁자지껄 러너 한 명 추가' }).click();
    await dialog.getByRole('button', { name: '분포 보기' }).click();

    // 학급 인원을 10명으로 정하면 참여율 막대가 나타난다.
    await page.getByTestId('edit-total').click();
    await page.getByTestId('total-input').fill('10');
    await page.getByTestId('save-total').click();
    await expect(page.getByTestId('total-display')).toHaveText('10명');
    await expect(page.locator('[data-participation-text]')).toContainText(
      '학급 10명 중 3명 참여 (30%)',
    );

    // 이미 집계된 3명보다 작게 줄일 수 없다.
    await page.getByTestId('edit-total').click();
    await page.getByTestId('total-input').fill('2');
    await page.getByTestId('save-total').click();
    await expect(page.locator('#total-error')).toContainText('3명보다 작게');
    await page.getByTestId('total-input').fill('8');
    await page.getByTestId('save-total').click();
    await expect(page.getByTestId('total-display')).toHaveText('8명');

    // 새로고침 후에도 지난 결과·분포가 유지된다.
    await page.reload();
    await expect(page.getByTestId('participants-count')).toHaveText('3');
    await expect(page.getByTestId('total-display')).toHaveText('8명');
    await expect(page.getByTestId('type-row-MPS')).toContainText('2명');

    // 오프라인 새로고침: 서비스 워커가 캐시한 앱 셸로 동작한다.
    await expect(page.getByTestId('offline-status')).toHaveText('오프라인 사용 가능');
    if (!(await page.evaluate(() => Boolean(navigator.serviceWorker.controller)))) {
      await page.reload();
      await page.waitForFunction(() => Boolean(navigator.serviceWorker.controller));
    }
    await context.setOffline(true);
    await page.reload();
    await expect(page.getByRole('heading', { level: 1 })).toContainText('우리 반 공부 캐릭터 분포');
    await expect(page.getByTestId('participants-count')).toHaveText('3');
    await page.evaluate(() => {
      window.location.hash = '#/home';
    });
    await expect(page.getByTestId('start-test')).toBeVisible();
    await context.setOffline(false);
    await page.evaluate(() => {
      window.location.hash = '#/class';
    });

    // 분포 초기화는 2차 확인을 거친다. 취소하면 그대로 남는다.
    await page.getByTestId('reset-class').click();
    const confirm = page.locator('dialog.confirm-modal[open]');
    await expect(confirm).toContainText('분포를 모두 지울까요?');
    await confirm.getByRole('button', { name: '취소' }).click();
    await expect(page.getByTestId('participants-count')).toHaveText('3');

    await page.getByTestId('reset-class').click();
    await expect(confirm).toBeVisible();
    await confirm.getByRole('button', { name: '모두 지우기' }).click();
    await expect(page.getByTestId('participants-count')).toHaveText('0');
    await expect(page.getByTestId('total-display')).toHaveText('미설정');
    await expect(page.getByTestId('type-row-MPS')).toContainText('0명');
    expect(
      await page.evaluate(
        (ns) => JSON.parse(localStorage.getItem(`${ns}:classCounts`) ?? '{}').counts.MPS,
        NS,
      ),
    ).toBe(0);
  });
});

test.describe('접근성 · 설정', () => {
  test('키보드만으로 9문항을 완료하고, 모션 줄이기에서는 전환 애니메이션이 없다', async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/');
    // 모션 줄이기에서는 시작 버튼의 금빛 펄스도 꺼진다.
    expect(
      await page.evaluate(
        () =>
          getComputedStyle(
            document.querySelector('[data-testid="start-test"]') as Element,
            '::after',
          ).display,
      ),
    ).toBe('none');
    await page.getByTestId('start-test').focus();
    await page.keyboard.press('Enter');

    await expect(page.getByTestId('progress-count')).toContainText('1 / 9');
    await expect(page.locator('#question-fieldset')).toBeFocused();

    const noMotion = await page.evaluate(() => {
      const form = document.querySelector('.question-form') as HTMLElement;
      const pulse = document.querySelector('.btn-pulse');
      const style = getComputedStyle(form);
      return {
        durationMs: Math.max(
          ...style.animationDuration
            .split(',')
            .map((value) => parseFloat(value) * (value.includes('ms') ? 1 : 1000)),
        ),
        pulseDisplay: pulse ? getComputedStyle(pulse, '::after').display : 'none',
      };
    });
    expect(noMotion.durationMs).toBeLessThanOrEqual(1);
    expect(noMotion.pulseDisplay).toBe('none');

    // 각 문항: Tab으로 첫 라디오에 초점 → 방향키로 답 선택 → Enter로 다음 문항
    for (let index = 0; index < 9; index += 1) {
      await page.keyboard.press('Tab');
      await page.keyboard.press('ArrowDown');
      await page.keyboard.press('ArrowDown');
      await page.keyboard.press('ArrowDown');
      if (index < 8) {
        await expect(page.locator('#test-next')).toBeVisible();
        await expect(page.getByTestId('progress-count')).toContainText(`${index + 1} / 9`);
      }
      await page.keyboard.press('Enter');
      if (index < 8) {
        await expect(page.getByTestId('progress-count')).toContainText(`${index + 2} / 9`);
        await expect(page.locator('#question-fieldset')).toBeFocused();
      }
    }

    await expect(page.getByTestId('character-card')).toBeVisible();
    // 모든 문항에 3점 → MPT (아침 6 · 계획 6 · 함께 6)
    await expect(page.getByTestId('card-code')).toHaveText('MPT');
    await expect(page.locator('#result-title')).toBeFocused();
  });

  test('설정: 모션 줄이기·글자 크기 1.25배·데이터 초기화(2차 확인)', async ({ page }) => {
    await reachResult(page);
    await page.getByTestId('nickname-input').fill('민지');
    await page.getByTestId('toggle-class').click();
    await expect(page.getByTestId('toggle-class')).toHaveAttribute('aria-pressed', 'true');

    await page.locator('#open-settings').click();
    const settings = page.locator('dialog.settings-modal[open]');
    await expect(settings).toBeVisible();
    await expect(settings).toContainText('교사용 안내');
    await expect(settings).toContainText('v1.3.0');
    await expect(settings).toContainText('앱 설치 · 오프라인');

    // 글자 크기 크게: html 글자 크기가 20px(16px × 1.25)가 된다.
    await settings.locator('input[name="setting-font-size"][value="lg"] + span').click();
    expect(await page.evaluate(() => getComputedStyle(document.documentElement).fontSize)).toBe(
      '20px',
    );
    expect(await page.evaluate(() => document.documentElement.dataset.fontSize)).toBe('lg');
    const widths = await page.evaluate(() => ({
      scroll: document.documentElement.scrollWidth,
      inner: window.innerWidth,
    }));
    expect(widths.scroll).toBeLessThanOrEqual(widths.inner);

    // 모션 줄이기
    await settings.locator('label[for="setting-reduced-motion"] .switch-track').click();
    expect(await page.evaluate(() => document.documentElement.dataset.reducedMotion)).toBe('true');
    const pulseDisplay = await page.evaluate(() => {
      const pulse = document.querySelector('.btn-pulse');
      return pulse ? getComputedStyle(pulse, '::after').display : 'none';
    });
    expect(pulseDisplay).toBe('none');

    // 데이터 초기화: 2차 확인 후 시작 화면으로 돌아가고 저장 데이터가 모두 비워진다.
    await page.getByTestId('reset-all-data').click();
    const confirm = page.locator('dialog.confirm-modal[open]');
    await expect(confirm).toContainText('이 기기의 데이터를 모두 지울까요?');
    await confirm.getByRole('button', { name: '취소' }).click();
    await expect(settings).toBeVisible();

    await page.getByTestId('reset-all-data').click();
    await expect(confirm).toBeVisible();
    await confirm.getByRole('button', { name: '모두 지우기' }).click();
    await expect(page).toHaveURL(/#\/home$/);
    await expect(page.getByTestId('start-test')).toBeVisible();
    await expect(settings).toHaveCount(0);

    const cleared = await page.evaluate(
      (ns) => ({
        results: localStorage.getItem(`${ns}:myResults`),
        classCounts: localStorage.getItem(`${ns}:classCounts`),
        settings: localStorage.getItem(`${ns}:settings`),
        lastNickname: localStorage.getItem(`${ns}:lastNickname`),
        session: sessionStorage.getItem(`${ns}:session`),
        fontSize: document.documentElement.dataset.fontSize,
        reducedMotion: document.documentElement.dataset.reducedMotion,
        pastCount: document.querySelector('.count-badge')?.textContent,
      }),
      NS,
    );
    expect(cleared.results).toBeNull();
    expect(cleared.classCounts).toBeNull();
    expect(cleared.settings).toBeNull();
    expect(cleared.lastNickname).toBeNull();
    expect(cleared.session).toBeNull();
    expect(cleared.fontSize).toBe('md');
    expect(cleared.reducedMotion).toBe('false');
    expect(cleared.pastCount).toBe('0');
  });
});

test.describe('v1.1.0 — 말투·실험 노트·비교·교사 자료·접근성', () => {
  test('설명 말투 전환, 실험 저장·재예약·회고·삭제, 홈 리마인더가 동작한다', async ({ page }) => {
    await reachResult(page);
    const card = page.getByTestId('character-card');

    // 기본 말투
    await expect(page.getByTestId('experiment-panel-text')).toHaveText(
      '가장 어려운 과목을 아침에 10분 먼저 시작해 보기',
    );

    // 중·고등 말투로 바꾸면 카드와 실험 문구가 바로 바뀐다.
    await page.locator('.tone-segmented .segmented-option:nth-child(2) span').click();
    await expect(page.locator('.result-page')).toHaveAttribute('data-tone', 'senior');
    await expect(card.locator('.card-desc')).toContainText('아침부터 에너지가 올라와');
    await expect(card).toContainText(
      '공부 시작 전에 오늘 할 일 3가지만 적어 우선순위를 정해 보세요.',
    );
    await expect(page.getByTestId('experiment-panel-text')).toHaveText(
      '가장 어려운 과목을 아침에 15분 먼저 시작해 보기',
    );
    expect(
      await page.evaluate(
        (ns) => JSON.parse(localStorage.getItem(`${ns}:settings`) ?? '{}').tone,
        NS,
      ),
    ).toBe('senior');

    // 이 실험 해보기 → 실험 노트에 저장
    await page.getByTestId('save-experiment').click();
    await expect(page.getByTestId('open-experiment-note')).toBeVisible();
    await expect(page.locator('#toast')).toContainText('실험 노트에 저장했어요');
    const saved = await page.evaluate(
      (ns) =>
        JSON.parse(localStorage.getItem(`${ns}:experiments`) ?? '[]') as Record<string, unknown>[],
      NS,
    );
    expect(saved).toHaveLength(1);
    expect(saved[0].experiment).toBe('가장 어려운 과목을 아침에 15분 먼저 시작해 보기');
    expect(saved[0].status).toBe('active');
    expect(JSON.stringify(saved)).not.toContain('민지');

    // 실험 노트: 활성 카드
    await page.getByTestId('open-experiment-note').click();
    await expect(page).toHaveURL(/#\/experiments$/);
    await expect(page.locator('.experiments-title')).toHaveText('내 실험 노트');
    const activeCard = page.locator('[data-testid="active-experiments-list"] .experiment-card');
    await expect(activeCard).toHaveCount(1);
    await expect(activeCard).toContainText('가장 어려운 과목을 아침에 15분 먼저 시작해 보기');
    await expect(activeCard).toContainText('D-3');

    // 홈 리마인더
    await page.getByRole('link', { name: '공부 캐릭터 카드 홈' }).click();
    await expect(page).toHaveURL(/#\/home$/);
    const reminder = page.getByTestId('experiment-reminder');
    await expect(reminder).toBeVisible();
    await expect(reminder).toContainText('저장한 실험을 이어가고 있어요');
    await expect(reminder).toContainText('가장 어려운 과목을 아침에 15분 먼저 시작해 보기');
    await page.getByTestId('reminder-open-experiments').click();
    await expect(page).toHaveURL(/#\/experiments$/);

    // 조금 더 해볼래요 → 2일 뒤로 미루고 회고 저장
    await page.locator('.reflection-input').fill('조금 더 해볼래요');
    await page.getByTestId('reschedule-experiment').click();
    await expect(activeCard).toContainText('D-2');
    await expect(page.locator('.reflection-input')).toHaveValue('조금 더 해볼래요');

    // 해냈어요 → 해낸 실험으로 이동
    await page.locator('.reflection-input').fill('아침에 하니 15분이 금방 갔어요');
    await page.getByTestId('complete-experiment').click();
    const doneCard = page.locator('[data-testid="done-experiments-list"] .experiment-card');
    await expect(doneCard).toHaveCount(1);
    await expect(doneCard).toContainText('아침에 하니 15분이 금방 갔어요');
    await expect(doneCard).toContainText('해냄');
    await expect(
      page.locator('[data-testid="active-experiments-list"] .experiment-card'),
    ).toHaveCount(0);
    await expect(page.locator('[data-testid="active-experiments-list"]')).toContainText(
      '지금 돌아볼 실험이 없어요',
    );
    await expect(page.locator('#done-experiments-title')).toBeFocused();

    // 새로고침 후에도 유지
    await page.reload();
    await expect(
      page.locator('[data-testid="done-experiments-list"] .experiment-card'),
    ).toContainText('아침에 하니 15분이 금방 갔어요');

    // 활성 실험이 없으면 홈 리마인더는 숨고, 실험 노트 버튼 배지는 0이다.
    await page.getByRole('link', { name: '공부 캐릭터 카드 홈' }).click();
    await expect(page.getByTestId('experiment-reminder')).toHaveCount(0);
    await expect(page.getByTestId('open-experiments')).toContainText('0');

    // 삭제하면 빈 상태가 된다.
    await page.getByTestId('open-experiments').click();
    await page.getByTestId('delete-experiment').click();
    await expect(page.getByTestId('experiments-empty')).toBeVisible();
    await expect(page.getByTestId('experiments-empty')).toContainText('아직 저장한 실험이 없어요');
    expect(
      await page.evaluate(
        (ns) => JSON.parse(localStorage.getItem(`${ns}:experiments`) ?? '[]').length,
        NS,
      ),
    ).toBe(0);
  });

  test('지난 결과와 비교하고, 이전 버전 결과를 안내하며, 개별 삭제할 수 있다', async ({ page }) => {
    await reachResult(page); // MIT
    await page.getByTestId('retake').click();
    await expect(page.getByTestId('progress-count')).toContainText('1 / 9');
    await answerAll(page, MPT_ANSWERS);
    await expect(page.getByTestId('card-code')).toHaveText('MPT');

    // 비교 패널: MIT → MPT, 계획 +3
    const compare = page.getByTestId('compare-panel');
    await expect(compare).toBeVisible();
    await expect(compare).toContainText('아침 왁자지껄 러너 (MIT)');
    await expect(compare).toContainText('햇살 아침 메이트 (MPT)');
    await expect(page.getByTestId('compare-morning')).toContainText('6 → 6');
    await expect(page.getByTestId('compare-morning')).toContainText('그대로');
    await expect(page.getByTestId('compare-planner')).toContainText('3 → 6');
    await expect(page.getByTestId('compare-planner')).toContainText('+3 · 계획 쪽');
    await expect(page.getByTestId('compare-together')).toContainText('6 → 6');

    // 이전 버전(contentVersion: 2) 결과를 저장소에 심고 새로 읽게 한다.
    await page.evaluate((ns) => {
      const key = `${ns}:myResults`;
      const list = JSON.parse(localStorage.getItem(key) ?? '[]') as unknown[];
      list.push({
        typeCode: 'EIS',
        scores: { morning: 3, planner: 3, together: 3 },
        answeredAt: 1700000000000,
        contentVersion: 2,
      });
      localStorage.setItem(key, JSON.stringify(list));
    }, NS);
    await page.reload();
    await expect(page.getByTestId('compare-panel')).toBeVisible();
    await page.goto('/#/result?at=1700000000000');
    await expect(page.locator('#result-empty-title')).toHaveText('지난 결과는 이전 버전이에요');
    await expect(page.locator('.empty-state-text')).toContainText('EIS');

    // 홈 → 지난 결과: 이전 버전 행은 링크가 아니고 삭제만 가능
    await page.getByRole('link', { name: '공부 캐릭터 카드 홈' }).click();
    await page.getByTestId('open-past').click();
    const items = page.locator('.past-item');
    await expect(items).toHaveCount(3);
    await expect(items.nth(2)).toContainText('지난 결과는 이전 버전이에요');
    await expect(items.nth(2).locator('a')).toHaveCount(0);
    await expect(items.nth(2).getByTestId('past-delete')).toHaveAttribute(
      'aria-label',
      'EIS 결과 삭제',
    );

    await items.nth(2).getByTestId('past-delete').click();
    await expect(items).toHaveCount(2);
    await expect(page.locator('#toast')).toContainText('지난 결과를 삭제했어요');
    await expect(page.locator('#past-modal-title')).toBeFocused();

    // 최신 결과(MPT) 삭제 → MIT만 남는다.
    await items.nth(0).getByTestId('past-delete').click();
    await expect(items).toHaveCount(1);
    await expect(items.nth(0)).toContainText('아침 왁자지껄 러너');
    await page.keyboard.press('Escape');
    await expect(page.locator('.past-modal')).toHaveCount(0);
    await expect(page.getByTestId('open-past').locator('.count-badge')).toHaveText('1');

    const remaining = await page.evaluate(
      (ns) => JSON.parse(localStorage.getItem(`${ns}:myResults`) ?? '[]') as { typeCode: string }[],
      NS,
    );
    expect(remaining.map((item) => item.typeCode)).toEqual(['MIT']);
  });

  test('수업 가이드·칠판 모드·편집 잠금·인쇄 자료가 동작한다', async ({ page }) => {
    await page.goto('/#/class');
    await page.getByTestId('open-guide').click();
    const guide = page.locator('.guide-modal');
    await expect(guide).toBeVisible();
    await expect(guide).toContainText('30초 안내');
    await expect(guide.locator('.quick-step')).toHaveCount(3);
    await expect(guide.getByTestId('lesson-flow-short')).toContainText('20~30분 수업');
    await expect(guide.getByTestId('lesson-flow-full')).toContainText('40분 수업');
    await expect(guide).toContainText('익명 손들기');
    await expect(guide).toContainText('이렇게 물어보면 좋아요');

    // 가이드에서 바로 칠판 모드 시작
    await guide.locator('.guide-actions [data-action="board"]').click();
    await expect(guide).toHaveCount(0);
    await expect(page.locator('body')).toHaveClass(/board-mode/);
    await expect(page.locator('.class-page')).toHaveClass(/is-board/);
    await expect(page.getByTestId('toggle-board')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByTestId('toggle-board')).toContainText('칠판 모드 끝내기');
    await expect(page.locator('.class-side')).toBeHidden();
    await expect(page.getByTestId('open-guide')).toBeHidden();
    await expect(page.getByTestId('edit-total')).toBeHidden();
    await expect(page.getByTestId('toggle-board')).toBeFocused();

    // 칠판 모드 끝내기
    await page.getByTestId('toggle-board').click();
    await expect(page.locator('body')).not.toHaveClass(/board-mode/);
    await expect(page.locator('.class-side')).toBeVisible();
    await expect(page.getByTestId('toggle-board')).toHaveAttribute('aria-pressed', 'false');
    await expect(page.getByTestId('toggle-board')).toContainText('칠판 모드');
    await expect(page.getByTestId('toggle-board')).toBeFocused();

    // 편집 잠금
    await page.getByTestId('toggle-lock').click();
    await expect(page.locator('.class-page')).toHaveClass(/is-locked/);
    await expect(page.getByTestId('toggle-lock')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByTestId('toggle-lock')).toContainText('잠금 풀기');
    await expect(page.getByTestId('open-tally')).toBeHidden();
    await expect(page.getByTestId('reset-class')).toBeHidden();
    await expect(page.getByTestId('edit-total')).toBeHidden();
    await expect(page.getByTestId('relay-start')).toBeHidden();
    await expect(page.getByTestId('open-print-materials')).toBeVisible();
    await expect(page.locator('[data-lock-notice]')).toBeVisible();

    // 다른 화면에 갔다 와도 잠금 유지
    await page.getByRole('link', { name: '공부 캐릭터 카드 홈' }).click();
    await expect(page).toHaveURL(/#\/home$/);
    await page.goto('/#/class');
    await expect(page.locator('.class-page')).toHaveClass(/is-locked/);
    await page.getByTestId('toggle-lock').click();
    await expect(page.locator('.class-page')).not.toHaveClass(/is-locked/);
    await expect(page.getByTestId('open-tally')).toBeVisible();

    // 인쇄 자료 대화상자 + 인쇄 모드 캡처
    await page.getByTestId('open-print-materials').click();
    const printDialog = page.locator('.print-materials-modal');
    await expect(printDialog).toBeVisible();
    await expect(printDialog.locator('.print-material')).toHaveCount(4);

    await page.getByTestId('print-experiment-preset').selectOption({ label: '직접 입력' });
    await expect(page.getByTestId('print-experiment-custom')).toBeVisible();
    await page.getByTestId('print-experiment-custom').fill('수학 시작 전 1분 호흡하기');
    await expect(page.locator('.print-experiment-text')).toHaveText('수학 시작 전 1분 호흡하기');

    await page.evaluate(() => {
      const w = window as unknown as {
        __prints: { mode?: string; exp?: string | null }[];
        print: () => void;
      };
      w.__prints = [];
      w.print = () => {
        w.__prints.push({
          mode: document.body.dataset.printMode,
          exp: document.querySelector('.print-experiment-text')?.textContent ?? null,
        });
      };
    });

    await page.getByTestId('print-experiment').click();
    await expect(printDialog).toHaveCount(0);
    expect(
      await page.evaluate(
        () => (window as unknown as { __prints: { mode?: string; exp?: string }[] }).__prints[0],
      ),
    ).toEqual({ mode: 'experiment', exp: '수학 시작 전 1분 호흡하기' });
    // 인쇄가 끝나면 모드 지정이 해제된다.
    expect(await page.evaluate(() => document.body.dataset.printMode)).toBeUndefined();

    await page.getByTestId('open-print-materials').click();
    await expect(printDialog).toBeVisible();
    await page.getByTestId('print-poster').click();
    await expect(printDialog).toHaveCount(0);
    expect(
      await page.evaluate(() =>
        (window as unknown as { __prints: { mode?: string }[] }).__prints.map((p) => p.mode),
      ),
    ).toEqual(['experiment', 'poster']);
  });

  test('문항 읽어주기는 질문을 읽고, 다시 누르거나 다음 문항으로 가면 멈춘다', async ({ page }) => {
    await page.addInitScript(() => {
      const events: { type: string; text?: string; lang?: string }[] = [];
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
      const fakeSynth = {
        speaking: false,
        pending: false,
        speak(utterance: FakeUtterance) {
          events.push({ type: 'speak', text: utterance.text, lang: utterance.lang });
          this.speaking = true;
        },
        cancel() {
          events.push({ type: 'cancel' });
          this.speaking = false;
        },
      };
      Object.defineProperty(window, 'speechSynthesis', {
        value: fakeSynth,
        configurable: true,
      });
      Object.defineProperty(window, 'SpeechSynthesisUtterance', {
        value: FakeUtterance,
        configurable: true,
      });
    });

    await page.goto('/#/test');
    const speak = page.getByTestId('speak-question');
    await expect(speak).toBeVisible();
    // 첫 문항은 자동으로 한 번 읽어준다.
    await expect(speak).toContainText('읽기 중지');
    await expect(speak).toHaveAttribute('aria-pressed', 'true');
    const autoStart = await page.evaluate(
      () =>
        (window as unknown as { __speechEvents: { type: string; text?: string; lang?: string }[] })
          .__speechEvents,
    );
    expect(autoStart.at(-1)).toEqual({
      type: 'speak',
      text: '나는 아침에 일어나면 공부가 더 잘된다.',
      lang: 'ko-KR',
    });

    // 읽는 중에 다시 누르면 멈춘다.
    await speak.click();
    await expect(speak).toContainText('문항 읽어주기');
    await expect(speak).toHaveAttribute('aria-pressed', 'false');
    const afterStop = await page.evaluate(
      () =>
        (window as unknown as { __speechEvents: { type: string }[] }).__speechEvents.at(-1)?.type,
    );
    expect(afterStop).toBe('cancel');

    // 다시 누르면 같은 문항을 다시 읽고, 다음 문항으로 가면 새 문항을 자동으로 읽는다.
    await speak.click();
    await expect(speak).toContainText('읽기 중지');
    await page.getByTestId('option-0').click();
    await expect(page.getByTestId('progress-count')).toContainText('2 / 9');
    await expect(speak).toContainText('읽기 중지');
    await expect(speak).toHaveAttribute('aria-pressed', 'true');
    const afterNext = await page.evaluate(
      () =>
        (window as unknown as { __speechEvents: { type: string; text?: string; lang?: string }[] })
          .__speechEvents,
    );
    expect(afterNext.at(-1)).toEqual({
      type: 'speak',
      text: '나는 밤늦게까지 공부하는 게 더 편하다.',
      lang: 'ko-KR',
    });
  });

  test('결과 카드와 학급 인쇄 자료 4종은 각각 A4 한 장으로 인쇄된다', async ({ page }) => {
    test.setTimeout(60_000);
    await reachResult(page);
    expect(await pdfPageCount(page)).toBe(1);

    await page.goto('/#/class');
    await expect(page.getByTestId('open-print-materials')).toBeVisible();
    expect(await pdfPageCount(page), '분포 포스터').toBe(1);

    for (const mode of ['worksheet', 'experiment', 'family'] as const) {
      await page.evaluate((nextMode) => {
        document.body.dataset.printMode = nextMode;
      }, mode);
      expect(await pdfPageCount(page), `${mode} 인쇄`).toBe(1);
    }
    await page.evaluate(() => {
      delete document.body.dataset.printMode;
    });
  });

  test('주요 화면과 대화상자에 axe 자동 접근성 위반이 없다', async ({ page }) => {
    test.setTimeout(90_000);
    await page.goto('/');
    await expect(page.getByTestId('start-test')).toBeVisible();
    await expectNoAxeViolations(page, '홈');

    await page.getByTestId('start-test').click();
    await expect(page.getByTestId('progress-count')).toContainText('1 / 9');
    await expectNoAxeViolations(page, '문항');

    await answerAll(page, MIT_ANSWERS);
    await expect(page.getByTestId('character-card')).toBeVisible();
    await expectNoAxeViolations(page, '결과');

    await page.locator('#open-settings').click();
    await expect(page.locator('dialog.settings-modal[open]')).toBeVisible();
    await expectNoAxeViolations(page, '설정');
    await page.keyboard.press('Escape');
    await expect(page.locator('dialog.settings-modal[open]')).toHaveCount(0);

    await page.goto('/#/class');
    await expect(page.getByTestId('open-guide')).toBeVisible();
    await expectNoAxeViolations(page, '학급 분포');

    await page.getByTestId('open-guide').click();
    await expect(page.locator('.guide-modal')).toBeVisible();
    await expectNoAxeViolations(page, '수업 가이드');
    await page.locator('.guide-actions [data-action="close"]').click();
    await expect(page.locator('.guide-modal')).toHaveCount(0);

    await page.getByTestId('open-print-materials').click();
    await expect(page.locator('.print-materials-modal')).toBeVisible();
    await expectNoAxeViolations(page, '인쇄 자료');
    await page.keyboard.press('Escape');
    await expect(page.locator('.print-materials-modal')).toHaveCount(0);

    await page.goto('/#/experiments');
    await expect(page.locator('.experiments-title')).toBeVisible();
    await expectNoAxeViolations(page, '실험 노트');
  });
});
