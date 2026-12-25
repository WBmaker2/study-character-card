import { store } from '../app/store';
import { t } from '../i18n';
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
    body.innerHTML = `<p class="panel-help" data-testid="live-unavailable">${icon('info')}<span>${t('여러 기기 실시간 분포는 서버 연결이 설정된 빌드에서만 켜져요. 지금은 한 기기 집계로 동작해요.', 'Live multi-device distribution is only available in builds with a server connection configured. Right now it works as a single-device tally.')}</span></p>`;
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
    qrBox.textContent = t('QR 만드는 중…', 'Creating QR code…');
    renderQrSvg(link, 200)
      .then((svg) => {
        if (token !== qrToken || !qrBox.isConnected) return;
        qrBox.innerHTML = svg;
      })
      .catch((error) => {
        if (token !== qrToken) return;
        console.error('참여 QR 만들기 실패', error);
        qrBox.textContent = t(
          'QR를 만들지 못했어요. 참여 링크를 복사해 주세요.',
          'Could not create the QR code. Please copy the join link instead.',
        );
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
      lastStatus = t(
        `참여 ${total}명 · 4초마다 새로고침해요.`,
        `${total} ${total === 1 ? 'participant' : 'participants'} · refreshes every 4 seconds.`,
      );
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
          ? t(
              '교사 확인에 실패해 방 연결을 멈췄어요. 한 기기 집계로 계속할 수 있어요.',
              'Teacher verification failed, so the room connection stopped. You can keep going with a single-device tally.',
            )
          : t(
              '방이 닫혔거나 24시간이 지나 만료됐어요. 한 기기 집계로 계속할 수 있어요.',
              'The room was closed or expired after 24 hours. You can keep going with a single-device tally.',
            );
      lastStatus = '';
      store.saveLiveRoom(null);
      render();
      return;
    }
    lastError = t(
      '연결이 끊겨 마지막 분포를 그대로 보여 줘요. 한 기기 집계로 계속할 수 있어요.',
      'The connection dropped, so the last distribution is still shown. You can keep going with a single-device tally.',
    );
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
      body.innerHTML = `<p class="panel-help">${icon('info')}<span>${t('방을 열면 학생이 링크·QR로 접속해 각자 기기에서 유형 하나만 익명으로 보내요. 서버 설정이 된 빌드에서만 동작해요.', 'When you open a room, students join by link or QR and each anonymously sends just one type from their own device. This only works in builds with server settings configured.')}</span></p>
        <button class="btn btn-secondary btn-block" type="button" data-live-action="open" data-testid="open-live-room" ${opening ? 'disabled' : ''}>${icon('users')}<span>${opening ? t('방 여는 중…', 'Opening room…') : t('실시간 방 열기', 'Open live room')}</span></button>
        <p class="panel-help" data-testid="live-unavailable-note">${t('방을 열지 않아도 한 기기 집계로 수업을 그대로 진행할 수 있어요.', 'You can still run the lesson with a single-device tally without opening a room.')}</p>
        ${lastError ? `<p class="class-add-status is-error" role="status">${escapeHtml(lastError)}</p>` : ''}`;
      return;
    }
    const link = joinLink(room.code);
    body.innerHTML = `
      <p class="live-room-label">${t('참여 코드', 'Join code')}</p>
      <p class="live-room-code" data-testid="live-room-code">${escapeHtml(room.code)}</p>
      <div class="live-room-qr-layout">
        <div class="live-room-qr" data-live-qr role="img" aria-label="${t('참여 링크 QR 코드', 'Join link QR code')}"></div>
        <div class="live-room-link-box">
          <label class="field-label" for="live-join-link">${t('참여 링크', 'Join link')}</label>
          <input class="text-input" id="live-join-link" data-testid="live-join-link" type="text" readonly value="${escapeHtml(link)}" />
          <button class="btn btn-secondary btn-sm btn-block" type="button" data-live-action="copy" data-testid="copy-live-link">${icon('copy')}<span>${t('참여 링크 복사', 'Copy join link')}</span></button>
          <p class="panel-help">${t('학생에게 링크나 QR을 보여 주세요. 방은 만든 뒤 24시간이 지나면 자동으로 닫혀요.', 'Show students the link or QR code. The room closes automatically 24 hours after it is created.')}</p>
        </div>
      </div>
      <p class="live-status" data-live-status role="status">${escapeHtml(lastError || lastStatus || t('집계를 불러오는 중…', 'Loading tally…'))}</p>
      <div class="live-room-actions">
        <button class="btn btn-secondary btn-sm" type="button" data-live-action="refresh" data-testid="refresh-live-room">${icon('refresh')}<span>${t('지금 새로고침', 'Refresh now')}</span></button>
        <button class="btn btn-danger-ghost btn-sm" type="button" data-live-action="close" data-testid="close-live-room">${icon('x')}<span>${t('방 닫기', 'Close room')}</span></button>
      </div>
      <p class="panel-help">${icon('lock')}<span>${t('보내는 데이터는 랜덤 익명 ID와 유형 코드뿐이에요. 이름·점수·답변·기기 정보는 보내지 않아요.', 'Only a random anonymous ID and type code are sent. Names, scores, answers, and device info are not sent.')}</span></p>`;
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
            ? t(
                '방을 만들지 못했어요. 잠시 뒤 다시 시도하거나 한 기기 집계로 계속해 주세요.',
                'Could not create the room. Try again in a moment or keep going with a single-device tally.',
              )
            : t(
                '서버에 연결하지 못했어요. 연결을 확인하거나 한 기기 집계로 계속해 주세요.',
                'Could not connect to the server. Check your connection or keep going with a single-device tally.',
              );
        render();
        return;
      }
      lastStatus = t('집계를 불러오는 중…', 'Loading tally…');
      lastError = '';
      store.saveLiveRoom({ code: outcome.code, hostToken, expiresAt: outcome.expiresAt });
      render();
      startPolling();
      toast(
        t(
          `실시간 방을 열었어요. 참여 코드 ${outcome.code}`,
          `Live room opened. Join code: ${outcome.code}`,
        ),
        'success',
      );
      announce(
        t(
          `실시간 방을 열었어요. 참여 코드는 ${outcome.code}이고, 학생은 링크나 QR로 들어와요.`,
          `Live room opened. The join code is ${outcome.code}, and students join through the link or QR code.`,
        ),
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
          toast(t('참여 링크를 복사했어요.', 'Join link copied.'), 'success');
          announce(t('참여 링크를 복사했어요.', 'Join link copied.'));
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
      lastStatus = t('불러오는 중…', 'Loading…');
      updateStatusEl();
      void poll();
      return;
    }

    if (action === 'close') {
      const confirmed = await openConfirmDialog({
        title: t('실시간 방을 닫을까요?', 'Close the live room?'),
        message: t(
          '학생들이 더 이상 유형을 보낼 수 없어요.',
          'Students can no longer send their types.',
        ),
        detail: t(
          '지금까지 모인 분포는 이 기기에 남아요. 방은 24시간이 지나면 자동으로도 닫혀요.',
          'The distribution collected so far stays on this device. The room also closes automatically after 24 hours.',
        ),
        confirmLabel: t('방 닫기', 'Close room'),
        cancelLabel: t('취소', 'Cancel'),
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
        toast(
          t(
            '실시간 방을 닫았어요. 지금까지 모인 분포는 이 기기에 남아요.',
            'Live room closed. The distribution collected so far stays on this device.',
          ),
          'success',
        );
        announce(
          t(
            '실시간 방을 닫았어요. 지금까지 모인 분포는 이 기기에 남아요.',
            'Live room closed. The distribution collected so far stays on this device.',
          ),
        );
      } else {
        toast(
          t(
            '이 기기에서 방 연결을 닫았어요. 서버 방은 24시간 뒤 자동으로 닫혀요.',
            'Closed the room connection on this device. The server room closes automatically after 24 hours.',
          ),
          'info',
        );
        announce(
          t(
            '이 기기에서 방 연결을 닫았어요. 서버 방은 24시간 뒤 자동으로 닫혀요.',
            'Closed the room connection on this device. The server room closes automatically after 24 hours.',
          ),
        );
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
