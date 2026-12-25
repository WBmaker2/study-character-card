# 공부 캐릭터 카드 (Study Character Card)

9문항으로 나의 공부 습관 캐릭터 카드를 만들고, 우리 반 친구들의 유형 분포를 함께 보며 공부 환경을 이야기하는 정적 웹 앱(PWA)입니다.

- 재미로 보는 공부 습관 힌트이며, 학습 능력·성격·진로 적성을 진단하는 검사가 아닙니다.
- 이름·학교·학년·연락처를 묻지 않고, 기본 빌드는 서버·API·분석 도구 없이 브라우저 안에서만 동작합니다.
- 설계 문서: [`docs/design/study-character-card.md`](docs/design/study-character-card.md)
- v1.1.0 구현 계획: [`docs/implementation-plan-2026-12-24.md`](docs/implementation-plan-2026-12-24.md)
- v1.2.0 구현 계획: [`docs/implementation-plan-v1.2.md`](docs/implementation-plan-v1.2.md)
- v1.3.0 구현 계획: [`docs/implementation-plan-v1.3.md`](docs/implementation-plan-v1.3.md)
- QA 체크리스트: [`docs/QA-CHECKLIST.md`](docs/QA-CHECKLIST.md)
- 학급 파일럿·Think-aloud 운영 키트: [`docs/PILOT-GUIDE.md`](docs/PILOT-GUIDE.md)
- 업데이트 내역: [`docs/UPDATELOG.md`](docs/UPDATELOG.md)

## 핵심 기능 (v1.3.0)

