# 공부 캐릭터 카드 v1.2.0 구현 계획 — 개선·발전 방향 전체 구현

> 이 문서는 2026-12-24 대화에서 제안한 "추가로 개선할 내용, 발전 방향"을 실제로 구현하기 위한 계획과 범위를 정리한다.  
> 구현 결과와 배포 내역은 `docs/UPDATELOG.md`와 `README.md`에 기록한다.

| 항목 | 내용 |
| --- | --- |
| 작성일 | 2026-12-24 |
| 대상 | `study-character-card` v1.1.0 → v1.2.0 |
| 배포 | https://wbmaker2.github.io/study-character-card/ |
| 콘텐츠 버전 | `contentPack.version`은 1 유지 (문항 9개·3축·채점 규칙·유형 8개 변동 없음) |
| 기본 원칙 | 네트워크 요청 0건 기본값 유지, 개인정보 미수집, 진단·평가 표현 금지, 초기 전송량 gzip 150KB 이하 |

---

## 0. 범위와 사람이 해야 하는 일

### 구현하는 것

| ID | 구분 | 항목 | 출처 |
| --- | --- | --- | --- |
| A1 | v1.1.x | 테스트 중 새로고침 대비(진행 중 답변 임시 저장·이어 풀기) | 바로 넣을 만한 개선 |
| A2 | v1.1.x | 분포 예시로 미리보기(18명 샘플 분포) | 〃 |
| A3 | v1.1.x | 인쇄물·포스터에 앱 QR 넣기 | 〃 |
| A4 | v1.1.x | 분포 집계 실행 취소(마지막 집계 되돌리기) | 〃 |
| A5 | v1.1.x | 실험 노트 → 캘린더에 추가(.ics) | 〃 |
| A6 | v1.1.x | 지난 결과 3축 변화 그래프 | 〃 |
| A7 | v1.1.x | 환경 실험 주간 기록(저장·칠판 모드·홈·일주일 뒤 돌아보기) | 〃 |
| A8 | v1.1.x | 분포 데이터 백업/복원(JSON) | 〃 |
| B1 | v1.2 | 학급 스냅샷 보관함(로컬) | 다음 버전 후보 |
| B2 | v1.2 | 시험 기간 루틴 카드(유형별 3단계 체크리스트·인쇄) | 〃 |
| B3 | v1.2 | 쉬운 말 문항 모드 + 다국어 기반 정리(`src/i18n`, 언어별 검증 규칙) | 〃 |
| B4 | v1.2 | QR로 결과 카드 옮기기(기기 간 전달, 서버 없음) | 〃 |
| B5 | v1.2 | 품질 자동화 보강: 스크린샷 시각 회귀 테스트, CSS 분할 | 〃 |
| C1 | v2 | Phase 4 여러 기기 실시간 학급 분포(선택 설정형, Supabase RPC·RLS·24시간 만료, 폴백) | 중기 발전 방향 |
| C2 | v2 | 교사용 문항 편집(로컬 JSON 템플릿 내려받기·검증 후 적용·기본값 복원) | 콘텐츠 생태계 |
| C3 | v2 | 수업 타이머(20~30분/40분 흐름 단계별 카운트다운) | 교사 경험 |
| C4 | v2 | 홈 하단 면책 한 줄 고정 | 접근성·신뢰 |

### 코드로 할 수 없어 이번 구현 범위 밖인 것(사람이 할 일)

- 실제 학급 파일럿·Think-aloud(`docs/PILOT-GUIDE.md`), 실제 기기·스크린리더 수동 QA(`docs/QA-CHECKLIST.md`)
- 교사·학생 자문을 통한 콘텐츠 검수
- vibehong.shop 아카이브 등록(관리자 계정 필요), 국내 도메인·미러 운영
- 실제 Supabase 프로젝트 생성·마이그레이션 적용(→ SQL과 클라이언트는 구현하고 설정 방법만 문서화)

### 하지 않는 것(원칙 유지)

- 개인별 결과 서버 저장, 교사용 학생 순위·조회, 성적·진로 적성 예측
- 학습 양식(시각/청각/운동) 분류, 심리검사식 신뢰도·타당도 주장
- 행동 추적·분석 도구 도입 — 실시간 방을 켠 빌드에서도 `typeCode` 1회 제출 외의 데이터는 보내지 않는다

---

## 1. 데이터 모델·저장소 변경

### 1.1 타입 (`src/domain/types.ts`)

