import { store } from '../app/store';
import { contentPack, isUsingCustomContent, validateContentPack } from '../domain/content';
import { getLocale, t } from '../i18n';
import { openConfirmDialog } from './dialogs';
import { announce, escapeHtml, query } from './dom';
import { icon } from './icons';
import { downloadTextFile } from './share';
import { toast } from './toast';

const CONTENT_TEMPLATE_FILE = 'study-character-content.json';

function statusHtml(): string {
  return isUsingCustomContent()
    ? t(
        `<strong>학급 맞춤 콘텐츠 사용 중</strong> · 이 기기에만 저장됨 (콘텐츠 버전 ${contentPack.version})`,
        `<strong>Using custom class content</strong> · saved only on this device (content version ${contentPack.version})`,
      )
    : t(
        `<strong>기본 콘텐츠 사용 중</strong> · 콘텐츠 버전 ${contentPack.version}`,
        `<strong>Using default content</strong> · content version ${contentPack.version}`,
      );
}

/**
 * 교사용 문항 편집(로컬) 대화상자.
 * 현재 콘텐츠 JSON을 내려받아 문구를 고친 뒤, 검증을 통과한 JSON만 이 기기에 적용한다.
 * 서버·공유 기능은 없고, 적용 시 화면을 새로 불러온다.
 */