| 영역 | 내용 |
| --- | --- |
| 테스트 | 9문항 × 4선택지, 축별 정문항 2·역문항 1, 3축 0~9점, 8유형. **설문 첫 문항에서 이름 또는 별명 입력(결과 카드에 `○○님의 카드`로 표시)**. **문항 읽어주기(Web Speech API)는 각 문항을 처음 볼 때 1회 자동으로 읽고 `읽어주기 끄기` 버튼으로 끌 수 있음(설정 저장, 수동 읽어주기는 유지)**. **진행 중 답변을 탭 세션에 임시 저장해 새로고침·탭 복귀 시 풀던 곳에서 이어서 하기·처음부터 다시**(완료·그만하기·다음 학생 시작 시 삭제) |
| 문항 화면 | 진행률 `3 / 9`, 남은 문항 수, `이전`으로 답 변경, 선택 후 0.2초 뒤 자동 이동(모션 줄이기 시 즉시), 방향키 탐색 시 `다음 문항` 버튼 |
| 쉬운 말 문항 | 설정에서 **쉬운 말 문항**을 켜면 문항·읽어주기가 더 짧고 쉬운 문장(`easyText`)을 사용. 채점·결과는 동일. 다국어 기반(`src/i18n`) 정리 |
| 결과 카드 | 유형 코드·이름·별명·설명, 3축 위치 막대, 가까운 쪽 점수와 양쪽 점수 병기, 강점 3·주의점 2·공부 팁 3·오늘 해볼 실험·함께 공부 팁·면책 문구. 입력한 이름이 있을 때만 `○○님의 카드`(영어 `○○'s card`) 표시 |
| 설명 말투 | `기본 (초·중)` / `중·고등` 선택. 설명·팁·실험·함께 팁 문구가 말투에 맞게 바뀌며 카드·요약·실험 저장에 반영 |
| 오늘 해볼 실험 → 돌아보기 | 실험 노트에 저장 → 3일 뒤 홈 리마인더 → 한 줄 회고와 `해냈어요` / `조금 더 해볼래요`(2일 연기) / 삭제. **캘린더에 추가(.ics)** 로 돌아보기 일정을 기기 캘린더에 넣기 |
| 카드 옮기기 | **QR로 옮기기**: 유형·점수·날짜·테마·말투(선택 시 별명)를 `scc1.` 코드로 압축한 링크와 QR 생성 → 다른 기기에서 `#/result?d=...`로 같은 카드 열기(서버 저장 없음, 별명 포함 여부 선택) |
| 지난 결과 | 최근 5개 저장(유형 코드·세 축 점수·날짜만), 이전 결과와 3축 비교, 최근 결과 2개 이상이면 **세 축 변화 그래프**, 개별 삭제, 이전 버전 결과 안내 |
| 카드 꾸미기·저장 | 별명(선택, 최대 8자, 이모지·줄바꿈 불가, HTML은 텍스트로만 렌더), 카드 테마 3종(기본/노을/숲), 날짜 표시 선택. **모바일(휴대폰·태블릿)에서는 `PNG 저장` 버튼이 `사진함에 저장`으로 바뀌어 공유 시트를 열고, 공유 시트의 ‘이미지 저장’을 고르면 사진 앱(사진함)에 저장**돼요(모바일에서는 중복되는 `이미지 공유` 버튼을 숨김). 결과 화면이 안정되면 공유용 PNG를 미리 만들어 두어 탭 직후 바로 공유 시트가 열림. 구형 iPhone·공유 시트 미지원은 길게 눌러 저장 안내로 대체. 데스크톱은 PNG 다운로드(`study-character_{TYPE}_{YYYYMMDD}.png`, 720px 폭 2배 해상도)와 Web Share 지원 시 `이미지 공유`. A4 인쇄, 텍스트 요약 복사 |
| 시험 기간 루틴 | `#/exam-routine` — 유형별 3단계(시험 3일 전·하루 전·당일) × 3개 선택형 체크리스트, 유형 선택(`?type=CODE`), 체크는 화면에서만, A4 1장 인쇄(PDF)·앱 QR 푸터. 홈·결과 화면에서 연결 |
| 학급 분포 | 손들기 빠른 집계(+/−·숫자 입력), 이어서 하기, 3명 이상 최대잔여법 퍼센트(합 100), 축별 분포, 토론 질문 2개, 학급 인원 수정, 초기화 2차 확인. **방금 집계 되돌리기**(최대 20단계), **예시 분포로 미리보기(18명)**, **분포 스냅샷 보관함**(최대 10개, 불러오기·삭제), **분포 백업/복원(JSON)**, **이번 주 우리 반 환경 실험**(7일 주기 저장·회고·일주일 연기, 홈·칠판 모드 표시), **인쇄물·포스터 앱 QR**(`public/app-qr.svg`) |
| 교사 수업 패키지 | 수업 가이드(30초 안내·익명 손들기 팁·20~30분/40분 흐름·대화 문장), **수업 타이머**(흐름별 단계 카운트다운·일시정지·다음 단계·자동 진행), 칠판 모드, 분포 편집 잠금, 인쇄 자료 4종(포스터·토론 활동지·환경 실험 카드·가정 안내문) + 시험 기간 루틴 카드 |
| 학급 맞춤 문항(로컬) | 현재 콘텐츠 JSON 내려받기 → 문구 수정 → 검증 통과한 JSON만 이 기기에 적용·기본 콘텐츠로 복원. 구조·길이·금칙어 검증 규칙 유지, 서버·공유 없음 |
| 여러 기기 실시간 분포(선택) | `VITE_SUPABASE_URL`·`VITE_SUPABASE_ANON_KEY`를 설정한 빌드에서만 켜짐. 교사 방 열기(6자리 코드·참여 링크·QR), 학생 `#/join?code=...` → 결과에서 유형 코드만 익명 제출, 4초 폴링·방 닫기·24시간 만료·한 기기 집계 폴백. 기본 빌드는 네트워크 요청 0건 유지 |
| 설정 | **언어(한국어/English)**, 모션 줄이기, 글자 크기(기본/크게 1.25배), 설명 말투, 쉬운 말 문항, 앱 설치·오프라인 상태, 데이터 초기화(2차 확인), 면책·교사용 안내·버전 |
| PWA | 오프라인 캐시, 오프라인 준비 상태 표시, 새 버전 준비 시 배너 안내 후 `새로고침`, 홈 화면 설치 유도, 매니페스트·아이콘 |
| 업데이트 내역 | 홈 아래쪽 `업데이트 내역` 버튼 → 어두운 오버레이 팝업(`<dialog>`)으로 처음 제작(v1.0.0)부터 현재(v1.3.0)까지 날짜별·버전별 기록을 오래된 순서로 표시. 최신 배지, 닫기·ESC·배경 클릭, 한국어/영어 문구 |
| 발견성 | Open Graph·Twitter 미리보기, OG 이미지, canonical, `robots.txt`, `sitemap.xml` |
| 개인정보 | 기본 빌드 네트워크 요청 0건, 엄격한 CSP(`connect-src 'none'`), 외부 폰트·CDN 없음, 저장 불가 환경 안내, 홈 하단 면책 한 줄 |

### 3축과 8유형

| 축 | 5~9점(앞쪽) | 0~4점(뒤쪽) |
| --- | --- | --- |
| 공부 시간대 `morning` | 아침 `M` | 저녁 `E` |
| 진행 방식 `planner` | 계획 `P` | 즉흥 `I` |
| 공부 환경 `together` | 함께 `T` | 혼자 `S` |

`MPS` 고요한 아침 설계자 · `MPT` 햇살 아침 메이트 · `MIS` 아침 번개 탐험가 · `MIT` 아침 왁자지껄 러너 · `EPS` 밤의 조용한 전략가 · `EPT` 달빛 스터디 플래너 · `EIS` 심야 번개 몰입러 · `EIT` 불꽃 마감 메이트

**축 점수 읽기**: 저장·계산·비교에 쓰는 원점수는 항상 왼쪽(아침·계획·함께) 성향 기준 0~9점입니다. 화면에는 가까운 쪽에서 센 점수(`즉흥 쪽 6/9`)와 양쪽 점수(`계획 3 · 즉흥 6`)를 함께 적어 뜻이 헷갈리지 않게 했습니다. 예를 들어 planner 원점수가 3이면 막대는 왼쪽에서 3/9 위치(즉흥 쪽에 가깝움)이고, 표시는 `즉흥 쪽 6/9` · `계획 3 · 즉흥 6`입니다.

## 시작하기