- `Question`에 `easyText: string` 추가(쉬운 말 문항, 평서문·같은 축·같은 방향).
- `Settings`에 `easyRead: boolean` 추가(기본 `false`).
- 신규 타입:
  - `ClassExperiment { text, startedAt, reviewAt, status: 'active'|'done', reflection, completedAt }`
  - `ClassSnapshot { id, label, savedAt, counts: Record<TypeCode, number>, total }`
  - `TestResultDraft`(진행 중 답변), `SharedResultCode`(QR 전달용 결과)는 각 도메인 모듈에서 정의

### 1.2 `localStorage` 키 (`study-character:v1:*`, 기존 네임스페이스 유지)

| 키 | 저장소 | 값 |
| --- | --- | --- |
| `:classExperiment` (신규) | local | `ClassExperiment | null` — 이번 주 우리 반 환경 실험 |
| `:classSnapshots` (신규) | local | `ClassSnapshot[]` 최대 10개 |
| `:customContent` (신규) | local | 검증된 학급 맞춤 콘텐츠팩 JSON (기본은 없음) |
| `:testProgress` (신규) | session | 진행 중 답변 `{ answers, index, updatedAt }` — 결과 완료·그만하기·다음 학생 시작·초기화 시 삭제 |
| `:liveRoom` (신규) | session | 교사용 실시간 방 `{ code, hostToken, expiresAt }` |
| `:liveJoinCode` (신규) | session | 학생 참여 코드(탭 세션 동안 유지) |
| `:liveVoterId` (신규) | session | 익명 중복 제출 방지용 랜덤 ID(탭 세션) |
| `:liveSubmitted` (신규) | session | 이 탭에서 실시간 제출을 마쳤는지 표시 |

- 기존 키(`myResults`, `classCounts`, `settings`, `lastNickname`, `experiments`, `session`, `classLocked`)는 유지.
- 데이터 초기화(`clearAllData`)는 새 키(`classExperiment`, `classSnapshots`, `customContent`, `testProgress`, 실시간 세션 키)도 모두 지운다.
- 진행 중 답변 초안은 탭을 닫으면 사라지며, `myResults`에는 여전히 유형 코드·축 점수·날짜만 저장한다.

### 1.3 `AppStore` 추가 기능

- 학급 분포 실행 취소: 변경 직전 스냅샷(최대 20단계, 메모리)을 쌓고 `undoClassChange()`로 되돌린다. 대상은 빠른 집계·인원 수정·예시 분포·스냅샷 불러오기·백업 복원·초기화·결과 화면의 익명 추가/취소. `undo` 시 현재 결과의 `added` 상태도 함께 복원한다.
- `applyLiveCounts(counts)`: 실시간 집계를 로컬 분포에 반영하되 실행 취소 기록에는 쌓지 않는다.
- 스냅샷: `get().snapshots`, `saveClassSnapshot(label)`, `removeClassSnapshot(id)`, `loadClassSnapshot(id)`.
- 환경 실험: `get().classExperiment`, `setClassExperiment(text)`, `completeClassExperiment(reflection)`, `rescheduleClassExperiment(reflection)`(7일 연기), `clearClassExperiment()`.
- 백업: `exportClassBackup()` / `restoreClassBackup(backup)`.
- 테스트 초안: `loadTestProgress()`, `saveTestProgress(answers, index)`, `clearTestProgress()`.
- 맞춤 콘텐츠: `restoreCustomContent()`(앱 시작 시), `applyCustomContent(pack)`, `clearCustomContent()`.
- 실시간 세션: `loadLiveRoom()`, `saveLiveRoom()`, `clearLiveRoom()`, `loadLiveJoinCode()`, `saveLiveJoinCode()`, `clearLiveJoinCode()`, `getOrCreateLiveVoterId()`, `resetLiveVoter()`.

---

## 2. 항목별 상세 설계

### A1. 테스트 중 새로고침 대비

- `src/domain/test-progress.ts`: `normalizeTestProgress(value)` — q1~q9만 허용, 응답 0~3 정수, `index` 0~8 정수, 모두 답한 상태면 `null`, 첫 미응답 문항보다 뒤 index는 첫 미응답으로 보정.
- `ui/test.ts`: 화면 진입 시 초안이 있으면 그 문항·답으로 시작하고 상단에 "풀던 곳에서 이어서 하고 있어요" 안내와 **처음부터 다시** 버튼(`#test-restart`)을 표시. 답을 고르거나 이전/다음으로 이동할 때마다 초안 저장. 결과 완료·그만하기 확인·처음부터 다시에서 삭제.
- 문항 화면 힌트와 그만하기 대화상자 문구를 "풀던 답은 탭을 닫거나 그만두면 사라져요"로 맞춘다.

