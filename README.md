# 공부 캐릭터 카드 (Study Character Card)

9문항으로 나의 공부 습관 캐릭터 카드를 만들고, 우리 반 친구들의 유형 분포를 함께 보며 공부 환경을 이야기하는 정적 웹 앱(PWA)입니다.

- 재미로 보는 공부 습관 힌트이며, 학습 능력·성격·진로 적성을 진단하는 검사가 아닙니다.
- 이름·학교·학년·연락처를 묻지 않고, 서버·API·분석 도구 없이 브라우저 안에서만 동작합니다.
- 설계 문서: [`docs/design/study-character-card.md`](docs/design/study-character-card.md)
- 업데이트 내역: [`docs/UPDATELOG.md`](docs/UPDATELOG.md)

## 핵심 기능 (Phase 1~3)

| 영역 | 내용 |
| --- | --- |
| 테스트 | 9문항 × 4선택지(전혀 아니야~아주 그래), 축별 정문항 2·역문항 1, 3축 0~9점, 8유형 |
| 문항 화면 | 진행률 `3 / 9`, 남은 문항 수, `이전`으로 답 변경, 선택 후 0.2초 뒤 자동 이동(모션 줄이기 시 즉시), 방향키 탐색 시 `다음 문항` 버튼 |
| 결과 카드 | 유형 코드·이름·별명·설명, 3축 위치 막대와 점수, 강점 3·주의점 2·공부 팁 3·오늘 해볼 실험·함께 공부 팁·면책 문구 |
| 카드 꾸미기 | 별명(선택, 최대 8자, 이모지·줄바꿈 불가, HTML은 텍스트로만 렌더), 카드 테마 3종(기본/노을/숲), 날짜 표시 선택 |
| 저장·공유 | PNG 저장(`study-character_{TYPE}_{YYYYMMDD}.png`, 720px 폭 2배 해상도), 인쇄(PDF, 카드 1장 A4), 텍스트 요약 복사, Web Share API 지원 시 이미지 공유 |
| 지난 결과 | 이 기기에 최근 5개까지 저장(유형 코드·세 축 점수·날짜만, 답변 원문·별명 미저장), 이전 버전 결과 안내 |
| 학급 분포 | 손들기 빠른 집계(유형별 +/−·숫자 직접 입력), 이어서 하기(결과 화면에서 익명 추가/취소, 다음 학생 시작 시 답·별명 초기화), 3명 이상 최대잔여법 퍼센트(합 100), 2명 이하 개수만 표시, 축별 분포, 토론 질문 2개, 학급 인원 수정, 초기화 2차 확인, 인쇄 |
| 설정 | 모션 줄이기, 글자 크기(기본/크게 1.25배), 데이터 초기화(2차 확인), 면책·교사용 안내·버전 |
| PWA | 앱 셸 오프라인 캐시, 매니페스트·아이콘, 첫 방문 후 네트워크 없이 전체 동작 |
| 개인정보 | Phase 1 네트워크 요청 0건, 엄격한 CSP(`connect-src 'none'`), 외부 폰트·CDN 없음 |

### 3축과 8유형

| 축 | 5~9점(앞쪽) | 0~4점(뒤쪽) |
| --- | --- | --- |
| 공부 시간대 `morning` | 아침 `M` | 저녁 `E` |
| 진행 방식 `planner` | 계획 `P` | 즉흥 `I` |
| 공부 환경 `together` | 함께 `T` | 혼자 `S` |

`MPS` 고요한 아침 설계자 · `MPT` 햇살 아침 메이트 · `MIS` 아침 번개 탐험가 · `MIT` 아침 왁자지껄 러너 · `EPS` 밤의 조용한 전략가 · `EPT` 달빛 스터디 플래너 · `EIS` 심야 번개 몰입러 · `EIT` 불꽃 마감 메이트

