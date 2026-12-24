import { store } from '../app/store';
import {
  buildJoinUrl,
  createLiveRoomClient,
  getLiveRoomAvailability,
  randomToken,
} from '../realtime/room';
import { openConfirmDialog } from './dialogs';
import { announce, escapeHtml, query } from './dom';
import { icon } from './icons';
import { renderQrSvg } from './qr';
import { showTextCopyDialog } from './share';
import { toast } from './toast';

const POLL_INTERVAL_MS = 4000;

/**
 * 학급 화면의 '여러 기기로 모으기(실시간 방)' 패널.
 * 서버 설정(VITE_SUPABASE_URL·VITE_SUPABASE_ANON_KEY)이 없으면 안내만 보여 주고,
 * 설정된 빌드에서만 방 열기·참여 링크/QR·4초 폴링·방 닫기를 제공한다.
 */
export function mountLiveRoomPanel(root: HTMLElement): () => void {
  const body = query<HTMLElement>(root, '[data-live-panel-body]');
  const availability = getLiveRoomAvailability();

  if (!availability.available) {
    body.innerHTML = `<p class="panel-help" data-testid="live-unavailable">${icon('info')}<span>여러 기기 실시간 분포는 서버 연결이 설정된 빌드에서만 켜져요. 지금은 한 기기 집계로 동작해요.</span></p>`;
    return () => {};
  }

  const client = createLiveRoomClient(availability);
  let pollTimer: number | null = null;
  let busy = false;
  let opening = false;
  let qrToken = 0;
  let lastStatus = '';
  let lastError = '';

  const stopPolling = () => {
    if (pollTimer !== null) {
      window.clearInterval(pollTimer);
      pollTimer = null;
    }
  };

  const joinLink = (code: string): string =>
    buildJoinUrl(`${window.location.origin}${window.location.pathname}`, code);

  const updateStatusEl = () => {
    const statusEl = body.querySelector<HTMLElement>('[data-live-status]');
    if (!statusEl) return;
    statusEl.textContent = lastError || lastStatus;
    statusEl.classList.toggle('is-error', Boolean(lastError));
  };

  const renderQr = (link: string) => {
    const qrBox = body.querySelector<HTMLElement>('[data-live-qr]');
    if (!qrBox) return;
    qrToken += 1;
    const token = qrToken;
    qrBox.textContent = 'QR 만드는 중…';
    renderQrSvg(link, 200)
      .then((svg) => {
        if (token !== qrToken || !qrBox.isConnected) return;
        qrBox.innerHTML = svg;
      })
      .catch((error) => {
        if (token !== qrToken) return;
        console.error('참여 QR 만들기 실패', error);
        qrBox.textContent = 'QR를 만들지 못했어요. 참여 링크를 복사해 주세요.';
      });
  };

  const poll = async () => {
    const room = store.get().liveRoom;
    if (!room || busy) return;
    busy = true;
    const outcome = await client.tally(room.code, room.hostToken);
    busy = false;
    const currentRoom = store.get().liveRoom;
    if (!currentRoom || currentRoom.code !== room.code) return;

    if (outcome.ok) {
      lastError = '';
      const total = Object.values(outcome.tally.counts).reduce((sum, value) => sum + value, 0);
      lastStatus = `참여 ${total}명 · 4초마다 새로고침해요.`;
      store.applyLiveCounts(outcome.tally.counts);
      updateStatusEl();
      return;
    }
    if (
      outcome.reason === 'closed' ||
      outcome.reason === 'forbidden' ||
      outcome.reason === 'not-found'
    ) {
      stopPolling();
      lastError =
        outcome.reason === 'forbidden'
          ? '교사 확인에 실패해 방 연결을 멈췄어요. 한 기기 집계로 계속할 수 있어요.'
          : '방이 닫혔거나 24시간이 지나 만료됐어요. 한 기기 집계로 계속할 수 있어요.';
      lastStatus = '';
      store.saveLiveRoom(null);
      render();
      return;
    }
    lastError = '연결이 끊겨 마지막 분포를 그대로 보여 줘요. 한 기기 집계로 계속할 수 있어요.';
    updateStatusEl();
  };

  const startPolling = () => {
    stopPolling();
    pollTimer = window.setInterval(() => {
      void poll();
    }, POLL_INTERVAL_MS);
    void poll();
  };

  const render = () => {
    const room = store.get().liveRoom;
    if (!room) {
      body.innerHTML = `<p class="panel-help">${icon('info')}<span>방을 열면 학생이 링크·QR로 접속해 각자 기기에서 유형 하나만 익명으로 보내요. 서버 설정이 된 빌드에서만 동작해요.</span></p>
        <button class="btn btn-secondary btn-block" type="button" data-live-action="open" data-testid="open-live-room" ${opening ? 'disabled' : ''}>${icon('users')}<span>${opening ? '방 여는 중…' : '실시간 방 열기'}</span></button>
        <p class="panel-help" data-testid="live-unavailable-note">방을 열지 않아도 한 기기 집계로 수업을 그대로 진행할 수 있어요.</p>
        ${lastError ? `<p class="class-add-status is-error" role="status">${escapeHtml(lastError)}</p>` : ''}`;
      return;
    }
    const link = joinLink(room.code);
    body.innerHTML = `
      <p class="live-room-label">참여 코드</p>
      <p class="live-room-code" data-testid="live-room-code">${escapeHtml(room.code)}</p>
      <div class="live-room-qr-layout">
        <div class="live-room-qr" data-live-qr role="img" aria-label="참여 링크 QR 코드"></div>
        <div class="live-room-link-box">
          <label class="field-label" for="live-join-link">참여 링크</label>
          <input class="text-input" id="live-join-link" data-testid="live-join-link" type="text" readonly value="${escapeHtml(link)}" />
          <button class="btn btn-secondary btn-sm btn-block" type="button" data-live-action="copy" data-testid="copy-live-link">${icon('copy')}<span>참여 링크 복사</span></button>
          <p class="panel-help">학생에게 링크나 QR을 보여 주세요. 방은 만든 뒤 24시간이 지나면 자동으로 닫혀요.</p>
        </div>
      </div>
      <p class="live-status" data-live-status role="status">${escapeHtml(lastError || lastStatus || '집계를 불러오는 중…')}</p>
      <div class="live-room-actions">
        <button class="btn btn-secondary btn-sm" type="button" data-live-action="refresh" data-testid="refresh-live-room">${icon('refresh')}<span>지금 새로고침</span></button>
        <button class="btn btn-danger-ghost btn-sm" type="button" data-live-action="close" data-testid="close-live-room">${icon('x')}<span>방 닫기</span></button>
      </div>
      <p class="panel-help">${icon('lock')}<span>보내는 데이터는 랜덤 익명 ID와 유형 코드뿐이에요. 이름·점수·답변·기기 정보는 보내지 않아요.</span></p>`;
    renderQr(link);
  };

  body.addEventListener('click', async (event) => {
    const target = event.target;
    if (!(target instanceof Element)) return;
    const actionEl = target.closest<HTMLElement>('[data-live-action]');
    if (!actionEl) return;
    const action = actionEl.dataset.liveAction;
    if (!action) return;

    if (action === 'open') {
      if (opening) return;
      opening = true;
      lastError = '';
      render();
      const hostToken = randomToken();
      const outcome = await client.createRoom(hostToken);
      opening = false;
      if (!outcome.ok) {
        lastError =
          outcome.reason === 'invalid'
            ? '방을 만들지 못했어요. 잠시 뒤 다시 시도하거나 한 기기 집계로 계속해 주세요.'
            : '서버에 연결하지 못했어요. 연결을 확인하거나 한 기기 집계로 계속해 주세요.';
        render();
        return;
      }
      lastStatus = '집계를 불러오는 중…';
      lastError = '';
      store.saveLiveRoom({ code: outcome.code, hostToken, expiresAt: outcome.expiresAt });
      render();
      startPolling();
      toast(`실시간 방을 열었어요. 참여 코드 ${outcome.code}`, 'success');
      announce(
        `실시간 방을 열었어요. 참여 코드는 ${outcome.code}이고, 학생은 링크나 QR로 들어와요.`,
      );
      return;
    }

    const room = store.get().liveRoom;
    if (!room) return;

    if (action === 'copy') {
      const link = joinLink(room.code);
      try {
        if (navigator.clipboard?.writeText) {
          await navigator.clipboard.writeText(link);
          toast('참여 링크를 복사했어요.', 'success');
          announce('참여 링크를 복사했어요.');
          return;
        }
      } catch {
        // 아래 직접 복사 안내로 이어간다.
      }
      showTextCopyDialog(link);
      return;
    }

    if (action === 'refresh') {
      lastError = '';
      lastStatus = '불러오는 중…';
      updateStatusEl();
      void poll();
      return;
    }

    if (action === 'close') {
      const confirmed = await openConfirmDialog({
        title: '실시간 방을 닫을까요?',
        message: '학생들이 더 이상 유형을 보낼 수 없어요.',
        detail: '지금까지 모인 분포는 이 기기에 남아요. 방은 24시간이 지나면 자동으로도 닫혀요.',
        confirmLabel: '방 닫기',
        cancelLabel: '취소',
        tone: 'danger',
        iconName: 'x',
      });
      if (!confirmed) return;
      stopPolling();
      const closed = await client.closeRoom(room.code, room.hostToken);
      lastStatus = '';
      lastError = '';
      store.saveLiveRoom(null);
      render();
      if (closed) {
        toast('실시간 방을 닫았어요. 지금까지 모인 분포는 이 기기에 남아요.', 'success');
        announce('실시간 방을 닫았어요. 지금까지 모인 분포는 이 기기에 남아요.');
      } else {
        toast('이 기기에서 방 연결을 닫았어요. 서버 방은 24시간 뒤 자동으로 닫혀요.', 'info');
        announce('이 기기에서 방 연결을 닫았어요. 서버 방은 24시간 뒤 자동으로 닫혀요.');
      }
    }
  });

  render();
  if (store.get().liveRoom) startPolling();

  return () => {
    stopPolling();
    qrToken += 1;
  };
}