### A2. 분포 예시로 미리보기

- `domain/distribution.ts`에 `SAMPLE_CLASS_COUNTS`(18명: MPS 4·MPT 2·MIS 1·MIT 4·EPS 2·EPT 1·EIS 2·EIT 2 — 설계 문서 예시 분포와 동일) 추가.
- 학급 화면 분포 관리 패널에 **예시 분포로 미리보기**(`#load-sample`) 버튼. 이미 집계가 있으면 2차 확인 후 덮어쓴다. `total = 18`로 설정하고 토스트·스크린리더 안내. 실행 취소 가능.

### A3. 인쇄물·포스터에 앱 QR 넣기

- `scripts/generate-qr.mjs`: `qrcode` 패키지로 운영 주소(`https://wbmaker2.github.io/study-character-card/`) QR을 `public/app-qr.svg`로 생성. `npm run icons`에 포함.
- 인쇄 전용 시트 4종(활동지·환경 실험 카드·가정 안내문·시험 기간 루틴 카드)과 학급 포스터(화면 하단 + 인쇄)에 `<img src="${BASE_URL}app-qr.svg">`와 "공부 캐릭터 카드 열기" 캡션 추가. 칠판 모드에서는 숨김.
- `check-bundle.mjs` 필수 산출물에 `app-qr.svg` 추가.

### A4. 분포 집계 실행 취소

- 학급 분포 관리 패널과 손들기 빠른 집계 대화상자에 **방금 집계 되돌리기**(`#undo-class` / `[data-testid="undo-tally"]`) 버튼. 되돌릴 기록이 없으면 비활성.
- 분포 잠금 중에는 학급 화면의 되돌리기 버튼도 숨김(`data-lockable`). 실행 취소 후 토스트 "방금 한 집계를 되돌렸어요."

### A5. 실험 노트 → 캘린더에 추가(.ics)

- `src/domain/calendar.ts`: `buildExperimentIcs(entry, typeName, now)` — RFC 5545 형식(CRLF, 75옥텟 줄바꿈, `\\ ; , \n` 이스케이프, UTC 시각), `VEVENT`는 `dueAt`부터 15분, 제목 "공부 캐릭터 카드 실험 돌아보기", 설명에 실험 문구·유형·면책 한 줄. 파일명 `study-character-review_{YYYYMMDD}.ics`.
- 실험 노트의 돌아볼 실험 카드에 **캘린더에 추가** 버튼(`data-testid="calendar-experiment"`). 클릭 시 파일 다운로드 + 토스트. 외부 요청 없음.

### A6. 지난 결과 3축 변화 그래프

- `src/domain/trend.ts`: `buildScoreTrend(results, pack)` — 현재 콘텐츠 버전 결과를 오래된 순으로 정렬, 2개 미만이면 `null`, 축별 점수·가까운 쪽 라벨 포인트.
- 지난 결과 대화상자 상단에 **세 축 변화** 패널(`data-testid="trend-panel"`): 축마다 미니 SVG 선 그래프(높이 = 왼쪽 0~9점), 점 위 점수 라벨, sr-only 요약 문장. "점수가 달라진 건 성장·퇴보가 아니에요" 안내 유지.

### A7. 환경 실험 주간 기록

- `src/domain/class-experiment.ts`: 7일 주기, 문구 2~40자 검증, 회고는 기존 `sanitizeReflection`(80자) 재사용, `normalizeClassExperiment`, `isClassExperimentDue`, `daysUntilClassReview`.
- 학급 화면 메인(토론 패널 아래)에 **이번 주 우리 반 환경 실험** 패널(`data-testid="class-experiment-panel"`):
  - 없음: 프리셋 선택/직접 입력 + **이번 주 실험 정하기**.
  - 진행 중: 실험 문구, 저장일·돌아보는 날, D-n/돌아볼 시간 배지, 한 줄 회고 입력 + **해냈어요** / **일주일 더 해볼래요**(+7일) / **다른 실험 고르기**.
  - 해냄: 실험 문구·회고·해낸 날 + **새 실험 정하기**.
- 인쇄 자료 대화상자의 환경 실험 카드 선택은 저장된 실험을 기본값으로 불러오고, 인쇄 시 `setClassExperiment`로 저장한다(같은 문구가 진행 중이면 기간 유지).
- 홈 교사용 띠에 진행 중인 환경 실험 한 줄(`data-testid="home-class-experiment"`) 표시, 칠판 모드에서도 크게 보임.

### A8. 분포 데이터 백업/복원(JSON)

