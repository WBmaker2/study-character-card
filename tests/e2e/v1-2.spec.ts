import { readFile } from 'node:fs/promises';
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

test.describe('v1.2.0 — 진행 초안·쉬운 말·QR 전달·실험 노트·변화 그래프', () => {
  test('테스트 도중 새로고침하면 풀던 곳에서 이어서 하고, 처음부터 다시·완료 시 초안이 지워진다', async ({
    page,
  }) => {
    await page.goto('/#/test');
    await expect(page.getByTestId('progress-count')).toContainText('1 / 9');
    await page.getByTestId('option-3').click();
    await expect(page.getByTestId('progress-count')).toContainText('2 / 9');
    await page.getByTestId('option-1').click();
    await expect(page.getByTestId('progress-count')).toContainText('3 / 9');

    await page.reload();
    await expect(page.getByTestId('test-restore-bar')).toBeVisible();
    await expect(page.getByTestId('test-restore-bar')).toContainText('풀던 곳에서 이어서');
    await expect(page.getByTestId('progress-count')).toContainText('3 / 9');
    const draft = await page.evaluate(
      (ns) => JSON.parse(sessionStorage.getItem(`${ns}:testProgress`) ?? '{}'),
      NS,
    );
    expect(draft).toMatchObject({ index: 2, answers: { q1: 3, q2: 1 } });

    // 이전으로 돌아가면 골랐던 답이 그대로 남아 있다.
    await page.locator('#test-back').click();
    await expect(page.getByTestId('progress-count')).toContainText('2 / 9');
    await expect(page.locator('input[name="study-answer"]:checked')).toHaveValue('1');
    await page.locator('#test-back').click();
    await expect(page.getByTestId('progress-count')).toContainText('1 / 9');
    await expect(page.locator('input[name="study-answer"]:checked')).toHaveValue('3');

    // 처음부터 다시 → 답과 초안이 지워진다.
    await page.getByTestId('test-restart').click();
    await expect(page.getByTestId('progress-count')).toContainText('1 / 9');
    await expect(page.locator('input[name="study-answer"]:checked')).toHaveCount(0);
    await expect(page.getByTestId('test-restore-bar')).toHaveCount(0);
    expect(
      await page.evaluate((ns) => sessionStorage.getItem(`${ns}:testProgress`), NS),
    ).toBeNull();

    await answerAll(page, MIT_ANSWERS);
    await expect(page.getByTestId('card-code')).toHaveText('MIT');
    expect(
      await page.evaluate((ns) => sessionStorage.getItem(`${ns}:testProgress`), NS),
    ).toBeNull();

    // 그만하기로 나가면 초안을 지운다.
    await page.goto('/#/test');
    await page.getByTestId('option-2').click();
    await expect(page.getByTestId('progress-count')).toContainText('2 / 9');
    await page.reload();
    await expect(page.getByTestId('progress-count')).toContainText('2 / 9');
    await page.locator('#test-back').click();
    await expect(page.getByTestId('progress-count')).toContainText('1 / 9');
    await page.locator('#test-back').click();
    const confirm = page.locator('dialog.confirm-modal[open]');
    await expect(confirm).toContainText('풀던 답은 사라져요');
    await confirm.getByRole('button', { name: '그만하기' }).click();
    await expect(page).toHaveURL(/#\/home$/);
    expect(
      await page.evaluate((ns) => sessionStorage.getItem(`${ns}:testProgress`), NS),
    ).toBeNull();
  });

  test('쉬운 말 문항을 켜면 문항 읽기와 읽어주기가 쉬운 문장을 쓰고, 끄면 원래 문장으로 돌아온다', async ({
    page,
  }) => {
    await page.addInitScript(() => {
      const events: { text?: string }[] = [];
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
          cancel() {},
          speak(utterance: FakeUtterance) {
            events.push({ text: utterance.text });
          },
        },
        configurable: true,
      });
      Object.defineProperty(window, 'SpeechSynthesisUtterance', {
        value: FakeUtterance,
        configurable: true,
      });
    });

    await page.goto('/#/home');
    await page.locator('#open-settings').click();
    const settings = page.locator('dialog.settings-modal[open]');
    await expect(settings).toBeVisible();
    await settings.locator('label[for="setting-easy-read"] .switch-track').click();
    expect(
      await page.evaluate(
        (ns) => JSON.parse(localStorage.getItem(`${ns}:settings`) ?? '{}').easyRead,
        NS,
      ),
    ).toBe(true);
    await page.keyboard.press('Escape');
    await expect(settings).toHaveCount(0);

    await page.getByTestId('start-test').click();
    await expect(page.locator('.question-text')).toHaveText('아침에 일어나면 공부가 더 잘돼요.');
    await page.getByTestId('speak-question').click();
    const spoken = await page.evaluate(() =>
      (window as unknown as { __speechEvents: { text?: string }[] }).__speechEvents.at(-1),
    );
    expect(spoken?.text).toBe('아침에 일어나면 공부가 더 잘돼요.');

    // 끄고 다시 시작하면 원래 문장으로 보인다.
    await page.goto('/#/home');
    await page.locator('#open-settings').click();
    await settings.locator('label[for="setting-easy-read"] .switch-track').click();
    await page.keyboard.press('Escape');
    await page.getByTestId('start-test').click();
    await expect(page.locator('.question-text')).toHaveText(
      '나는 아침에 일어나면 공부가 더 잘된다.',
    );
  });

  test('QR로 옮기기: 링크·QR을 만들고 다른 기기에서 연 것처럼 같은 카드가 열린다', async ({
    page,
    context,
  }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await reachResult(page);
    await page.getByTestId('nickname-input').fill('민지');
    await page.locator('.theme-option:nth-child(2) .theme-option-body').click();
    await expect(page.getByTestId('character-card')).toHaveAttribute('data-theme', 'sunset');

    await page.getByTestId('share-qr').click();
    const dialog = page.locator('dialog.share-qr-modal[open]');
    await expect(dialog).toBeVisible();
    await expect(dialog.getByTestId('share-qr-box').locator('svg')).toBeVisible();
    const linkInput = dialog.getByTestId('share-link');
    const withNickname = await linkInput.inputValue();
    expect(withNickname).toContain('#/result?d=scc1.');
    await expect(dialog.getByTestId('share-include-nickname')).toBeChecked();

    // 별명을 빼면 링크가 바뀐다.
    await dialog.locator('label:has(#share-include-nickname)').click();
    await expect(dialog.getByTestId('share-include-nickname')).not.toBeChecked();
    await expect(linkInput).not.toHaveValue(withNickname);
    const withoutNickname = await linkInput.inputValue();
    expect(withoutNickname).toContain('#/result?d=scc1.');
    await dialog.locator('label:has(#share-include-nickname)').click();
    await expect(linkInput).toHaveValue(withNickname);

    await dialog.getByTestId('copy-share-link').click();
    await expect(page.locator('#toast')).toContainText('카드 링크를 복사했어요');
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(withNickname);
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);

    // 링크를 연 다른 기기에서는 저장된 결과 없이도 같은 카드가 보인다.
    await page.goto(withNickname);
    await expect(page.getByTestId('character-card')).toBeVisible();
    await expect(page.locator('.result-page')).toHaveAttribute('data-result-mode', 'shared');
    await expect(page.locator('.eyebrow-stamp')).toHaveText('전달받은 카드');
    await expect(page.getByTestId('card-code')).toHaveText('MIT');
    await expect(page.getByTestId('card-name')).toHaveText('아침 왁자지껄 러너');
    await expect(page.locator('[data-card-nickname]')).toHaveText('민지');
    await expect(page.getByTestId('character-card')).toHaveAttribute('data-theme', 'sunset');
    await expect(page.getByTestId('compare-panel')).toHaveCount(0);
    await expect(page.getByTestId('toggle-class')).toHaveCount(0);

    // 별명 없는 링크는 별명 없이 열린다.
    await page.goto(withoutNickname);
    await expect(page.getByTestId('character-card')).toBeVisible();
    await expect(page.locator('[data-card-nickname-line]')).toBeHidden();

    await page.goto('/#/result?d=scc1.broken');
    await expect(page.locator('#result-empty-title')).toHaveText('전달받은 카드를 읽을 수 없어요');
    await expect(page.getByRole('link', { name: '테스트 시작하기' })).toBeVisible();
  });

  test('실험 노트에서 캘린더(.ics) 파일을 내려받아 실험과 돌아보기 일정을 담는다', async ({
    page,
  }) => {
    await reachResult(page);
    await page.getByTestId('save-experiment').click();
    await page.getByTestId('open-experiment-note').click();
    await expect(page).toHaveURL(/#\/experiments$/);

    const downloadPromise = page.waitForEvent('download');
    await page.getByTestId('calendar-experiment').click();
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toMatch(/^study-character-review_\d{8}\.ics$/);
    const content = await readFile((await download.path()) as string, 'utf8');
    expect(content).toContain('BEGIN:VCALENDAR');
    expect(content).toContain('BEGIN:VEVENT');
    expect(content).toContain('SUMMARY:공부 캐릭터 카드 실험 돌아보기');
    expect(content.replace(/\r\n /g, '')).toContain(
      '실험: 가장 어려운 과목을 아침에 10분 먼저 시작해 보기',
    );
    expect(content.replace(/\r\n /g, '')).toContain('유형: 아침 왁자지껄 러너 (MIT)');
    expect(content).not.toContain('민지');
    await expect(page.locator('#toast')).toContainText('캘린더 파일을 내려받았어요');
  });

  test('지난 결과가 2개 이상이면 세 축 변화 그래프를 보여 준다', async ({ page }) => {
    await reachResult(page); // MIT
    await page.getByRole('link', { name: '공부 캐릭터 카드 홈' }).click();
    await page.getByTestId('open-past').click();
    const dialog = page.locator('dialog.past-modal[open]');
    await expect(dialog).toBeVisible();
    await expect(dialog.getByTestId('trend-panel')).toHaveCount(0);
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);

    await page.getByTestId('start-test').click();
    await answerAll(page, MPT_ANSWERS);
    await expect(page.getByTestId('card-code')).toHaveText('MPT');
    await page.getByRole('link', { name: '공부 캐릭터 카드 홈' }).click();
    await page.getByTestId('open-past').click();
    await expect(dialog.getByTestId('trend-panel')).toBeVisible();
    await expect(dialog.getByTestId('trend-morning')).toBeVisible();
    await expect(dialog.getByTestId('trend-planner')).toBeVisible();
    await expect(dialog.getByTestId('trend-together')).toBeVisible();
    await expect(dialog.getByTestId('trend-planner')).toContainText('계획');
    await expect(dialog.getByTestId('trend-planner')).toContainText('3점 → 6점');
    await expect(dialog.getByTestId('trend-planner')).toContainText('계획 쪽 6/9');
    await expect(dialog.getByTestId('trend-morning')).toContainText('6점 → 6점');
    const trendSvgs = dialog.locator('.trend-svg');
    await expect(trendSvgs).toHaveCount(3);
  });
});