export function openContentEditorDialog(): void {
  if (document.querySelector('dialog.content-editor-modal[open]')) return;

  const dialog = document.createElement('dialog');
  dialog.className = 'modal content-editor-modal';
  dialog.setAttribute('aria-labelledby', 'content-editor-title');

  dialog.innerHTML = `<div class="modal-card content-editor-card">
    <div class="modal-head">
      <div>
        <p class="modal-kicker">${t('교사용 · 이 기기에만 저장', 'For teachers · saved only on this device')}</p>
        <h2 class="modal-title" id="content-editor-title">${t('학급 맞춤 문항(JSON)', 'Custom class questions (JSON)')}</h2>
      </div>
      <button type="button" class="icon-close-btn" data-action="close" aria-label="${t('학급 맞춤 문항 닫기', 'Close custom class questions')}">${icon('x')}</button>
    </div>
    <p class="modal-message">${t('현재 콘텐츠를 JSON으로 내려받아 문항·유형 문구를 학급에 맞게 고친 뒤 다시 불러올 수 있어요. 검증 규칙을 통과한 콘텐츠만 적용되고, 이 기기에만 저장돼요. 서버로 보내거나 다른 사람과 공유하지 않아요.', 'Download the current content as JSON, edit the question and type wording for your class, then load it back. Only content that passes the validation rules is applied, and it is saved only on this device. It is not sent to a server or shared with others.')}</p>
    <p class="content-editor-status" data-testid="content-editor-status">${statusHtml()}</p>

    <div class="content-editor-actions">
      <button type="button" class="btn btn-secondary btn-block" id="download-content-template" data-testid="download-content-template">${icon('download')}<span>${t('현재 콘텐츠 JSON 내려받기', 'Download current content JSON')}</span></button>
      <button type="button" class="btn btn-secondary btn-block" id="import-content-btn" data-testid="import-content-btn">${icon('upload')}<span>${t('편집한 JSON 불러오기', 'Load edited JSON')}</span></button>
      <input type="file" id="content-file-input" data-testid="content-file-input" accept=".json,application/json" hidden />
      <button type="button" class="btn btn-danger-ghost btn-block" id="restore-default-content" data-testid="restore-default-content" ${isUsingCustomContent() ? '' : 'hidden'}>${icon('refresh')}<span>${t('기본 콘텐츠로 되돌리기', 'Restore default content')}</span></button>
    </div>

    <div class="content-editor-result" data-testid="content-editor-result" role="status" hidden></div>

    <div class="content-editor-notes">
      <h3 class="content-editor-notes-title">${icon('info')}<span>${t('편집할 때 지켜 주세요', 'Keep in mind when editing')}</span></h3>
      <ul>
        <li>${t('문항 9개(축별 정문항 2·역문항 1), 유형 8개와 세 축 코드 같은 구조는 그대로 두고 문구를 바꾸는 걸 권장해요.', 'Keep the structure of 9 questions (2 positive and 1 reverse per axis), 8 types, and the three axis codes, and change only the wording.')}</li>
        <li>${t('문항·유형 문구는 길이·문장 수·맺음말·금칙어(비하·성별 고정관념·진단 표현) 검사를 통과해야 해요.', 'Question and type wording must pass length, sentence-count, sentence-ending, and banned-word checks (put-downs, gender stereotypes, and diagnosis terms).')}</li>
        <li>${t('쉬운 말 문항(easyText)은 원문과 다른 더 쉬운 평서문이어야 해요.', 'Easy-read questions (easyText) must be a different, simpler declarative sentence from the original.')}</li>
        <li>${t('결과는 재미로 보는 공부 습관 힌트이며, 학생의 성적·행동 평가·상담 기록에 쓰지 않아요.', 'Results are playful study-habit hints and are not for grades, behavior assessments, or counseling records.')}</li>
        <li>${t('구조(축·유형 코드)를 바꾸면 예전 결과가 ‘이전 버전’으로 보이거나 유형이 맞지 않을 수 있어요.', 'Changing the structure (axes or type codes) may make old results appear as an “old version” or map to the wrong type.')}</li>
      </ul>
    </div>

    <div class="modal-actions">
      <button type="button" class="btn btn-primary" data-action="close">${t('닫기', 'Close')}</button>
    </div>
  </div>`;

  document.body.appendChild(dialog);

  const resultEl = query<HTMLElement>(dialog, '[data-testid="content-editor-result"]');
  const fileInput = query<HTMLInputElement>(dialog, '#content-file-input');
  const restoreBtn = query<HTMLButtonElement>(dialog, '#restore-default-content');

  const showMessage = (tone: 'ok' | 'error', text: string, list: string[] = []) => {
    resultEl.hidden = false;
    resultEl.dataset.tone = tone;
    const heading =
      tone === 'ok'
        ? t('검증 통과', 'Validation passed')
        : t('적용하지 못했어요', 'Could not apply');
    const items = list.length
      ? `<ul>${list.map((item) => `<li>${escapeHtml(item)}</li>`).join('')}</ul>`
      : '';
    resultEl.innerHTML = `<p class="content-editor-result-title">${escapeHtml(heading)}</p><p>${escapeHtml(text)}</p>${items}`;
  };

  const close = () => dialog.close();

  dialog.addEventListener('click', (event) => {
    const target = event.target;
    if (target === dialog) {
      close();
      return;
    }
    if (!(target instanceof Element)) return;
    if (target.closest('[data-action="close"]')) {
      close();
      return;
    }
    if (target.closest('#download-content-template')) {
      downloadTextFile(
        `${JSON.stringify(contentPack, null, 2)}\n`,
        CONTENT_TEMPLATE_FILE,
        'application/json;charset=utf-8',
      );
      toast(
        t('현재 콘텐츠 JSON을 내려받았어요.', 'Downloaded the current content JSON.'),
        'success',
      );
      announce(
        t('현재 콘텐츠 JSON 파일을 내려받았어요.', 'Downloaded the current content JSON file.'),
      );
      return;
    }
    if (target.closest('#import-content-btn')) {
      fileInput.click();
    }
  });

  fileInput.addEventListener('change', async () => {
    const file = fileInput.files?.[0];
    fileInput.value = '';
    if (!file) return;
    let raw: string;
    try {
      raw = await file.text();
    } catch {
      showMessage(
        'error',
        t(
          '파일을 읽지 못했어요. 다시 선택해 주세요.',
          'Could not read the file. Please choose it again.',
        ),
      );
      return;
    }
    let parsed: unknown;
    try {
      parsed = JSON.parse(raw);
    } catch {
      showMessage(
        'error',
        t(
          'JSON 파일을 읽지 못했어요. 파일이 잘리지 않았는지 확인해 주세요.',
          'Could not read the JSON file. Check that the file was not cut off.',
        ),
      );
      toast(t('JSON 파일을 읽지 못했어요.', 'Could not read the JSON file.'), 'error');
      return;
    }

    const errors = validateContentPack(parsed, getLocale());
    if (errors.length > 0) {
      const visible = errors.slice(0, 6);
      const rest = errors.length - visible.length;
      if (rest > 0) visible.push(t(`그 외 ${rest}건의 문제가 있어요.`, `${rest} more issue(s).`));
      showMessage(
        'error',
        t(
          `검증 규칙 ${errors.length}건을 어겨 적용하지 않았어요. 아래 내용을 고친 뒤 다시 불러와 주세요.`,
          `Not applied because ${errors.length} validation rule(s) were broken. Fix the items below and load it again.`,
        ),
        visible,
      );
      toast(t('콘텐츠 검증을 통과하지 못했어요.', 'The content did not pass validation.'), 'error');
      announce(
        t(
          `콘텐츠 검증 실패 ${errors.length}건. 적용하지 않았어요.`,
          `Content validation failed with ${errors.length} issue(s). Not applied.`,
        ),
      );
      return;
    }

    showMessage(
      'ok',
      t(
        '문항 9개 · 유형 8개 · 검증 규칙을 모두 통과했어요.',
        'Passed all validation rules: 9 questions and 8 types.',
      ),
    );
    const confirmed = await openConfirmDialog({
      title: t('학급 맞춤 문항으로 적용할까요?', 'Apply as custom class questions?'),
      message: t(
        '검증을 통과한 콘텐츠를 이 기기에만 저장하고 테스트·결과 카드·시험 루틴에 반영해요.',
        'Save this validated content only on this device and use it in the test, result card, and exam routine.',
      ),
      detail: t(
        '적용하면 화면을 새로 불러와요. 지난 결과·실험 노트·학급 분포는 그대로 남아요.',
        'The page will reload after applying. Past results, experiment note, and class distribution stay as they are.',
      ),
      confirmLabel: t('적용하기', 'Apply'),
      cancelLabel: t('취소', 'Cancel'),
      iconName: 'book',
    });
    if (!confirmed) return;
    const outcome = store.applyCustomContent(parsed);
    if (!outcome.ok) {
      showMessage(
        'error',
        t('콘텐츠를 저장하지 못했어요.', 'Could not save the content.'),
        outcome.errors.slice(0, 6),
      );
      toast(t('콘텐츠를 적용하지 못했어요.', 'Could not apply the content.'), 'error');
      return;
    }
    close();
    toast(
      t(
        '학급 맞춤 문항을 적용했어요. 화면을 새로 불러와요.',
        'Applied custom class questions. Reloading the page.',
      ),
      'success',
    );
    window.location.reload();
  });

  restoreBtn.addEventListener('click', async () => {
    const confirmed = await openConfirmDialog({
      title: t('기본 콘텐츠로 되돌릴까요?', 'Restore default content?'),
      message: t(
        '이 기기에 저장한 학급 맞춤 문항을 지우고 앱에 들어 있는 기본 문항·유형 문구로 돌아가요.',
        'Delete the custom class questions saved on this device and return to the built-in questions and type wording.',
      ),
      detail: t(
        '지난 결과·실험 노트·학급 분포는 그대로 남아요. 되돌리면 화면을 새로 불러와요.',
        'Past results, experiment note, and class distribution stay as they are. The page will reload after restoring.',
      ),
      confirmLabel: t('기본으로 되돌리기', 'Restore default'),
      cancelLabel: t('취소', 'Cancel'),
      tone: 'danger',
      iconName: 'refresh',
    });
    if (!confirmed) return;
    store.clearCustomContent();
    close();
    toast(
      t(
        '기본 콘텐츠로 되돌렸어요. 화면을 새로 불러와요.',
        'Restored default content. Reloading the page.',
      ),
      'success',
    );
    window.location.reload();
  });

  dialog.addEventListener('close', () => dialog.remove());

  dialog.showModal();
  dialog.querySelector<HTMLButtonElement>('.icon-close-btn')?.focus();
}