- `src/domain/backup.ts`: `buildClassBackup({ classCounts, classExperiment, snapshots }, now)`, `parseClassBackup(raw)` — `{ app: 'study-character-card', kind: 'class-backup', version: 1, exportedAt, classCounts, classExperiment, snapshots }`. 손상된 항목은 정규화하고, 학급 인원이 집계 인원보다 작으면 집계 인원으로 올린다. 형식이 다르면 `{ ok: false, message }`.
- 학급 분포 관리 패널에 **분포 백업 저장(JSON)**(`#export-class-backup`)과 **분포 백업 불러오기**(`#import-class-backup` + 숨은 파일 입력). 복원 전 2차 확인(참여 인원·스냅샷 수·환경 실험 표시), 복원 후 토스트·안내. 실행 취소 가능.

### B1. 학급 스냅샷 보관함(로컬)

- `src/domain/snapshots.ts`: `normalizeClassSnapshot`, `SANITIZE` 라벨(제어문자 제거·공백 정리·1~30자), 최대 10개, 최신순.
- 학급 화면 사이드에 **분포 스냅샷** 패널: 이름 입력(비우면 `YYYY. M. D. 분포`) + **지금 분포 저장**(참여 0명이면 안내 후 중단), 목록(이름·날짜·참여 인원·가장 많은 유형), **불러오기**(현재 분포가 있으면 확인, 실행 취소 가능), **삭제**(확인 대화상자).

### B2. 시험 기간 루틴 카드

- `src/data/exam-routine.ts`: 유형 8개 × 3단계(시험 3일 전 / 하루 전 / 시험 당일) × 3개 선택형 팁(문장 맺음말·금칙어·길이 10~70자). `src/domain/exam-routine.ts`의 `validateExamRoutines`로 검증(단위 테스트).
- 새 화면 `#/exam-routine`(`src/ui/exam-routine.ts`):
  - 유형 선택 라디오 8개(기본값: 현재 결과 유형 → 최근 지난 결과 유형 → `MPT`), 쿼리 `?type=CODE` 지원.
  - 루틴 카드: 유형 코드·이름·도장, 3단계 체크리스트(체크 상태는 화면에서만, 저장 안 함), 면책 안내.
  - **인쇄(PDF)** → 인쇄 전용 `.print-sheet.print-exam-routine` A4 1장 출력(`body.dataset.printMode='exam-routine'`), QR 푸터 포함.
- 진입점: 홈 히어로 버튼 "시험 기간 루틴", 결과 화면 점수표 아래 링크(`#/exam-routine?type=CODE`). 라우터에 `exam-routine` 추가, `test:e2e` PDF 쪽수·axe 검사에 추가.

### B3. 쉬운 말 문항 모드 + 다국어 기반 정리

- `content.json`의 문항 9개에 `easyText` 추가(예: "아침에 일어나면 공부가 더 잘돼요."). `validateContentPack`과 `validate-content.mjs`에서 `easyText` 규칙(8~45자, 평서문, 금칙어, 원문과 달라야 함, 중복 금지) 검사.
- 설정 → **쉬운 말 문항** 스위치(`easyRead`). 켜면 테스트 화면 문항과 문항 읽어주기가 `easyText`를 사용(결과·채점은 동일).
- 다국어 기반: `src/i18n/index.ts`에 `SUPPORTED_LOCALES`, `DEFAULT_LOCALE`, `LOCALE_PROFILES`(언어별 문장 맺음말 규칙), `questionTextFor(question, { easyRead })`를 두고 `content.ts`·`validate-content.mjs`가 언어별 규칙을 참조하도록 정리. 새 언어 추가 절차를 README에 기록(콘텐츠팩 JSON 추가 + `SUPPORTED_LOCALES` 등록).

### B4. QR로 결과 카드 옮기기(기기 간 전달)

- `src/domain/share-code.ts`: `encodeResultShare({ result, theme, tone, nickname })` → `scc1.<base64url>` (UTF-8 안전), `decodeResultShare(code)` — 유형 코드·점수(0~9 정수, 유형 코드와 일치)·answeredAt·현재 contentVersion·테마·말투·별명(유효성 재검사) 검증, 잘못되면 `null`.
- 결과 화면 저장/나누기 패널에 **QR로 옮기기**(`#share-qr`, `data-testid="share-qr"`) 버튼 → 대화상자:
  - "별명 포함" 체크박스(기본 포함, 끄면 별명 제외하고 다시 인코딩)
  - 링크 입력칸(읽기 전용 `#/result?d=...`) + **링크 복사**
  - `qrcode` 패키지를 지연 로딩해 SVG QR 렌더(실패해도 링크·복사는 동작)
  - 안내: "링크를 아는 사람은 이 카드를 볼 수 있어요. 서버에는 저장되지 않아요."