```bash
npm install
npm run dev        # http://localhost:5173
npm run build      # 콘텐츠 검증 + 타입 검사 + 프로덕션 빌드 (dist/)
npm run preview    # 빌드 결과 미리보기 (http://localhost:4173)
```

요구 환경: Node.js 22.12 이상 (개발 당시 Node 24에서 확인)

### 점검 명령

```bash
npm run check          # Biome 검사 → 콘텐츠 검증 → 타입 검사 → 단위 테스트 → 빌드 → 번들/CSP/PWA 점검
npm run lint           # Biome 린트·포맷 검사
npm run format         # Biome 포맷 자동 수정
npm run test:unit      # Vitest 단위 테스트 (16개 파일, 162개)
npm run test:e2e       # Playwright E2E 35개 (pretest:e2e에서 빌드 자동 실행)
npm run test:visual    # 스크린샷 시각 회귀 8개 (VISUAL=1, 로컬 기준 이미지와 비교)
npm run lighthouse     # Lighthouse CI (로컬 실행 시 Chrome 필요, CI에서 자동 실행)
npm run validate:content
npm run check:bundle
npm run icons          # public/icons/*.png, favicon.svg, og-image.png, app-qr.svg 다시 생성
npm run qr             # public/app-qr.svg(앱 QR)만 다시 생성 (운영 주소가 바뀌면 scripts/generate-qr.mjs의 APP_URL 수정)
```

