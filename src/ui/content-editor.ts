import { store } from '../app/store';
import { contentPack, isUsingCustomContent, validateContentPack } from '../domain/content';
import { openConfirmDialog } from './dialogs';
import { announce, escapeHtml, query } from './dom';
import { icon } from './icons';
import { downloadTextFile } from './share';
import { toast } from './toast';

const CONTENT_TEMPLATE_FILE = 'study-character-content.json';

function statusHtml(): string {
  return isUsingCustomContent()
    ? `<strong>학급 맞춤 콘텐츠 사용 중</strong> · 이 기기에만 저장됨 (콘텐츠 버전 ${contentPack.version})`
    : `<strong>기본 콘텐츠 사용 중</strong> · 콘텐츠 버전 ${contentPack.version}`;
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
        <p class="modal-kicker">교사용 · 이 기기에만 저장</p>
        <h2 class="modal-title" id="content-editor-title">학급 맞춤 문항(JSON)</h2>
      </div>
      <button type="button" class="icon-close-btn" data-action="close" aria-label="학급 맞춤 문항 닫기">${icon('x')}</button>
    </div>
    <p class="modal-message">현재 콘텐츠를 JSON으로 내려받아 문항·유형 문구를 학급에 맞게 고친 뒤 다시 불러올 수 있어요. 검증 규칙을 통과한 콘텐츠만 적용되고, 이 기기에만 저장돼요. 서버로 보내거나 다른 사람과 공유하지 않아요.</p>
    <p class="content-editor-status" data-testid="content-editor-status">${statusHtml()}</p>

    <div class="content-editor-actions">
      <button type="button" class="btn btn-secondary btn-block" id="download-content-template" data-testid="download-content-template">${icon('download')}<span>현재 콘텐츠 JSON 내려받기</span></button>
      <button type="button" class="btn btn-secondary btn-block" id="import-content-btn" data-testid="import-content-btn">${icon('upload')}<span>편집한 JSON 불러오기</span></button>
      <input type="file" id="content-file-input" data-testid="content-file-input" accept=".json,application/json" hidden />
      <button type="button" class="btn btn-danger-ghost btn-block" id="restore-default-content" data-testid="restore-default-content" ${isUsingCustomContent() ? '' : 'hidden'}>${icon('refresh')}<span>기본 콘텐츠로 되돌리기</span></button>
    </div>

    <div class="content-editor-result" data-testid="content-editor-result" role="status" hidden></div>

    <div class="content-editor-notes">
      <h3 class="content-editor-notes-title">${icon('info')}<span>편집할 때 지켜 주세요</span></h3>
      <ul>
        <li>문항 9개(축별 정문항 2·역문항 1), 유형 8개와 세 축 코드 같은 구조는 그대로 두고 문구를 바꾸는 걸 권장해요.</li>
        <li>문항·유형 문구는 길이·문장 수·맺음말·금칙어(비하·성별 고정관념·진단 표현) 검사를 통과해야 해요.</li>
        <li>쉬운 말 문항(easyText)은 원문과 다른 더 쉬운 평서문이어야 해요.</li>
        <li>결과는 재미로 보는 공부 습관 힌트이며, 학생의 성적·행동 평가·상담 기록에 쓰지 않아요.</li>
        <li>구조(축·유형 코드)를 바꾸면 예전 결과가 ‘이전 버전’으로 보이거나 유형이 맞지 않을 수 있어요.</li>
      </ul>
    </div>

    <div class="modal-actions">
      <button type="button" class="btn btn-primary" data-action="close">닫기</button>
    </div>
  </div>`;

  document.body.appendChild(dialog);

  const resultEl = query<HTMLElement>(dialog, '[data-testid="content-editor-result"]');
  const fileInput = query<HTMLInputElement>(dialog, '#content-file-input');
  const restoreBtn = query<HTMLButtonElement>(dialog, '#restore-default-content');

  const showMessage = (tone: 'ok' | 'error', text: string, list: string[] = []) => {
    resultEl.hidden = false;
    resultEl.dataset.tone = tone;
    const heading = tone === 'ok' ? '검증 통과' : '적용하지 못했어요';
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
      toast('현재 콘텐츠 JSON을 내려받았어요.', 'success');
      announce('현재 콘텐츠 JSON 파일을 내려받았어요.');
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
      showMessage('error', '파일을 읽지 못했어요. 다시 선택해 주세요.');
      return;
    }
    let parsed: unknown;
    try {
      parsed = JSON.parse(raw);
    } catch {
      showMessage('error', 'JSON 파일을 읽지 못했어요. 파일이 잘리지 않았는지 확인해 주세요.');
      toast('JSON 파일을 읽지 못했어요.', 'error');
      return;
    }

    const errors = validateContentPack(parsed);
    if (errors.length > 0) {
      const visible = errors.slice(0, 6);
      const rest = errors.length - visible.length;
      if (rest > 0) visible.push(`그 외 ${rest}건의 문제가 있어요.`);
      showMessage(
        'error',
        `검증 규칙 ${errors.length}건을 어겨 적용하지 않았어요. 아래 내용을 고친 뒤 다시 불러와 주세요.`,
        visible,
      );
      toast('콘텐츠 검증을 통과하지 못했어요.', 'error');
      announce(`콘텐츠 검증 실패 ${errors.length}건. 적용하지 않았어요.`);
      return;
    }

    showMessage('ok', '문항 9개 · 유형 8개 · 검증 규칙을 모두 통과했어요.');
    const confirmed = await openConfirmDialog({
      title: '학급 맞춤 문항으로 적용할까요?',
      message: '검증을 통과한 콘텐츠를 이 기기에만 저장하고 테스트·결과 카드·시험 루틴에 반영해요.',
      detail: '적용하면 화면을 새로 불러와요. 지난 결과·실험 노트·학급 분포는 그대로 남아요.',
      confirmLabel: '적용하기',
      cancelLabel: '취소',
      iconName: 'book',
    });
    if (!confirmed) return;
    const outcome = store.applyCustomContent(parsed);
    if (!outcome.ok) {
      showMessage('error', '콘텐츠를 저장하지 못했어요.', outcome.errors.slice(0, 6));
      toast('콘텐츠를 적용하지 못했어요.', 'error');
      return;
    }
    close();
    toast('학급 맞춤 문항을 적용했어요. 화면을 새로 불러와요.', 'success');
    window.location.reload();
  });

  restoreBtn.addEventListener('click', async () => {
    const confirmed = await openConfirmDialog({
      title: '기본 콘텐츠로 되돌릴까요?',
      message:
        '이 기기에 저장한 학급 맞춤 문항을 지우고 앱에 들어 있는 기본 문항·유형 문구로 돌아가요.',
      detail: '지난 결과·실험 노트·학급 분포는 그대로 남아요. 되돌리면 화면을 새로 불러와요.',
      confirmLabel: '기본으로 되돌리기',
      cancelLabel: '취소',
      tone: 'danger',
      iconName: 'refresh',
    });
    if (!confirmed) return;
    store.clearCustomContent();
    close();
    toast('기본 콘텐츠로 되돌렸어요. 화면을 새로 불러와요.', 'success');
    window.location.reload();
  });

  dialog.addEventListener('close', () => dialog.remove());

  dialog.showModal();
  dialog.querySelector<HTMLButtonElement>('.icon-close-btn')?.focus();
}