- `main.ts`·`ui/result.ts`: `?d=` 코드가 있으면 저장된 결과와 무관하게 "전달받은 카드"로 렌더(테마·말투·별명 반영, 비교 패널·학급 추가 패널은 숨김). 잘못된 코드는 "전달받은 카드를 읽을 수 없어요" 안내.

### B5. 품질 자동화 보강

- **스크린샷 시각 회귀 테스트** (`tests/e2e/visual.spec.ts`): `VISUAL=1`일 때만 실행(플랫폼별 폰트 차이 때문에 기본 CI에서는 건너뜀). 결과 카드 테마 3종, 320px 홈, 예시 분포가 있는 학급 화면을 캡처 비교. `npm run test:visual` 스크립트와 기준 이미지(`tests/e2e/visual.spec.ts-snapshots/`).
- **CSS 분할**: `src/styles/main.css`(6,400여 줄)를 역할별 파일(`tokens`, `components`, `layout`, `home`, `test`, `result-card`, `result`, `class`, `modals`, `responsive`, `motion`, `print`, `v1-1-features`, `v1-1-responsive`, `contrast`, `print-sheets`)로 나누고 `main.css`는 `@import` 진입점으로 축소. v1.2 스타일은 `v1-2-features.css`, `v1-2-print.css`로 추가. 빌드 CSS 산출물 순서·크기는 유지, `check-bundle` 예산 재확인.

### C1. Phase 4 — 여러 기기 실시간 학급 분포(선택 설정형)

- **기본 빌드**: 환경 변수 `VITE_SUPABASE_URL`·`VITE_SUPABASE_ANON_KEY`가 없으면 지금처럼 네트워크 요청 0건(`connect-src 'none'`), 실시간 패널은 "한 기기 집계로 동작" 안내만 표시.
- **설정한 빌드**: CSP `connect-src 'self' <Supabase origin>`으로 빌드 시점에만 연다. `vite.config.ts`에서 `loadEnv`로 읽고 `check-bundle.mjs`가 두 경우를 모두 점검.
- `src/realtime/room.ts`: `getLiveRoomAvailability()`, `createLiveRoomClient({ endpoint, anonKey, fetchImpl })` — Supabase REST `/rest/v1/rpc/class_create_room`, `class_tally`, `class_add_type`, `class_close_room` 호출. 응답 정규화, 네트워크 오류는 `{ ok: false, reason: 'network' }`으로 반환.
- `docs/supabase/0001_class_rooms.sql`: `class_rooms`(code, host_token_hash, created_at, expires_at 기본 24시간, closed_at), `class_submissions`(room_code, voter_id, type_code, unique(room_code, voter_id)), RLS 활성·정책 없음(직접 조회 차단), `security definer` RPC 4종, `anon` 실행 권한. 만료 방은 조회 시 정리. `pgcrypto`의 `digest`로 host token 해시.
- 교사 화면(학급 분포 사이드): **여러 기기로 모으기** 패널.
  - 방 열기 → 6자리 코드(혼동 문자 O/0/I/1 제외), 참여 링크 `${origin}${pathname}#/join?code=CODE`, QR, 참여 인원·유형별 집계, 4초 폴링, **방 닫기**(확인). 집계는 `store.applyLiveCounts`로 반영해 칠판 모드·인쇄·스냅샷이 그대로 동작.
  - 새로고침 후에도 세션에 저장된 방을 이어서 폴링. 네트워크 실패 시 마지막 분포 유지 + 안내 문구 "연결이 끊겨 한 기기 집계로 계속할 수 있어요."
- 학생 참여: `#/join?code=CODE`(`src/ui/join.ts`) — 코드 표시, 테스트 시작 안내·버튼. 코드는 탭 세션에 저장. 결과 화면 학급 패널에 **실시간 분포에 익명으로 보내기**(`#live-submit`, 설정 빌드 + 참여 코드가 있을 때만) — `{ typeCode }`만 전송, 성공/중복/닫힘/실패 상태 표시, 실패 시 기존 한 기기 추가 버튼으로 폴백 안내. "다음 학생 시작" 시 투표자 ID 재발급.
- 보내는 데이터: 방 코드, 랜덤 voter ID, 유형 코드뿐. 점수·답변·별명·기기 정보 없음.

### C2. 교사용 문항 편집(로컬)