축 점수는 항상 왼쪽(아침·계획·함께) 성향의 0~9점입니다. 카드에는 가까운 쪽을 앞세워 `아침 쪽 6/9`, 뒤쪽 성향이 가까우면 `즉흥 쪽 · 계획 3/9`처럼 어느 쪽 점수인지 함께 적습니다.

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
npm run check          # 콘텐츠 검증 → 타입 검사 → 단위 테스트 → 빌드 → 번들/CSP/PWA 점검
npm run test:unit      # Vitest 단위 테스트
npm run test:e2e       # Playwright E2E (pretest:e2e에서 빌드 자동 실행)
npm run validate:content
npm run check:bundle
npm run icons          # public/icons/*.png, public/favicon.svg 다시 생성
```

- E2E를 처음 실행할 때는 Playwright 브라우저를 한 번 설치해야 합니다: `npx playwright install chromium`
- E2E는 빌드 결과물(`vite preview`, 127.0.0.1:4173)을 대상으로 합니다.
- 단위 테스트는 채점·콘텐츠 검증·분포 계산·저장소를 다루고, E2E는 시작→9문항→결과, 이전/답 변경, 꾸미기, PNG 다운로드, 요약 복사·인쇄 스타일, 학급 분포 추가/취소·집계·인원 수정·초기화, 새로고침·오프라인 유지, 키보드 완주·모션 줄이기, 설정·데이터 초기화를 확인합니다.

## 콘텐츠 수정

문항과 8유형 콘텐츠는 [`src/data/content.json`](src/data/content.json)에 분리되어 있습니다.

- 문항 9개(축별 정문항 2·역문항 1), 문항 길이 12~45자, 평서문, 중복 금지
- 유형 8개(코드 중복 금지, 8개 조합 모두 존재), 설명 2~3문장, 강점 3·주의점 2·팁 3
- 금칙어(능력 비하·성별 고정관념·진단/치료 표현), 길이 제한, 면책 문구에 "진단" 포함 여부 검사
- `npm run build` 전에 `scripts/validate-content.mjs`가 자동 실행되며, 하나라도 어기면 빌드되지 않습니다.

`version`을 올릴 때는 저장된 지난 결과의 버전 확인 로직(`src/domain/scoring.ts`, `src/storage/local.ts`, `src/ui/result.ts`)도 함께 손봐 주세요. 현재 버전과 맞지 않는 지난 결과는 "지난 결과는 이전 버전이에요"로 안내합니다.

## 저장 데이터 (`localStorage`, 네임스페이스 `study-character:v1`)

| 키 | 값 |
| --- | --- |
| `study-character:v1:myResults` | 최근 결과 최대 5개 (`typeCode`, `scores`, `answeredAt`, `contentVersion`만) |
| `study-character:v1:classCounts` | `{ counts: Record<TypeCode, number>, total, updatedAt }` — 익명 유형 카운트와 학급 인원 |
| `study-character:v1:settings` | `{ theme, fontSize, reducedMotion, nickname }` |
| `study-character:v1:lastNickname` | 마지막 별명(삭제 가능). `다음 학생 시작`과 데이터 초기화 때 비워집니다. |
| `study-character:v1:session` (`sessionStorage`) | 현재 결과 카드와 학급 분포 추가 여부(탭을 닫으면 사라짐) |

- 테스트 답변 원문은 메모리에만 두며 저장하지 않습니다.
- 학급 인원(`total`)은 0이면 제한 없음, 1~99이면 그 인원을 넘겨 집계할 수 없습니다. 이미 집계된 인원보다 작게 줄일 수 없습니다.
- `다음 학생 시작`은 현재 결과 세션과 별명을 지우고 시작 화면으로 돌아갑니다. 학급 카운트와 지난 결과는 유지됩니다.

## 폴더 구조

```
├── index.html
├── vite.config.ts               # CSP(빌드 전용), PWA, 버전 정의, BASE_PATH
├── vitest.config.ts
├── playwright.config.ts
├── public/
│   ├── favicon.svg
│   ├── manifest.webmanifest
│   └── icons/                   # 192·512·maskable·apple-touch 아이콘
├── scripts/
│   ├── validate-content.mjs     # 콘텐츠팩 검증 (prebuild)
│   ├── check-bundle.mjs         # 초기 gzip 150KB 예산, CSP, PWA 산출물 점검
│   └── generate-icons.mjs
├── src/
│   ├── main.ts                  # 라우팅·설정 적용·서비스 워커 등록
│   ├── app/{router,store}.ts
│   ├── domain/{types,content,scoring,distribution,nickname}.ts
│   ├── data/content.json
│   ├── ui/                      # home, test, result, result-card, share, class-distribution,
│   │                            # quick-tally, settings, dialogs, stamp, icons, toast, dom
│   ├── storage/local.ts
│   ├── realtime/room.ts         # Phase 4(선택) 연결 지점 — 현재 로컬 모드
│   ├── styles/main.css
│   └── vite-env.d.ts
├── tests/
│   ├── unit/{scoring,content,distribution,storage}.test.ts
│   └── e2e/character-card.spec.ts
└── docs/
    ├── design/study-character-card.md
    └── UPDATELOG.md