- E2E를 처음 실행할 때는 Playwright 브라우저를 한 번 설치해야 합니다: `npx playwright install chromium`
- E2E는 빌드 결과물(`vite preview`, 127.0.0.1:4173)을 대상으로 합니다.
- 단위 테스트는 채점·콘텐츠 검증(기본/중·고등/쉬운 말/맞춤 적용/**영어팩**)·분포·비교·실험 노트·저장소(진행 초안·실행 취소·스냅샷·환경 실험·백업·맞춤 문항·실시간 세션·**locale/autoRead 설정**)·변화 그래프·캘린더 `.ics`·공유 코드·실시간 RPC 클라이언트·시험 루틴(**한국어/영어**)·수업 타이머·i18n·**업데이트 내역 데이터**를 다룹니다.
- E2E는 핵심 흐름, 이전/답 변경, 꾸미기, 모바일 사진함 저장(iPhone·Android 공유 시트 호출·취소·실패 대체·구형 iPhone), 말투·실험 노트·캘린더·홈 리마인더, 비교·변화 그래프·이전 버전·삭제, PNG 저장, 요약 복사·인쇄 스타일, 학급 집계·인원 수정·초기화·예시 분포·되돌리기·스냅샷·백업/복원·환경 실험, 새로고침(진행 초안)·오프라인 유지, 수업 가이드·타이머·칠판 모드·편집 잠금·인쇄 자료, 문항 읽어주기·쉬운 말 문항, QR 결과 전달·잘못된 코드, 시험 기간 루틴·인쇄(PDF 1장), 학급 맞춤 문항 적용·복원, 실시간 미설정 안내·참여 화면, PDF 쪽수(결과 카드·포스터·활동지·환경 실험 카드·가정 안내문·시험 루틴 각 1장), 키보드 완주·모션 줄이기, 설정·데이터 초기화, **업데이트 내역 팝업(날짜·버전 순서·최신 배지·닫기·ESC·배경 클릭·axe)**, **설문 시작 이름 입력과 결과 카드 표시**, **문항 자동 읽어주기·끄기·이어하기**, **영어 전환·복귀(홈·문항·결과 카드·학급·시험 루틴)**, **오프라인 새로고침 뒤 업데이트 내역·시험 루틴**, axe 자동 접근성 검사를 확인합니다.
- 시각 회귀(`npm run test:visual`)는 8개 화면(결과 카드 테마 3종·홈 320px·예시 분포 학급·시험 기간 루틴·수업 타이머·QR 전달 대화상자·업데이트 내역 팝업·영어 홈 320px)을 macOS Chromium 기준 이미지(`tests/e2e/visual.spec.ts-snapshots/`)와 비교합니다. OS별 폰트 렌더링 차이 때문에 `VISUAL=1`일 때만 실행하고, 일반 `npm run test:e2e`와 CI에서는 건너뜁니다. 기준 이미지 갱신: `npm run test:visual -- --update-snapshots`
- Lighthouse CI는 접근성·모범 사례·SEO 0.9 이상을 오류로, 성능 0.85 이상을 경고로 검사합니다. Lighthouse 13.9에는 PWA 카테고리가 없어 PWA 설치 요건(매니페스트 필수 필드·192/512/maskable 아이콘·서비스 워커 precache)은 `npm run check:bundle`에서 점검합니다.

## 콘텐츠 수정

문항과 8유형 콘텐츠는 [`src/data/content.json`](src/data/content.json)(한국어)과 [`src/data/content.en.json`](src/data/content.en.json)(영어)에 분리되어 있습니다.

- 문항 9개(축별 정문항 2·역문항 1), 문항 길이 12~45자, 평서문, 중복 금지
- 각 문항의 `easyText`: **쉬운 말 문항**(8~45자, 원문과 달라야 함, 평서문, 맺음말, 금칙어 규칙 동일)
- 유형 8개(코드 중복 금지, 8개 조합 모두 존재), 설명 2~3문장, 강점 3·주의점 2·팁 3
- 각 유형의 `senior` 객체: 중·고등 말투의 설명(2~3문장)·팁 3·오늘의 실험·함께 팁
- 금칙어(능력 비하·성별 고정관념·진단/치료 표현), 길이 제한, 면책 문구에 "진단"(영어는 `diagnosis`) 포함 여부 검사
- `npm run build` 전에 `scripts/validate-content.mjs`가 자동 실행되며, 하나라도 어기면 빌드되지 않습니다.
- 교사용 가이드·인쇄 자료 문구는 [`src/data/teacher-content.ts`](src/data/teacher-content.ts), 시험 기간 루틴 카드 문구는 [`src/data/exam-routine.ts`](src/data/exam-routine.ts)에 있습니다(8유형 × 3단계 × 3개, 길이·맺음말·금칙어 검증은 단위 테스트).
- 다국어: `src/i18n/index.ts`에 지원 언어(`ko`, `en`)·언어별 문장 규칙(`LOCALE_PROFILES`)·`t(ko, en)`/`pick()` 헬퍼가 있습니다. 새 언어를 추가할 때는 `content.<locale>.json` 콘텐츠팩을 만들고 `SUPPORTED_LOCALES`, `LOCALE_PROFILES`, `scripts/validate-content.mjs`·`src/domain/content.ts`의 `LANGUAGE_RULES`에 규칙을 등록합니다. 콘텐츠 검증 스크립트는 두 콘텐츠팩을 모두 검사합니다.
- **학급 맞춤 문항(로컬)**: 학급 분포 화면의 ‘학급 맞춤 문항(JSON)’에서 현재 콘텐츠 JSON을 내려받아 문구를 고치고 다시 불러오면 검증을 통과한 경우에만 이 기기에 저장·적용됩니다. 자세한 규칙은 [§학급 맞춤 문항](#학급-맞춤-문항로컬) 참고.

`version`을 올릴 때는 저장된 지난 결과의 버전 확인 로직(`src/domain/scoring.ts`, `src/storage/local.ts`, `src/ui/result.ts`)을 함께 손봐 주세요. 현재 콘텐츠 버전은 1이며(문항·축·채점 규칙 변경 없음), 버전과 맞지 않는 지난 결과는 목록에서 "지난 결과는 이전 버전이에요"로 표시되고 카드 열기 화면에서도 이전 버전 안내를 보여 줍니다.

## 저장 데이터 (`study-character:v1`)

### `localStorage` (기기에 남는 기록)

| 키 | 값 |
| --- | --- |
| `study-character:v1:myResults` | 최근 결과 최대 5개 (`typeCode`, `scores`, `answeredAt`, `contentVersion`만). 개별 삭제 가능 |
| `study-character:v1:classCounts` | `{ counts: Record<TypeCode, number>, total, updatedAt }` — 익명 유형 카운트와 학급 인원 |
| `study-character:v1:settings` | `{ theme, fontSize, reducedMotion, nickname, tone, easyRead, locale, autoRead }` |
| `study-character:v1:lastNickname` | 마지막 별명(삭제 가능). `다음 학생 시작`과 데이터 초기화 때 비워집니다. |
| `study-character:v1:experiments` | 실험 노트 최대 10개: `{ id, typeCode, sourceAnsweredAt, experiment, createdAt, dueAt, status, reflection, completedAt }` |
| `study-character:v1:classExperiment` | 이번 주 환경 실험 `{ text, startedAt, reviewAt, status, reflection, completedAt }` |
| `study-character:v1:classSnapshots` | 분포 스냅샷 최대 10개 `{ id, label, savedAt, counts, total }` (익명 카운트만) |
| `study-character:v1:customContent` | 검증된 학급 맞춤 콘텐츠팩 JSON (기본은 없음) |

### `sessionStorage` (탭을 닫으면 사라지는 임시 기록)

| 키 | 값 |
| --- | --- |
| `study-character:v1:session` | 현재 결과 카드와 학급 분포 추가 여부 |
| `study-character:v1:classLocked` | 학급 분포 편집 잠금 상태(실수 방지용) |
| `study-character:v1:testProgress` | 진행 중 테스트 초안 `{ answers, index, updatedAt }` — 결과 완료·그만하기·처음부터 다시·데이터 초기화 시 삭제 |
| `study-character:v1:liveRoom` | 교사용 실시간 방 `{ code, hostToken, expiresAt }` (설정 빌드) |
| `study-character:v1:liveJoinCode` | 학생 참여 코드(탭 세션 동안) |
| `study-character:v1:liveVoterId` | 익명 중복 제출 방지용 랜덤 ID(32자리 16진수). `다음 학생 시작` 시 재발급 |
| `study-character:v1:liveSubmitted` | 이 탭에서 제출을 마쳤는지 표시 |

- 테스트 답변 원문은 `myResults`에 저장하지 않습니다. 진행 중 초안은 탭 세션에만 잠시 두고 결과 완료·이탈 시 즉시 지웁니다.
- 실험 노트의 회고는 선택 입력이며 최대 80자, 줄바꿈은 공백으로 정리해 저장합니다.
- 학급 인원(`total`)은 0이면 제한 없음, 1~99이면 그 인원을 넘겨 집계할 수 없습니다. 이미 집계된 인원보다 작게 줄일 수 없습니다.
- `다음 학생 시작`은 현재 결과 세션·실시간 제출 표시를 지우고 별명을 비우며 시작 화면으로 돌아갑니다. 학급 카운트·지난 결과·실험 노트는 유지됩니다.
- 데이터 초기화는 위의 로컬·세션 기록과 학급 맞춤 문항을 모두 지웁니다.

## 업데이트 내역

- 홈 아래쪽의 **업데이트 내역** 버튼을 누르면 오버레이 팝업이 열리고, 처음 제작(v1.0.0)부터 현재(v1.3.0)까지의 변화를 날짜별·버전별로 오래된 순서부터 보여 줍니다.
- 기록은 `src/data/updates.ts`에 날짜(`YYYY-MM-DD`)·버전·한국어/영어 제목·항목으로 정리되어 있으며, `docs/UPDATELOG.md`를 바탕으로 합니다. 새 버전이 나오면 맨 아래에 항목을 추가합니다.
- 최신 버전에는 `최신`(영어 `Latest`) 배지가 붙고, 닫기 버튼·ESC·배경 클릭으로 닫힙니다.

## 영어 지원(English)

- 설정 → 언어에서 **English**를 고르면 화면을 다시 불러와 `<html lang="en">`과 함께 홈·테스트·결과 카드·실험 노트·시험 기간 루틴·학급 분포·수업 가이드·타이머·인쇄 자료·업데이트 내역 문구와 콘텐츠가 영어로 표시됩니다.
- 영어 콘텐츠팩은 `src/data/content.en.json`이며, 한국어팩과 같은 구조(9문항·쉬운 말 문항·8유형·중·고등 말투·면책)로 영어 전용 검증 규칙(문장 맺음말·길이·금칙어·`not a diagnosis` 안내)을 통과해야 빌드됩니다.
- 문항 읽어주기 언어도 `ko-KR`/`en-US`로 바뀝니다. 저장된 결과·QR 공유 코드(`scc1.`)·백업 JSON 형식은 그대로이며, 받은 QR 카드는 받은 기기의 언어로 유형 이름·설명을 보여 줍니다.
- 학급 맞춤 문항(JSON)은 현재 언어 기준으로 검증되고, 현재 언어의 콘텐츠팩을 내려받습니다. 다른 언어 기준으로만 유효한 저장 맞춤 문항은 지우지 않고 그 언어로 돌아오면 다시 적용합니다.

## 설문 이름 입력과 문항 자동 읽어주기

- 설문 첫 문항 화면에서 **이름 또는 별명**(선택, 최대 8자)을 입력할 수 있고, 입력한 이름은 결과 카드에 `○○님의 카드`(영어 `○○'s card`)로 표시됩니다. 이름을 비우면 카드의 이름 줄은 숨겨집니다.
- 문항 읽어주기(Web Speech API)는 각 문항을 **처음 볼 때 1회 자동으로** 읽어줍니다. `이전`/`다음 문항`으로 돌아온 문항은 다시 읽지 않고, `처음부터 다시`를 누르면 다시 처음부터 읽습니다.
- **읽어주기 끄기** 버튼을 누르면 현재 읽기를 멈추고 앞으로 자동으로 읽지 않습니다(설정 `autoRead: false`로 저장, 버튼은 `읽어주기 켜기`로 바뀜). 자동 읽어주기를 꺼도 수동 `문항 읽어주기` 버튼으로 현재 문항을 다시 들을 수 있습니다.

## 학급 분포 확장 기능

- **실행 취소**: 분포를 바꾼 직전 상태를 메모리에 최대 20단계 보관합니다(빠른 집계·인원 수정·예시 분포·스냅샷 불러오기·백업 복원·초기화·결과 추가/취소). 새로고침하면 기록이 사라지고, 실시간 집계 반영(`applyLiveCounts`)은 실행 취소 대상에 쌓지 않습니다.
- **예시 분포로 미리보기**: 18명 예시 분포(설계 문서 예시와 같은 값)를 불러와 수업 전에 칠판 모드·인쇄·토론 질문을 연습할 수 있습니다. 이미 분포가 있으면 2차 확인을 거치며 실행 취소할 수 있습니다.
- **스냅샷 보관함**: 지금 분포를 이름과 함께 저장(이름이 비면 `M. D. 분포`)하고 최대 10개까지 보관합니다. 불러오기(현재 분포가 있으면 확인)와 삭제(확인)를 지원합니다.
- **백업/복원(JSON)**: 학급 카운트·학급 인원·스냅샷·환경 실험을 `study-character-class-backup_YYYYMMDD.json`으로 내려받아 다른 기기에서 불러옵니다. 형식(`app: study-character-card`, `kind: class-backup`, `version: 1`)이 다르거나 손상된 항목은 거부·정리하고, 학급 인원이 집계 인원보다 작으면 집계 인원으로 올립니다.
- **이번 주 우리 반 환경 실험**: 프리셋(조용한 10분·짝에게 5분 설명 등) 또는 직접 입력(2~40자)으로 정하고, 칠판 모드·홈·인쇄 자료 대화상자 기본값에 반영됩니다. 일주일 뒤 돌아볼 시간이 되면 배지로 알리고, 한 줄 회고와 함께 `해냈어요` / `일주일 더 해볼래요`(+7일) / 다른 실험 고르기로 이어집니다.
- **인쇄물·포스터 QR**: `public/app-qr.svg`(운영 주소 QR)를 포스터(화면 하단·인쇄)와 인쇄 전용 시트(활동지·환경 실험 카드·가정 안내문·시험 기간 루틴) 푸터에 넣습니다. 칠판 모드에서는 숨깁니다.

## 학급 맞춤 문항(로컬)

- 학급 분포 → 분포 관리 → **학급 맞춤 문항(JSON)**.
- **현재 콘텐츠 JSON 내려받기**(`study-character-content.json`) → 문항·유형 문구 수정 → **편집한 JSON 불러오기**.
- `validateContentPack`(문항 9·축별 정/역, 유형 8·조합, 길이·문장 수·맺음말·금칙어·면책 문구·`easyText`)을 통과해야 합니다. 통과하면 2차 확인 후 이 기기에만 저장하고 화면을 새로 불러옵니다. 실패하면 오류 목록을 보여 주고 적용하지 않습니다.
- 문항 수·축·유형 코드 같은 구조는 그대로 두고 문구만 바꾸는 것을 권장합니다. 구조(축·코드)를 바꾸면 예전 결과가 '이전 버전'으로 보이거나 유형이 맞지 않을 수 있습니다.
- **기본 콘텐츠로 되돌리기**로 저장된 맞춤 문항을 지우고 기본 팩으로 돌아갑니다. 데이터 초기화도 함께 지웁니다.
- 저장된 값이 손상되면 앱 시작 시 조용히 삭제하고 기본 콘텐츠로 동작합니다.

## 여러 기기 실시간 학급 분포(선택 설정)

기본 빌드는 네트워크 요청 0건(`connect-src 'none'`)의 한 기기 집계로 완전하게 동작합니다. 여러 기기에서 동시에 모으고 싶을 때만 아래를 설정합니다.

1. Supabase 프로젝트를 만들고 [`docs/supabase/0001_class_rooms.sql`](docs/supabase/0001_class_rooms.sql)을 적용합니다(테이블 `class_rooms`·`class_submissions`, RLS 정책 없음, `security definer` RPC `class_create_room`·`class_add_type`·`class_tally`·`class_close_room`, `anon` 실행 권한, 24시간 만료).
2. `.env.example`을 참고해 빌드 환경에 `VITE_SUPABASE_URL`(https)과 `VITE_SUPABASE_ANON_KEY`를 넣습니다. 빌드 시 CSP `connect-src`가 `'self' <Supabase origin>`으로만 열립니다.
3. 교사는 학급 분포 → **여러 기기로 모으기** → **실시간 방 열기**(6자리 코드, 참여 링크·QR, 4초 폴링, 방 닫기). 학생은 링크(`#/join?code=CODE`)나 QR로 들어가 테스트를 마친 뒤 결과 화면에서 **실시간 분포에 익명으로 보내기**를 누릅니다.
4. 보내는 데이터는 방 코드·랜덤 익명 voter ID·유형 코드뿐입니다(이름·점수·답변·별명·기기 정보 없음). 실시간 집계는 로컬 분포에 반영되어 칠판 모드·인쇄·스냅샷이 그대로 동작하고, 연결이 실패하면 마지막 분포를 유지하며 한 기기 집계로 계속할 수 있습니다.
5. 클라이언트·SQL은 단위 테스트(fetch 모의)로 검증되어 있으며, 실제 Supabase 프로젝트에서의 적용·다중 기기 확인은 배포 후 [`docs/QA-CHECKLIST.md`](docs/QA-CHECKLIST.md)의 수동 점검으로 남겨 두었습니다.

## 폴더 구조

```
├── index.html                   # 메타·OG/Twitter·PWA 배너·저장 안내
├── vite.config.ts               # CSP(빌드 전용, 실시간 설정 시 connect-src 제한 허용), PWA(prompt 업데이트), BASE_PATH
├── vitest.config.ts
├── playwright.config.ts
├── biome.json                   # Biome 린트·포맷 설정
├── lighthouserc.json            # Lighthouse CI 예산
├── .env.example                 # 실시간 방(선택) 환경 변수 예시
├── public/
│   ├── favicon.svg
│   ├── manifest.webmanifest
│   ├── og-image.png             # 1200×630 공유 미리보기
│   ├── app-qr.svg               # 앱 주소 QR (빌드 스크립트로 생성)
│   ├── robots.txt, sitemap.xml
│   └── icons/
├── scripts/
│   ├── validate-content.mjs     # 콘텐츠팩 검증 (prebuild, 언어별 규칙)
│   ├── check-bundle.mjs         # 초기 gzip 150KB·CSP(기본/실시간 모드)·PWA·OG·QR 산출물 점검
│   ├── generate-icons.mjs       # 아이콘·OG 이미지 생성
│   └── generate-qr.mjs          # 앱 QR(app-qr.svg) 생성
├── src/
│   ├── main.ts                  # 라우팅·설정 적용·맞춤 문항 복원·PWA UI·저장 불가 안내
│   ├── app/{router,store,pwa}.ts
│   ├── domain/
│   │   ├── types, content, scoring, distribution, nickname, experiments, comparison
│   │   ├── test-progress.ts     # 진행 중 답변 초안 정규화
│   │   ├── class-experiment.ts  # 이번 주 환경 실험
│   │   ├── snapshots.ts         # 분포 스냅샷
│   │   ├── backup.ts            # 학급 분포 백업/복원
│   │   ├── trend.ts             # 세 축 변화 그래프 데이터
│   │   ├── calendar.ts          # 돌아보기 일정 .ics
│   │   ├── share-code.ts        # 결과 카드 QR/링크 코드
│   │   ├── exam-routine.ts      # 시험 기간 루틴 검증
│   │   └── lesson-timer.ts      # 수업 타이머 계산
│   ├── i18n/index.ts            # 지원 언어·언어별 문장 규칙·쉬운 말 문항 선택
│   ├── data/{content.json,content.en.json,updates.ts,teacher-content.ts,exam-routine.ts}
│   ├── ui/                      # home, test, result, result-card, share, share-qr-dialog, qr,
│   │                            # experiments, class-distribution, quick-tally, live-room-panel,
│   │                            # teacher-guide, lesson-timer, print-materials, content-editor,
│   │                            # exam-routine, join, app-qr, settings, dialogs, stamp, icons, toast, dom,
│   │                            # updates(업데이트 내역 팝업)
│   ├── realtime/room.ts         # 실시간 방 설정 감지·Supabase RPC 클라이언트(기본 꺼짐)
│   ├── storage/local.ts
│   ├── styles/                  # tokens, components, chrome, layout, home, test, result-card,
│   │                            # result, class, modals, responsive, motion, print,
│   │                            # v1-1-features, v1-1-responsive, contrast, print-sheets,
│   │                            # v1-2-features, v1-2-print, v1-3-features (main.css가 @import 진입점)
│   ├── styles/main.css
│   └── vite-env.d.ts
├── tests/
│   ├── unit/                    # 16개 파일 (scoring, content, distribution, storage, experiments,
│   │                            # comparison, test-progress, class-records, trend, calendar,
│   │                            # share-code, live-room, exam-routine, lesson-timer, i18n, updates)
│   └── e2e/{character-card.spec.ts,v1-2.spec.ts,v1-3.spec.ts,mobile-save.spec.ts,visual.spec.ts}
└── docs/
    ├── design/study-character-card.md
    ├── implementation-plan-2026-12-24.md
    ├── implementation-plan-v1.2.md
    ├── implementation-plan-v1.3.md
    ├── supabase/0001_class_rooms.sql
    ├── QA-CHECKLIST.md
    ├── PILOT-GUIDE.md
    └── UPDATELOG.md
```

## 디자인 메모

- 방향: "학교 인쇄실 리소그래프(zine) + 공부 카드". 종이 노란 바탕(`#EDE4CF`), 코발트 잉크(`#1F44D6`), 형광 노랑, 산호색 포인트, 하프톤 점, 살짝 기울인 카드와 테이프, 하드 오프셋 그림자.
- 글꼴: 외부 폰트 없이 시스템 폰트만 사용합니다.
- CSS는 역할별 파일(`src/styles/*.css`)로 나누고 `main.css`가 순서대로 `@import`합니다. 빌드에서는 하나의 CSS(`dist/assets/style-*.css`)로 합쳐집니다.
- 카드 도장: 3축 조합을 하나의 "공부 친구" SVG로 그립니다. 카드 테마 3종은 카드 안에서만 색이 바뀌며 본문 대비 4.5:1 이상을 유지합니다.
- 결과 카드의 테마 3종과 홈 320px, 예시 분포 학급 화면은 스크린샷 시각 회귀로 고정합니다.

## 접근성

- 각 문항은 `<fieldset><legend>` 안의 네이티브 라디오 4개, 문항 변경 시 `aria-live` 알림과 fieldset 초점 이동. 진행 초안 안내는 `role="status"`입니다.
- 키보드: Tab으로 라디오 진입, Space/Enter로 선택·자동 이동, 방향키로 탐색하면 자동 이동 대신 `다음 문항` 버튼 표시(Enter로 이동). `이전`으로 돌아온 문항은 답을 유지한 채 `다음 문항`으로 넘어갈 수 있습니다.
- 문항 읽어주기: 브라우저 음성 합성(Web Speech API)으로 현재 문항(쉬운 말 문항 설정 시 쉬운 문장)을 읽고, 다시 누르거나 문항을 넘기면 멈춥니다.
- 변화 그래프는 시각 SVG와 함께 축별 점수 변화를 문장(`sr-only`)으로 제공합니다. QR 상자·QR 그림은 `role="img"`와 이름을 가집니다.
- 시험 루틴 체크리스트는 네이티브 체크박스(48px 행), 수업 타이머는 `role="timer"`과 단계 변경 `announce`를 사용합니다. 대화상자는 네이티브 `<dialog>`와 2차 확인을 사용합니다.
- axe 자동 검사(E2E)에 v1.2 신규 화면·대화상자(시험 루틴·참여 화면·맞춤 문항·타이머·QR 전달·학급 확장 패널)를 포함했고, 수동 실기기 체크리스트는 `docs/QA-CHECKLIST.md`에 있습니다.

## 개인정보 · 보안

- 기본 빌드의 `index.html` CSP: `default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data: blob:; font-src 'self'; connect-src 'none'; worker-src 'self'; manifest-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'`.
- 실시간 방 설정 빌드에서만 `connect-src`가 `'self' <VITE_SUPABASE_URL의 https origin>`으로 열립니다. `check-bundle.mjs`가 두 모드를 모두 점검합니다.
- 별명·회고·맞춤 문항 검증 메시지는 `textContent` 또는 이스케이프로만 렌더합니다.
- QR 결과 코드(`scc1.<base64url>`)에는 유형·점수·날짜·테마·말투와 사용자가 ‘별명 포함’을 고른 경우에만 별명이 담깁니다. 링크를 아는 사람은 카드를 볼 수 있으며 서버에 저장되지 않습니다. 잘못된 코드·점수와 유형이 맞지 않는 링크는 열지 않습니다.
- PNG 저장은 `html-to-image`, QR은 `qrcode`(둘 다 MIT)를 필요할 때만 동적으로 불러옵니다. 웹폰트 임베드를 끄고(`skipFonts`) 시스템 폰트만 사용합니다.
- 서비스 워커는 `prompt` 방식입니다. 새 버전이 준비되면 배너로 알리고 `새로고침`을 누를 때만 활성화합니다.
- 결과를 학생의 성적·행동 평가·상담 기록에 넣지 말라는 교사용 안내를 설정·수업 가이드·홈 하단에 표시합니다.

## 배포 (GitHub Pages)

`.github/workflows/deploy.yml`이 `main` 브랜치 푸시 시 GitHub Pages로 배포합니다. 배포 주소: <https://wbmaker2.github.io/study-character-card/>

- `build` 작업: Biome 검사 → 콘텐츠 검증 → 타입 검사 → 단위 테스트 → `BASE_PATH=/${{ github.event.repository.name }}/` 빌드 → 번들/CSP/PWA/QR 산출물 점검
- `e2e` 작업: Playwright Chromium 설치 후 `npm run test:e2e` (35개 시나리오, 시각 회귀 8개는 기본 건너뜀)
- `lighthouse` 작업: Chromium 설치 → 빌드 → Lighthouse CI
- `deploy` 작업: `build`·`e2e`·`lighthouse`가 모두 통과해야 배포
- `BASE_PATH` 하위 경로 빌드를 지원하며, 로컬 확인: `BASE_PATH=/저장소이름/ npm run build && BASE_PATH=/저장소이름/ npm run check:bundle`
- 실시간 방을 쓰려면 저장소/배포 환경에 `VITE_SUPABASE_URL`·`VITE_SUPABASE_ANON_KEY`를 빌드 환경 변수로 넣습니다(없으면 기본 빌드와 동일).

### 배포 후 수동 확인

- `docs/QA-CHECKLIST.md`의 수동 실기기 점검(특히 iPhone·Android 실제 기기에서 `사진함에 저장` → 공유 시트의 ‘이미지 저장’으로 사진 앱 저장 확인, `.ics` 캘린더 추가, QR 스캔으로 다른 기기에서 카드 열기, 인쇄물 QR 인식, 학교 태블릿, 인쇄 미리보기, 업데이트 배너, 학교 네트워크 접속, 실시간 방 설정 빌드의 다중 기기 참여, **업데이트 내역 팝업·영어 전환·문항 자동 읽어주기/끄기·설문 이름 입력과 카드 표시**)을 확인합니다.
- vibehong.shop 아카이브 등록은 관리자 계정이 필요해 자동 배포 범위에 넣지 않았습니다. 이미지가 바뀌면 `npm run icons`로 `og-image.png`·아이콘·`app-qr.svg`를 다시 생성합니다(운영 주소가 바뀌면 `scripts/generate-qr.mjs`의 `APP_URL` 수정).

## 라이선스

- 앱 코드·콘텐츠: 프로젝트 소유자
- [`html-to-image`](https://github.com/bubkoo/html-to-image), [`qrcode`](https://github.com/soldair/node-qrcode): MIT
- 개발 도구(Vite, Vitest, Playwright, vite-plugin-pwa, sharp, Biome, Lighthouse CI): 각 패키지의 라이선스를 따릅니다.