- `content.ts`: 기본 팩(`defaultContentPack`)과 현재 활성 팩(`contentPack`, `let` + `applyContentPack`/`resetContentPack`) 분리, `typeMap` 재구성.
- `AppStore`: 앱 시작 시 `restoreCustomContent()`(저장된 JSON 검증 통과 시 적용, 실패 시 무시·삭제), `applyCustomContent(pack)`(검증 실패 시 오류 목록 반환, 성공 시 `:customContent` 저장·적용), `clearCustomContent()`. 데이터 초기화 시 기본 팩 복원.
- `src/ui/content-editor.ts` 대화상자(학급 분포 관리 패널의 **학급 맞춤 문항(JSON)** 버튼):
  - 현재 상태(기본/맞춤), **현재 콘텐츠 JSON 내려받기**(`study-character-content.json`), 파일 선택 **편집한 JSON 불러오기** → `validateContentPack` 결과 표시(오류 목록 또는 "검증 통과: 문항 9개 · 유형 8개") → 2차 확인 후 적용(적용 후 새로고침해 전체 화면에 반영).
  - **기본 콘텐츠로 되돌리기**(맞춤 사용 중일 때, 확인 후).
  - 주의 문구: 문항 수·3축·8유형·검증 규칙 유지, 이 기기에만 저장, 성적·평가에 쓰지 않기.

### C3. 수업 타이머

- `src/domain/lesson-timer.ts`: `parseStepMinutes('5분') → 300`, `buildTimerPlan(flow) → { title, detail, seconds }[]`, `formatClock(seconds) → '05:00'`.
- `src/ui/lesson-timer.ts`: 대화상자(`.timer-modal`) — 흐름 전환(20~30분/40분), 현재 단계 제목·남은 시간(mm:ss, `role="timer"`), 단계 진행 점, **일시정지/계속**, **다음 단계**, **처음부터**. 시간이 끝나면 다음 단계로 자동 이동(announce), 마지막 단계 후 "수업 흐름을 모두 마쳤어요". 닫을 때 interval 정리.
- 수업 가이드의 각 흐름 카드 머리에 **이 흐름으로 타이머**(`data-testid="timer-flow-short|full"`) 버튼 추가.

### C4. 홈 하단 면책 한 줄 고정

- 홈 페이지 맨 아래에 `home-disclaimer` 문단: "재미로 보는 공부 습관 힌트예요. 학습 능력·성격·진로 적성을 진단하는 검사가 아니며, 결과를 성적·행동 평가에 쓰지 않아요."

---

## 3. 화면·데이터 흐름 요약(v1.2 추가분)

```
[홈] ─ 시험 기간 루틴(#/exam-routine) · 환경 실험 한 줄 · 면책 문구
 ├─ 테스트(#/test): 진행 중 초안 복원·처음부터 다시·쉬운 말 문항 → 결과
 ├─ 결과: QR로 옮기기(대화상자 → #/result?d=...) · 실시간 보내기(설정 빌드)
 ├─ 실험 노트: 캘린더에 추가(.ics)
 ├─ 지난 결과: 세 축 변화 그래프 · 삭제
 └─ 학급 분포(#/class): 되돌리기 · 예시 분포 · 스냅샷 · 환경 실험 · 백업/복원
      · 인쇄물 QR · 수업 타이머 · 학급 맞춤 문항(JSON) · 실시간 방(설정 빌드)
[참여] #/join?code=CODE → 테스트 → 결과에서 익명 보내기
```

---

## 4. 파일 영향 목록

### 신규

- 도메인: `src/domain/{test-progress,class-experiment,snapshots,backup,trend,calendar,share-code,exam-routine,lesson-timer}.ts`
- i18n: `src/i18n/index.ts`
- 데이터: `src/data/exam-routine.ts`
- UI: `src/ui/{exam-routine,content-editor,lesson-timer,join,qr}.ts`
- 스타일: `src/styles/` 분할 파일 16개 + `v1-2-features.css`, `v1-2-print.css`
- 스크립트·자산: `scripts/generate-qr.mjs`, `public/app-qr.svg`
- 실시간: `docs/supabase/0001_class_rooms.sql`, `.env.example`
- 테스트: `tests/unit/{class-records,trend,calendar,share-code,test-progress,live-room,exam-routine,lesson-timer,i18n}.test.ts`, `tests/e2e/v1-2.spec.ts`, `tests/e2e/visual.spec.ts`(+ 기준 이미지)
- 문서: `docs/implementation-plan-v1.2.md`

### 수정