```

## 디자인 메모

- 방향: "학교 인쇄실 리소그래프(zine) + 공부 카드". 종이 노란 바탕(`#EDE4CF`), 코발트 잉크(`#1F44D6`), 형광 노랑, 산호색 포인트, 하프톤 점, 살짝 기울인 카드와 테이프, 하드 오프셋 그림자.
- 글꼴: 외부 폰트 없이 시스템 폰트만 사용합니다. 명조 계열 디스플레이(`AppleMyungjo`/`Batang`/`Times New Roman`), 산세리프 본문(`Apple SD Gothic Neo`/`Malgun Gothic`/`Noto Sans KR`), 모노 코드(`SF Mono`/`Menlo`/`Consolas`).
- 카드 도장: 3축 조합을 하나의 "공부 친구" SVG로 그립니다. 시간대(해/달) × 진행 방식(체크리스트/번개) × 환경(헤드폰/친구)이 조합마다 달라집니다.
- 카드 테마 3종은 카드 안에서만 색이 바뀌며, 본문 대비 4.5:1 이상을 유지합니다.
- `prefers-reduced-motion` 또는 설정의 '모션 줄이기'에서 모든 애니메이션·전환·펄스가 꺼집니다.

## 접근성

- 각 문항은 `<fieldset><legend>` 안의 네이티브 라디오 4개, 문항 변경 시 `aria-live` 알림과 fieldset 초점 이동.
- 키보드: Tab으로 라디오 진입, Space/Enter로 선택·자동 이동, 방향키로 탐색하면 자동 이동 대신 `다음 문항` 버튼 표시(Enter로 이동). `이전`으로 돌아온 문항은 답을 유지한 채 `다음 문항`으로 넘어갈 수 있습니다.
- 결과 제목에 초점을 옮겨 스크린리더가 유형 이름을 먼저 읽고, 3축 막대 옆에 `아침 쪽 6/9` 같은 문장과 별도 점수 표를 함께 제공합니다.
- 모든 버튼 최소 48×48px, 320px 폭·200% 확대·글자 크기 1.25배에서 가로 스크롤 없이 동작합니다.
- 대화상자는 네이티브 `<dialog>`를 사용하며, 파괴적 동작은 2차 확인과 함께 기본 초점을 '취소'에 둡니다.
- 사람에 의한 최종 QA(실제 초등 고학년 낭독, VoiceOver/NVDA, 실제 기기 인쇄)는 배포 전에 한 번 더 확인해 주세요.

## 개인정보 · 보안

- 빌드된 `index.html`에만 CSP 메타 태그를 넣습니다: `default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data: blob:; font-src 'self'; connect-src 'none'; worker-src 'self'; manifest-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'`.
- 별명은 삽입 후 `textContent`로만 렌더하며, `<b>별</b>` 같은 입력도 글자 그대로 표시됩니다.
- PNG 저장은 `html-to-image`(MIT)를 저장 버튼을 처음 누를 때만 동적으로 불러옵니다. 웹폰트 임베드를 끄고(`skipFonts`) 시스템 폰트만 사용해 외부 전송이 없습니다.
- 결과를 학생의 성적·행동 평가·상담 기록에 넣지 말라는 교사용 안내를 설정에 표시합니다.

## 배포 (GitHub Pages)

`.github/workflows/deploy.yml`이 `main` 브랜치 푸시 시 GitHub Pages로 배포합니다. 배포 주소: <https://wbmaker2.github.io/study-character-card/>

- `build` 작업: 콘텐츠 검증 → 타입 검사 → 단위 테스트 → `BASE_PATH=/${{ github.event.repository.name }}/` 빌드 → 번들/CSP/PWA 점검
- `e2e` 작업: Playwright Chromium 설치 후 `npm run test:e2e` (10개 시나리오)
- `deploy` 작업: `build`와 `e2e`가 모두 통과해야 배포
- `BASE_PATH=/${{ github.event.repository.name }}/`로 빌드하므로 하위 경로 배포에서도 자산·매니페스트·서비스 워커가 동작합니다.
- 로컬에서 하위 경로 빌드를 확인하려면: `BASE_PATH=/저장소이름/ npm run build && BASE_PATH=/저장소이름/ npm run check:bundle`

## Phase 4(선택) 실시간 학급 분포

이 빌드는 Phase 1~3(서버 없는 로컬 우선 앱)을 완성한 상태입니다. 여러 기기에서 익명 유형을 모으는 Phase 4는 선택 기능이며, Supabase 프로젝트·RPC(`class_add_type`, `class_tally`)·RLS·24시간 만료 정책이 준비되어야 합니다. 연결 지점은 `src/realtime/room.ts`에 주석으로 정리해 두었고, 현재는 항상 "한 기기 집계"로 동작합니다. Phase 4를 켜면 CSP의 `connect-src`를 Supabase origin으로 빌드 시점에 맞춰 열어야 합니다.

## 라이선스

- 앱 코드·콘텐츠: 프로젝트 소유자
- [`html-to-image`](https://github.com/bubkoo/html-to-image): MIT
- 개발 도구(Vite, Vitest, Playwright, vite-plugin-pwa, sharp): 각 패키지의 라이선스를 따릅니다.