test.describe('v1.2.0 — 학급 확장·시험 루틴·타이머·맞춤 문항', () => {
  test('시험 기간 루틴 카드: 유형 선택·체크·인쇄(PDF 1장), 결과 화면에서도 연결된다', async ({
    page,
  }) => {
    test.setTimeout(60_000);
    await reachResult(page);
    await page.getByTestId('open-exam-routine').click();
    await expect(page).toHaveURL(/#\/exam-routine\?type=MIT$/);
    await expect(page.locator('#exam-title')).toHaveText('시험 기간 루틴 카드');
    const card = page.getByTestId('exam-card');
    await expect(card).toHaveAttribute('data-type', 'MIT');
    await expect(card).toContainText('아침 왁자지껄 러너');
    await expect(card.locator('.exam-phase')).toHaveCount(3);
    await expect(card.locator('.exam-check-row')).toHaveCount(9);
    await expect(card).toContainText('시험 3일 전');
    await expect(card).toContainText('시험 하루 전');
    await expect(card).toContainText('시험 당일');

    // 유형 바꾸기 → 카드·인쇄 시트·주소가 함께 바뀐다.
    await page.locator('.exam-type-option', { hasText: '고요한 아침 설계자' }).click();
    await expect(card).toHaveAttribute('data-type', 'MPS');
    await expect(card).toContainText('고요한 아침 설계자');
    await expect(page).toHaveURL(/type=MPS$/);
    await expect(page.getByTestId('print-exam-routine')).toContainText('시험 3일 전');

    // 체크 표시
    const firstRow = card.locator('.exam-check-row').first();
    await firstRow.click();
    await expect(firstRow.locator('input')).toBeChecked();
    await firstRow.click();
    await expect(firstRow.locator('input')).not.toBeChecked();

    // 인쇄용 QR 이미지
    const qrLoaded = await page
      .getByTestId('print-exam-routine')
      .locator('img.app-qr-img')
      .evaluate(
        (img) => (img as HTMLImageElement).complete && (img as HTMLImageElement).naturalWidth > 0,
      );
    expect(qrLoaded).toBe(true);

    // 인쇄(PDF)는 A4 한 장
    await page.evaluate(() => {
      document.body.dataset.printMode = 'exam-routine';
    });
    expect(await pdfPageCount(page)).toBe(1);
    await page.evaluate(() => {
      delete document.body.dataset.printMode;
    });

    // 인쇄 버튼은 print를 호출하고 모드 지정을 해제한다.
    await page.evaluate(() => {
      const w = window as unknown as { __printModes: (string | undefined)[]; print: () => void };
      w.__printModes = [];
      w.print = () => {
        w.__printModes.push(document.body.dataset.printMode);
      };
    });
    await page.getByTestId('print-exam').click();
    expect(
      await page.evaluate(
        () => (window as unknown as { __printModes: (string | undefined)[] }).__printModes,
      ),
    ).toEqual(['exam-routine']);
    expect(await page.evaluate(() => document.body.dataset.printMode)).toBeUndefined();
  });

  test('학급: 예시 분포·되돌리기·스냅샷·백업/복원·환경 실험·인쇄물 QR·포스터 PDF 1장', async ({
    page,
  }) => {
    test.setTimeout(90_000);
    await page.goto('/#/class');
    await expect(page.getByTestId('participants-count')).toHaveText('0');

    // 예시 분포 → 되돌리기
    await page.getByTestId('load-sample').click();
    await expect(page.getByTestId('participants-count')).toHaveText('18');
    await expect(page.getByTestId('total-display')).toHaveText('18명');
    await expect(page.getByTestId('type-row-MPS')).toContainText('4명');
    await expect(page.getByTestId('type-row-MPS')).toContainText('(22%)');
    await expect(page.getByTestId('undo-class')).toBeEnabled();
    await page.getByTestId('undo-class').click();
    await expect(page.getByTestId('participants-count')).toHaveText('0');
    await expect(page.getByTestId('total-display')).toHaveText('미설정');
    await expect(page.getByTestId('undo-class')).toBeDisabled();

    // 예시 분포를 다시 불러오고 스냅샷 저장
    await page.getByTestId('load-sample').click();
    await expect(page.getByTestId('participants-count')).toHaveText('18');
    await page.getByTestId('snapshot-label').fill('3월 첫째 주');
    await page.getByTestId('save-snapshot').click();
    await expect(page.locator('[data-testid="snapshot-item"]')).toHaveCount(1);
    await expect(page.locator('[data-testid="snapshot-item"]')).toContainText('3월 첫째 주');
    await expect(page.locator('[data-testid="snapshot-item"]')).toContainText('18명');

    // 분포를 비운 뒤 스냅샷 불러오기(현재 분포가 비었으면 확인 없이 복원)
    await page.getByTestId('reset-class').click();
    const confirm = page.locator('dialog.confirm-modal[open]');
    await confirm.getByRole('button', { name: '모두 지우기' }).click();
    await expect(page.getByTestId('participants-count')).toHaveText('0');
    await page.getByTestId('snapshot-load').click();
    await expect(page.getByTestId('participants-count')).toHaveText('18');
    await expect(page.locator('#toast')).toContainText('스냅샷을 불러왔어요');

    // 현재 분포가 있을 때 다른 스냅샷을 불러오면 확인을 거친다.
    await page.getByTestId('snapshot-label').fill('3월 둘째 주');
    await page.getByTestId('save-snapshot').click();
    await expect(page.locator('[data-testid="snapshot-item"]')).toHaveCount(2);
    await page
      .locator('[data-testid="snapshot-item"]', { hasText: '3월 첫째 주' })
      .getByTestId('snapshot-load')
      .click();
    await expect(confirm).toContainText('스냅샷으로 분포를 바꿀까요?');
    await confirm.getByRole('button', { name: '불러오기' }).click();
    await expect(page.getByTestId('participants-count')).toHaveText('18');

    // 스냅샷 삭제(확인)
    await page
      .locator('[data-testid="snapshot-item"]', { hasText: '3월 둘째 주' })
      .getByTestId('snapshot-delete')
      .click();
    await expect(confirm).toContainText('스냅샷을 삭제할까요?');
    await confirm.getByRole('button', { name: '삭제' }).click();
    await expect(page.locator('[data-testid="snapshot-item"]')).toHaveCount(1);

    // 백업 저장 → 초기화 → 백업 파일 불러오기
    const downloadPromise = page.waitForEvent('download');
    await page.getByTestId('export-class-backup').click();
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toMatch(/^study-character-class-backup_\d{8}\.json$/);
    const backupPath = (await download.path()) as string;
    const backupJson = JSON.parse(await readFile(backupPath, 'utf8')) as {
      app: string;
      classCounts: { counts: { MPS: number } };
      snapshots: unknown[];
    };
    expect(backupJson.app).toBe('study-character-card');
    expect(backupJson.classCounts.counts.MPS).toBe(4);
    expect(backupJson.snapshots).toHaveLength(1);

    await page.getByTestId('reset-class').click();
    await confirm.getByRole('button', { name: '모두 지우기' }).click();
    await expect(page.getByTestId('participants-count')).toHaveText('0');
    await page.getByTestId('class-backup-input').setInputFiles(backupPath);
    await expect(confirm).toContainText('백업 파일로 분포를 불러올까요?');
    await expect(confirm).toContainText('참여 18명');
    await confirm.getByRole('button', { name: '불러오기' }).click();
    await expect(page.getByTestId('participants-count')).toHaveText('18');
    await expect(page.locator('[data-testid="snapshot-item"]')).toHaveCount(1);
    await expect(page.locator('#toast')).toContainText('백업 파일에서 학급 분포를 불러왔어요');

    // 환경 실험 정하기 → 홈에 표시 → 미루기 → 해냄
    await page.getByTestId('class-exp-preset').selectOption({ label: '조용한 10분 시간 갖기' });
    await page.getByTestId('class-exp-set').click();
    await expect(page.getByTestId('class-exp-text')).toHaveText('조용한 10분 시간 갖기');
    await expect(page.getByTestId('class-exp-card')).toContainText('D-7');
    expect(
      await page.evaluate((ns) => {
        const raw = localStorage.getItem(`${ns}:classExperiment`);
        return raw ? (JSON.parse(raw) as { text: string }).text : null;
      }, NS),
    ).toBe('조용한 10분 시간 갖기');

    await page.getByRole('link', { name: '공부 캐릭터 카드 홈' }).click();
    await expect(page).toHaveURL(/#\/home$/);
    await expect(page.getByTestId('home-class-experiment')).toContainText('조용한 10분 시간 갖기');
    await expect(page.getByTestId('home-class-experiment')).toContainText('D-7');
    await page.getByRole('link', { name: '우리 반 분포', exact: true }).click();
    await expect(page).toHaveURL(/#\/class$/);

    await page.getByTestId('class-exp-reflection').fill('매일 해볼래요');
    await page.getByTestId('class-exp-reschedule').click();
    await expect(page.getByTestId('class-exp-card')).toContainText('D-7');
    await page.getByTestId('class-exp-reflection').fill('조용한 10분이 좋았어요');
    await page.getByTestId('class-exp-complete').click();
    await expect(page.getByTestId('class-exp-card')).toHaveAttribute('data-status', 'done');
    await expect(page.getByTestId('class-exp-card')).toContainText('해냄');
    await expect(page.getByTestId('class-exp-card')).toContainText('조용한 10분이 좋았어요');
    await expect(page.getByTestId('class-exp-new')).toBeVisible();

    // 홈에는 진행 중인 환경 실험만 보인다.
    await page.getByRole('link', { name: '공부 캐릭터 카드 홈' }).click();
    await expect(page.getByTestId('home-class-experiment')).toHaveCount(0);
    await page.getByRole('link', { name: '우리 반 분포', exact: true }).click();
    await expect(page).toHaveURL(/#\/class$/);
    await page.getByTestId('class-exp-new').click();
    await page.getByTestId('class-exp-preset').selectOption('custom');
    await page.getByTestId('class-exp-custom').fill('수업 시작 전 1분 호흡하기');
    await page.getByTestId('class-exp-set').click();
    await expect(page.getByTestId('class-exp-text')).toHaveText('수업 시작 전 1분 호흡하기');

    // 인쇄 전용 시트의 앱 QR(활동지·환경 실험 카드·가정 안내문)
    const sheetQrLoaded = await page.evaluate(() =>
      Array.from(document.querySelectorAll<HTMLImageElement>('.print-sheet img.app-qr-img')).map(
        (img) => img.getAttribute('src'),
      ),
    );
    expect(sheetQrLoaded.length).toBeGreaterThanOrEqual(3);
    for (const src of sheetQrLoaded) expect(src).toContain('app-qr.svg');
    const posterQrLoaded = await page
      .getByTestId('poster-qr-row')
      .locator('img.app-qr-img')
      .evaluate(
        (img) => (img as HTMLImageElement).complete && (img as HTMLImageElement).naturalWidth > 0,
      );
    expect(posterQrLoaded).toBe(true);

    // 포스터(기본 인쇄)도 QR 줄이 들어가고 A4 한 장
    expect(await pdfPageCount(page), '분포 포스터').toBe(1);
  });

  test('수업 가이드에서 수업 타이머를 열어 단계 이동·일시정지·자동 진행을 쓴다', async ({
    page,
  }) => {
    test.setTimeout(60_000);
    await page.clock.install();
    await page.goto('/#/class');
    await page.getByTestId('open-guide').click();
    const guide = page.locator('.guide-modal');
    await expect(guide).toBeVisible();
    await guide.getByTestId('timer-flow-short').click();
    await expect(guide).toHaveCount(0);
    const timer = page.locator('dialog.timer-modal[open]');
    await expect(timer).toBeVisible();
    await expect(timer).toContainText('20~30분 수업 · 1 / 4 단계 · 전체 25분');
    await expect(timer.getByTestId('timer-step-title')).toHaveText('테스트하기');
    await expect(timer.getByTestId('timer-clock')).toHaveText('05:00');

    // 다음 단계
    await timer.getByTestId('timer-next').click();
    await expect(timer.getByTestId('timer-step-title')).toHaveText('짝과 카드 소개');
    await expect(timer.getByTestId('timer-clock')).toHaveText('05:00');

    // 일시정지 → 계속
    await timer.getByTestId('timer-toggle').click();
    await expect(timer.getByTestId('timer-toggle')).toContainText('계속');
    await expect(timer.getByTestId('timer-toggle')).toHaveAttribute('aria-pressed', 'true');
    await page.clock.fastForward(60_000);
    await expect(timer.getByTestId('timer-clock')).toHaveText('05:00');
    await timer.getByTestId('timer-toggle').click();
    await expect(timer.getByTestId('timer-toggle')).toContainText('일시정지');

    // 시간이 흐르면 남은 시간이 줄고, 0이 되면 다음 단계로 자동 이동한다.
    await page.clock.fastForward(65_000);
    await expect(timer.getByTestId('timer-clock')).toHaveText('03:55');
    await page.clock.fastForward(236_000);
    await expect(timer.getByTestId('timer-step-title')).toHaveText('분포 보기 · 토론');
    await expect(timer.getByTestId('timer-clock')).toHaveText('10:00');
    await expect(timer).toContainText('3 / 4 단계');

    // 40분 흐름으로 바꾸면 처음부터 시작한다.
    await timer.getByTestId('timer-flow-full').check({ force: true });
    await expect(timer.getByTestId('timer-step-title')).toHaveText('테스트하기');
    await expect(timer).toContainText('40분 수업 · 1 / 5 단계 · 전체 40분');
    await expect(timer.getByTestId('timer-clock')).toHaveText('05:00');

    // 닫으면 타이머가 정리된다.
    await timer.locator('.icon-close-btn').click();
    await expect(timer).toHaveCount(0);
    await page.clock.fastForward(10_000);
  });

  test('학급 맞춤 문항: JSON 내려받기·검증 실패 안내·적용·기본 복원', async ({ page }) => {
    test.setTimeout(60_000);
    await page.goto('/#/class');
    await page.getByTestId('open-content-editor').click();
    const dialog = page.locator('dialog.content-editor-modal[open]');
    await expect(dialog).toBeVisible();
    await expect(dialog.getByTestId('content-editor-status')).toContainText('기본 콘텐츠 사용 중');
    await expect(dialog.getByTestId('restore-default-content')).toBeHidden();

    // 현재 콘텐츠 JSON 내려받기
    const downloadPromise = page.waitForEvent('download');
    await dialog.getByTestId('download-content-template').click();
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toBe('study-character-content.json');
    const template = JSON.parse(await readFile((await download.path()) as string, 'utf8')) as {
      questions: { id: string; text: string; easyText: string }[];
    };
    expect(template.questions).toHaveLength(9);
    expect(template.questions[0].text).toBe('나는 아침에 일어나면 공부가 더 잘된다.');

    // 잘못된 JSON(문항 8개)은 적용하지 않는다.
    const broken = JSON.parse(JSON.stringify(template)) as typeof template;
    broken.questions.pop();
    await dialog.getByTestId('content-file-input').setInputFiles({
      name: 'broken.json',
      mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify(broken), 'utf8'),
    });
    await expect(dialog.getByTestId('content-editor-result')).toHaveAttribute('data-tone', 'error');
    await expect(dialog.getByTestId('content-editor-result')).toContainText('적용하지 못했어요');
    await expect(dialog.getByTestId('content-editor-result')).toContainText('9개');

    // 문항 문구를 바꾼 JSON은 검증을 통과해 적용된다.
    const custom = JSON.parse(JSON.stringify(template)) as typeof template;
    custom.questions[0].text = '나는 아침에 눈을 뜨면 공부가 더 잘된다.';
    await dialog.getByTestId('content-file-input').setInputFiles({
      name: 'custom.json',
      mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify(custom), 'utf8'),
    });
    await expect(dialog.getByTestId('content-editor-result')).toHaveAttribute('data-tone', 'ok');
    await expect(dialog.getByTestId('content-editor-result')).toContainText('검증 통과');
    const confirm = page.locator('dialog.confirm-modal[open]');
    await expect(confirm).toContainText('학급 맞춤 문항으로 적용할까요?');
    const applied = page.waitForEvent('load');
    await confirm.getByRole('button', { name: '적용하기' }).click();
    await applied;

    // 새로고침 후 테스트 문항에 반영된다.
    await page.goto('/#/test');
    await expect(page.locator('.question-text')).toHaveText(
      '나는 아침에 눈을 뜨면 공부가 더 잘된다.',
    );

    // 되돌리기
    await page.goto('/#/class');
    await page.getByTestId('open-content-editor').click();
    const dialog2 = page.locator('dialog.content-editor-modal[open]');
    await expect(dialog2.getByTestId('content-editor-status')).toContainText(
      '학급 맞춤 콘텐츠 사용 중',
    );
    await dialog2.getByTestId('restore-default-content').click();
    await expect(confirm).toContainText('기본 콘텐츠로 되돌릴까요?');
    const restored = page.waitForEvent('load');
    await confirm.getByRole('button', { name: '기본으로 되돌리기' }).click();
    await restored;
    await page.goto('/#/test');
    await expect(page.locator('.question-text')).toHaveText(
      '나는 아침에 일어나면 공부가 더 잘된다.',
    );
  });

  test('실시간 방 미설정 빌드: 학급 패널은 한 기기 집계 안내만, 참여 화면은 코드·안내를 보여 준다', async ({
    page,
  }) => {
    await page.goto('/#/class');
    const livePanel = page.getByTestId('live-panel');
    await expect(livePanel.getByTestId('live-unavailable')).toContainText(
      '한 기기 집계로 동작해요',
    );
    await expect(livePanel.getByTestId('open-live-room')).toHaveCount(0);

    await page.goto('/#/join?code=ABC234');
    await expect(page.getByTestId('join-code')).toHaveText('ABC234');
    await expect(page.getByTestId('join-start-test')).toBeVisible();
    await expect(page.locator('.join-note')).toContainText('실시간 방 연결이 설정되지 않은 빌드');
    expect(await page.evaluate((ns) => sessionStorage.getItem(`${ns}:liveJoinCode`), NS)).toBe(
      'ABC234',
    );

    // 참여 코드를 저장한 탭에서 결과를 마치면 실시간 보내기 영역은 숨겨진다.
    await page.getByTestId('join-start-test').click();
    await answerAll(page, MIT_ANSWERS);
    await expect(page.locator('[data-live-submit-area]')).toBeHidden();

    await page.goto('/#/join?code=bad');
    await expect(page.locator('#join-empty-title')).toHaveText('참여 코드를 확인해 주세요');
  });

  test('v1.2 신규 화면·대화상자에 axe 자동 접근성 위반이 없다', async ({ page }) => {
    test.setTimeout(90_000);
    await page.goto('/#/exam-routine');
    await expect(page.getByTestId('exam-card')).toBeVisible();
    await expectNoAxeViolations(page, '시험 기간 루틴');

    await page.goto('/#/join?code=ABC234');
    await expect(page.getByTestId('join-code')).toBeVisible();
    await expectNoAxeViolations(page, '실시간 참여');

    await page.goto('/#/class');
    await page.getByTestId('open-content-editor').click();
    await expect(page.locator('dialog.content-editor-modal[open]')).toBeVisible();
    await expectNoAxeViolations(page, '학급 맞춤 문항');
    await page.keyboard.press('Escape');
    await page.getByTestId('open-guide').click();
    await page.locator('.guide-modal').getByTestId('timer-flow-short').click();
    await expect(page.locator('dialog.timer-modal[open]')).toBeVisible();
    await expectNoAxeViolations(page, '수업 타이머');
    await page.keyboard.press('Escape');
    await expect(page.locator('dialog.timer-modal[open]')).toHaveCount(0);

    await page.goto('/#/class');
    await expect(page.getByTestId('live-panel')).toBeVisible();
    await expect(page.getByTestId('snapshot-panel')).toBeVisible();
    await expectNoAxeViolations(page, '학급 분포(확장 패널)');
    await page.getByTestId('load-sample').click();
    await expect(page.getByTestId('participants-count')).toHaveText('18');
    await expectNoAxeViolations(page, '학급 분포(예시)');

    await reachResult(page);
    await page.getByTestId('share-qr').click();
    await expect(page.locator('dialog.share-qr-modal[open]')).toBeVisible();
    await expectNoAxeViolations(page, 'QR로 옮기기');
  });
});