- `src/domain/{types,content,distribution}.ts`, `src/storage/local.ts`, `src/app/store.ts`, `src/app/router.ts`, `src/main.ts`
- `src/data/content.json`(문항 `easyText`), `src/data/teacher-content.ts`(타이머·백업 문구 등 필요 시)
- `src/ui/{home,test,result,experiments,settings,class-distribution,quick-tally,print-materials,teacher-guide,share,icons}.ts`
- `src/styles/main.css`(분할 진입점)
- `index.html`(버전 표시), `vite.config.ts`(CSP·환경 변수), `package.json`/`package-lock.json`(qrcode, @types/qrcode, 버전 1.2.0, 스크립트)
- `scripts/{validate-content,check-bundle,generate-icons}.mjs`
- 기존 테스트(`tests/unit/{storage,content,distribution}.test.ts`, `tests/e2e/character-card.spec.ts`)
- `README.md`, `docs/UPDATELOG.md`, `docs/QA-CHECKLIST.md`, `docs/PILOT-GUIDE.md`(문구 보완)

---

## 5. 단계별 실행 순서

1. **기반**: 의존성(`qrcode`, `@types/qrcode`) 설치, 버전 1.2.0, 타입·콘텐츠(`easyText`)·i18n 모듈·검증 스크립트, `content.ts` 활성 팩 구조.
2. **도메인·저장소**: 신규 도메인 모듈 9개, `storage/local.ts` 키·정규화, `AppStore` 메서드(실행 취소·스냅샷·환경 실험·드래프트·맞춤 콘텐츠·실시간 세션), 단위 테스트.
3. **학생 흐름**: 테스트 초안·쉬운 말, 결과 QR 전달·전달받은 카드, 실험 노트 .ics, 지난 결과 그래프, 시험 루틴 화면, 홈(버튼·환경 실험·면책).
4. **학급 흐름**: 실행 취소·예시 분포·스냅샷·환경 실험 패널·백업/복원·인쇄물 QR·인쇄 대화상자 연동·수업 타이머·맞춤 문항 편집·실시간 패널·참여 화면.
5. **실시간 서버**: `docs/supabase/0001_class_rooms.sql`, `room.ts` 클라이언트, CSP 환경 변수, mock 테스트.
6. **스타일**: CSS 분할 + v1.2 스타일, QR 생성 스크립트, `check-bundle` 갱신.
7. **검증**: 단위 테스트·`npm run check`·E2E(기존+신규)·PDF 쪽수·axe·시각 회귀 기준 이미지·Lighthouse 설정 확인.
8. **문서**: README·QA 체크리스트·파일럿 가이드·UPDATELOG 갱신.

---

## 6. 테스트 계획

### 단위 테스트

- `test-progress`: 정규화(잘못된 문항/값/index 무시, 모두 답한 초안 null, index 보정), 저장소 저장·삭제·초기화.
- `class-records`: 환경 실험 생성·정규화·기한·문구/회고 검증, 스냅샷 정규화·최대 10개, 백업 직렬화·복원·손상 입력 거부·인원 보정.
- `trend`: 2개 미만 null, 오래된 순 정렬, 이전 버전 제외, 축별 점수·라벨.
- `calendar`: CRLF·줄바꿈·이스케이프·DTSTART/DTEND·UID·파일명.
- `share-code`: 인코딩/디코딩 왕복(한글 별명), 잘못된 코드·점수 불일치·유효하지 않은 별명 처리.
- `exam-routine`: 8유형×3단계×3개, 길이·맺음말·금칙어 검증 규칙.
- `lesson-timer`: 시간 파싱·계획·`formatClock`.
- `live-room`: fetch mock으로 RPC 경로·헤더·본문, 성공/중복/닫힘/네트워크 오류 매핑, 설정 감지.
- `i18n`: 로케일 해석·쉬운 말 문항 선택.
- 기존 확장: `distribution`(샘플 분포 18명·축 합계), `content`(`easyText` 검증, `applyContentPack`/`resetContentPack`), `storage`(설정 `easyRead`, undo 스택·해제·초기화, 스냅샷, 환경 실험, 맞춤 콘텐츠, 실시간 세션, 데이터 초기화).

### E2E (신규 `tests/e2e/v1-2.spec.ts`)

