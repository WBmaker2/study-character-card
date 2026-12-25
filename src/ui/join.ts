import { store } from '../app/store';
import { t } from '../i18n';
import { getLiveRoomAvailability, isValidRoomCode } from '../realtime/room';
import { announce, escapeHtml, query } from './dom';
import { icon } from './icons';

/**
 * 실시간 학급 분포 참여 화면(#/join?code=CODE).
 * 학생은 이 화면에서 테스트를 시작하고, 결과 화면에서 유형 코드 하나만 익명으로 보낸다.
 */
export function renderJoin(root: HTMLElement, options: { code: string | null }): () => void {
  const code = isValidRoomCode(options.code) ? options.code : null;
  const availability = getLiveRoomAvailability();

  if (!code) {
    root.innerHTML = `
      <div class="page join-page">
        <section class="empty-state join-empty" aria-labelledby="join-empty-title">
          <span class="empty-state-icon">${icon('users')}</span>
          <p class="section-kicker">${t('실시간 학급 분포', 'Live class distribution')}</p>
          <h1 class="empty-state-title" id="join-empty-title" tabindex="-1">${t('참여 코드를 확인해 주세요', 'Please check your join code')}</h1>
          <p class="empty-state-text">${t('선생님이 보여 준 6자리 참여 코드가 있는 링크로 다시 들어와 주세요. 코드는 영문 대문자와 숫자 6자리예요.', 'Open the link with the 6-character join code your teacher showed you. The code has 6 uppercase letters and numbers.')}</p>
          <div class="empty-state-actions">
            <a class="btn btn-primary btn-lg" href="#/home">${icon('home')}<span>${t('홈으로', 'Home')}</span></a>
          </div>
        </section>
      </div>`;
    query<HTMLElement>(root, '#join-empty-title').focus({ preventScroll: true });
    announce(t('참여 코드를 확인해 주세요.', 'Please check your join code.'));
    return () => {};
  }

  // 이 탭에서 테스트를 마친 뒤 결과 화면에서 방 코드로 보낼 수 있게 세션에 기억한다.
  store.saveLiveJoinCode(code);

  root.innerHTML = `
    <div class="page join-page">
      <section class="join-card" aria-labelledby="join-title">
        <p class="eyebrow"><span class="eyebrow-stamp eyebrow-stamp--blue">${t('실시간 학급 분포', 'Live class distribution')}</span><span>${t('익명 참여', 'Join anonymously')}</span></p>
        <h1 class="join-title" id="join-title" tabindex="-1">${t('우리 반 분포에 참여해요', 'Join our class distribution')}</h1>
        <p class="join-room-code">${t('참여 코드', 'Join code')} <strong data-testid="join-code">${escapeHtml(code)}</strong></p>

        <ol class="join-steps">
          <li>
            <span class="join-step-num" aria-hidden="true">1</span>
            <div><strong>${t('9문항 테스트에 답해요.', 'Answer the 9-question test.')}</strong><p>${t('약 2분이면 내 공부 캐릭터 카드가 만들어져요.', 'Your study character card is ready in about 2 minutes.')}</p></div>
          </li>
          <li>
            <span class="join-step-num" aria-hidden="true">2</span>
            <div><strong>${t('결과 화면에서 ‘실시간 분포에 익명으로 보내기’를 눌러요.', 'On the result screen, tap “Send anonymously to live distribution.”')}</strong><p>${t('보내는 건 유형 코드 하나뿐이에요. 이름·점수·답변은 보내지 않아요.', 'Only the type code is sent. Your name, scores, and answers are not sent.')}</p></div>
          </li>
        </ol>

        ${
          availability.available
            ? ''
            : `<p class="join-note">${icon('info')}<span>${t('지금은 실시간 방 연결이 설정되지 않은 빌드라 보내기 버튼이 보이지 않아요. 대신 선생님이 한 기기 집계(손들기·익명 추가)로 분포를 모을 수 있어요.', 'This build does not have live room connections set up, so the send button is hidden. Your teacher can still collect the distribution with one-device tallying.')}</span></p>`
        }

        <div class="empty-state-actions">
          <a class="btn btn-primary btn-lg btn-pulse" href="#/test" data-testid="join-start-test">${icon('sparkles')}<span>${t('테스트 시작하기', 'Start the test')}</span></a>
          <a class="btn btn-secondary btn-lg" href="#/home">${icon('home')}<span>${t('홈으로', 'Home')}</span></a>
        </div>
        <p class="privacy-note">${icon('lock')}<span>${t('이름·학교·연락처는 묻지 않아요. 방은 만든 뒤 24시간이 지나면 자동으로 닫혀요.', 'We do not ask for your name, school, or contact info. A room closes automatically 24 hours after it is created.')}</span></p>
      </section>
    </div>
  `;

  query<HTMLElement>(root, '#join-title').focus({ preventScroll: true });
  announce(
    t(
      `우리 반 분포 참여 코드 ${code}. 테스트를 시작해 주세요.`,
      `Class distribution join code ${code}. Please start the test.`,
    ),
  );

  return () => {};
}