1. 테스트 중 새로고침 → 같은 문항·같은 답으로 이어서, 완료 후 초안 삭제, 처음부터 다시.
2. 쉬운 말 문항 설정 → 테스트 문항이 `easyText`로 표시·읽어주기.
3. 결과 QR로 옮기기 → 링크 복사/QR 대화상자, 링크로 새 페이지 이동 시 같은 유형·별명·테마 카드, 잘못된 코드 안내.
4. 실험 노트 캘린더에 추가 → `.ics` 다운로드·내용 확인.
5. 지난 결과 두 번 완료 → 세 축 변화 그래프 표시.
6. 학급: 예시 분포 불러오기 → 되돌리기 → 스냅샷 저장·불러오기·삭제 → 백업 다운로드·복원(파일 업로드) → 환경 실험 정하기·해냄 → 홈·칠판 모드 반영, 인쇄물 QR 이미지 존재.
7. 수업 가이드 → 수업 타이머 열기·다음 단계·닫기.
8. 학급 맞춤 문항: 템플릿 내려받기 → 수정 JSON 업로드 → 적용(새로고침) → 문항 문구 변경 확인 → 기본 복원.
9. 시험 기간 루틴: 유형 선택·체크·인쇄 모드, PDF 1쪽.
10. 실시간 미설정 빌드에서 학급 화면에 "한 기기 집계" 안내만 표시, `#/join` 안내 화면.
11. axe: 시험 루틴·타이머·QR 대화상자·환경 실험 패널 등 신규 화면 포함 0건.
12. PDF: 시험 루틴 카드 1장 추가.

### 시각 회귀(`VISUAL=1`)

- 결과 카드 테마 3종, 홈 320px, 예시 분포 학급 화면(1280px) 스크린샷. 기준 이미지는 로컬(macOS Chromium)에서 생성하며, 플랫폼 폰트 차이 때문에 CI 기본 실행에서는 건너뛴다.

---

## 7. 리스크와 대응

| 리스크 | 대응 |
| --- | --- |
| `contentPack`을 `let` 활성 팩으로 바꾸며 순환 참조·테스트 격리 문제 | `content.ts`는 store를 모르게 유지, 테스트는 `afterEach`에서 `resetContentPack()` |
| 진행 중 초안 저장으로 "답변 원문 미저장" 원칙이 흔들림 | `sessionStorage`에만, 탭 종료·완료·그만하기·다음 학생 시작 시 즉시 삭제. `myResults` 스키마 불변 |
| 인쇄물 4종+시험 루틴 5종이 A4 한 장을 넘김 | 인쇄 전용 DOM 유지, PDF 쪽수 E2E로 1장 검증 |
| 실시간 방 기능이 기본 빌드의 "네트워크 0건" 원칙을 깨뜨림 | 환경 변수 없는 기본 빌드는 CSP `connect-src 'none'` 유지, `check-bundle`이 모드별 검증. UI에도 "한 기기 집계로 동작" 안내 |
| Supabase SQL을 실제 서버 없이 작성 | `security definer`·`search_path` 고정·RLS 정책 없음·입력 길이 검증·24시간 만료를 문서화, 클라이언트는 mock 테스트. 실제 적용은 운영 체크리스트로 남김 |
| CSS 분할로 순서·인쇄 규칙 회귀 | 줄 범위 기반 분할 후 `@import` 순서를 원본과 동일하게 유지, E2E 인쇄·PDF·axe·시각 회귀로 확인 |
| QR 패키지로 초기 번들 증가 | `qrcode`는 결과 QR·실시간 방 QR에서만 동적으로 불러오고, 정적 앱 QR은 빌드 시 SVG 생성. `check-bundle` 예산 확인 |
| 시각 회귀 기준 이미지의 플랫폼 차이 | `VISUAL=1`일 때만 실행, README에 기준 이미지 재생성 명령 기록 |
| 초기 설정 객체 비교 테스트 깨짐(`easyRead`) | `storage.test.ts` 기대값을 새 기본값으로 갱신 |

---

## 8. 완료 정의(DoD)

- [ ] `npm run check` 통과 (Biome → 콘텐츠 검증 → 타입 → 단위 → 빌드 → 번들/CSP/PWA)
- [ ] `npm run test:e2e` 통과 (기존 16개 + v1.2 신규 시나리오 + PDF + axe)
- [ ] `npm run test:visual` 기준 이미지 생성·재실행 통과
- [ ] 기본 빌드 산출물에서 `connect-src 'none'`, 외부 요청 URL 0건, 초기 gzip 150KB 이하 유지
- [ ] `README.md`, `docs/UPDATELOG.md`, `docs/QA-CHECKLIST.md`, `docs/PILOT-GUIDE.md` 최신화
- [ ] 사람이 할 일(파일럿·실기기 QA·아카이브 등록·실제 Supabase 적용)을 문서에 남김
