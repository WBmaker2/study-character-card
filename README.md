# 공부 캐릭터 카드 (Study Character Card)

9문항으로 나의 공부 습관 캐릭터 카드를 만들고, 우리 반 친구들의 유형 분포를 함께 보며 공부 환경을 이야기하는 정적 웹 앱(PWA)입니다.

- 재미로 보는 공부 습관 힌트이며, 학습 능력·성격·진로 적성을 진단하는 검사가 아닙니다.
- 이름·학교·학년·연락처를 묻지 않고, 서버·API·분석 도구 없이 브라우저 안에서만 동작합니다.
- 설계 문서: [`docs/design/study-character-card.md`](docs/design/study-character-card.md)
- v1.1.0 구현 계획: [`docs/implementation-plan-2026-12-24.md`](docs/implementation-plan-2026-12-24.md)
- QA 체크리스트: [`docs/QA-CHECKLIST.md`](docs/QA-CHECKLIST.md)
- 학급 파일럿·Think-aloud 운영 키트: [`docs/PILOT-GUIDE.md`](docs/PILOT-GUIDE.md)
- 업데이트 내역: [`docs/UPDATELOG.md`](docs/UPDATELOG.md)

## 핵심 기능 (v1.1.0)

| 영역 | 내용 |
| --- | --- |
| 테스트 | 9문항 × 4선택지, 축별 정문항 2·역문항 1, 3축 0~9점, 8유형. 문항 읽어주기(Web Speech API, 지원 브라우저), 평소의 나 기준·상황에 따라 달라질 수 있다는 안내 |
| 문항 화면 | 진행률 `3 / 9`, 남은 문항 수, `이전`으로 답 변경, 선택 후 0.2초 뒤 자동 이동(모션 줄이기 시 즉시), 방향키 탐색 시 `다음 문항` 버튼 |
| 결과 카드 | 유형 코드·이름·별명·설명, 3축 위치 막대, **가까운 쪽 점수와 양쪽 점수 병기**, 강점 3·주의점 2·공부 팁 3·오늘 해볼 실험·함께 공부 팁·면책 문구 |
| 설명 말투 | `기본 (초·중)` / `중·고등` 선택. 설명·팁·실험·함께 팁 문구가 말투에 맞게 바뀌며 카드·요약·실험 저장에 반영 |
| 오늘 해볼 실험 → 돌아보기 | 결과 카드에서 실험을 실험 노트에 저장 → 3일 뒤 홈 리마인더 → 한 줄 회고와 함께 `해냈어요` / `조금 더 해볼래요`(2일 연기) / 삭제. `#/experiments` 실험 노트 |
| 지난 결과 | 최근 5개 저장(유형 코드·세 축 점수·날짜만, 답변 원문·별명 미저장), 이전 결과와 3축 비교, 개별 삭제, 이전 버전 결과 안내 |
| 카드 꾸미기·저장 | 별명(선택, 최대 8자, 이모지·줄바꿈 불가, HTML은 텍스트로만 렌더), 카드 테마 3종(기본/노을/숲), 날짜 표시 선택. PNG 저장(`study-character_{TYPE}_{YYYYMMDD}.png`, 720px 폭 2배 해상도), A4 인쇄, 텍스트 요약 복사, Web Share API 지원 시 이미지 공유 |
| 학급 분포 | 손들기 빠른 집계(+/−·숫자 입력), 이어서 하기(결과 화면에서 익명 추가/취소, 다음 학생 시작 시 답·별명 초기화), 3명 이상 최대잔여법 퍼센트(합 100), 2명 이하 개수만 표시, 축별 분포, 토론 질문 2개, 학급 인원 수정, 초기화 2차 확인 |
| 교사 수업 패키지 | **수업 가이드**(30초 안내·익명 손들기 팁·20~30분/40분 흐름·대화 문장), **칠판 모드**(편집 숨김·확대), **분포 편집 잠금**(실수 방지, 탭 세션 유지), **인쇄 자료 4종**(분포 포스터·토론 활동지·환경 실험 카드(프리셋/직접 입력)·가정 안내문) |
| 설정 | 모션 줄이기, 글자 크기(기본/크게 1.25배), 설명 말투, 앱 설치·오프라인 상태, 데이터 초기화(2차 확인), 면책·교사용 안내·버전 |
| PWA | 오프라인 캐시, 오프라인 준비 상태 표시, 새 버전 준비 시 배너 안내 후 `새로고침`, 홈 화면 설치 유도, 매니페스트·아이콘 |
| 발견성 | Open Graph·Twitter 미리보기, OG 이미지(`og-image.png`), canonical, `robots.txt`, `sitemap.xml` |
| 개인정보 | 네트워크 요청 0건, 엄격한 CSP(`connect-src 'none'`), 외부 폰트·CDN 없음, 저장 불가 환경 안내 |

### 3축과 8유형

| 축 | 5~9점(앞쪽) | 0~4점(뒤쪽) |
| --- | --- | --- |
| 공부 시간대 `morning` | 아침 `M` | 저녁 `E` |
| 진행 방식 `planner` | 계획 `P` | 즉흥 `I` |
| 공부 환경 `together` | 함께 `T` | 혼자 `S` |

`MPS` 고요한 아침 설계자 · `MPT` 햇살 아침 메이트 · `MIS` 아침 번개 탐험가 · `MIT` 아침 왁자지껄 러너 · `EPS` 밤의 조용한 전략가 · `EPT` 달빛 스터디 플래너 · `EIS` 심야 번개 몰입러 · `EIT` 불꽃 마감 메이트

**축 점수 읽기**: 저장·계산·비교에 쓰는 원점수는 항상 왼쪽(아침·계획·함께) 성향 기준 0~9점입니다. 화면에는 가까운 쪽에서 센 점수(`즉흥 쪽 6/9`)와 양쪽 점수(`계획 3 · 즉흥 6`)를 함께 적어 뜻이 헷갈리지 않게 했습니다. 예를 들어 planner 원점수가 3이면 막대는 왼쪽에서 3/9 위치(즉흥 쪽에 가까움)이고, 표시는 `즉흥 쪽 6/9` · `계획 3 · 즉흥 6`입니다.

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
npm run test:unit      # Vitest 단위 테스트 (6개 파일)
npm run test:e2e       # Playwright E2E 16개 (pretest:e2e에서 빌드 자동 실행)
npm run lighthouse     # Lighthouse CI (로컬 실행 시 Chrome 필요, CI에서 자동 실행)
npm run validate:content
npm run check:bundle
npm run icons          # public/icons/*.png, public/favicon.svg, public/og-image.png 다시 생성
```

- E2E를 처음 실행할 때는 Playwright 브라우저를 한 번 설치해야 합니다: `npx playwright install chromium`
- E2E는 빌드 결과물(`vite preview`, 127.0.0.1:4173)을 대상으로 합니다.
- 단위 테스트는 채점·콘텐츠 검증(기본/중·고등)·분포·비교·실험 노트·저장소를 다룹니다.
- E2E는 핵심 흐름, 이전/답 변경, 꾸미기, 말투·실험 노트·홈 리마인더, 비교·이전 버전·삭제, PNG 다운로드, 요약 복사·인쇄 스타일, 학급 집계·인원 수정·초기화, 새로고침·오프라인 유지, 수업 가이드·칠판 모드·편집 잠금·인쇄 자료, 문항 읽어주기, 결과 카드·인쇄 자료 4종 PDF 쪽수(각 1장), 키보드 완주·모션 줄이기, 설정·데이터 초기화, axe 자동 접근성 검사를 확인합니다.
- Lighthouse CI는 접근성·모범 사례·SEO 0.9 이상을 오류로, 성능 0.85 이상을 경고로 검사합니다.

## 콘텐츠 수정

문항과 8유형 콘텐츠는 [`src/data/content.json`](src/data/content.json)에 분리되어 있습니다.

- 문항 9개(축별 정문항 2·역문항 1), 문항 길이 12~45자, 평서문, 중복 금지
- 유형 8개(코드 중복 금지, 8개 조합 모두 존재), 설명 2~3문장, 강점 3·주의점 2·팁 3
- 각 유형의 `senior` 객체: 중·고등 말투의 설명(2~3문장)·팁 3·오늘의 실험·함께 팁. 기본 문구와 같은 길이·맺음말·금칙어 규칙으로 검증
- 금칙어(능력 비하·성별 고정관념·진단/치료 표현), 길이 제한, 면책 문구에 "진단" 포함 여부 검사
- `npm run build` 전에 `scripts/validate-content.mjs`가 자동 실행되며, 하나라도 어기면 빌드되지 않습니다.
- 교사용 가이드·인쇄 자료 문구는 [`src/data/teacher-content.ts`](src/data/teacher-content.ts)에 있습니다.

`version`을 올릴 때는 저장된 지난 결과의 버전 확인 로직(`src/domain/scoring.ts`, `src/storage/local.ts`, `src/ui/result.ts`)을 함께 손봐 주세요. 현재 버전과 맞지 않는 지난 결과는 목록에서 "지난 결과는 이전 버전이에요"로 표시되고, 카드 열기 화면에서도 이전 버전 안내를 보여 줍니다.

## 저장 데이터 (`localStorage`, 네임스페이스 `study-character:v1`)

| 키 | 값 |
| --- | --- |
| `study-character:v1:myResults` | 최근 결과 최대 5개 (`typeCode`, `scores`, `answeredAt`, `contentVersion`만). 개별 삭제 가능 |
| `study-character:v1:classCounts` | `{ counts: Record<TypeCode, number>, total, updatedAt }` — 익명 유형 카운트와 학급 인원 |
| `study-character:v1:settings` | `{ theme, fontSize, reducedMotion, nickname, tone }` (`tone`: `basic` \| `senior`) |
| `study-character:v1:lastNickname` | 마지막 별명(삭제 가능). `다음 학생 시작`과 데이터 초기화 때 비워집니다. |
| `study-character:v1:experiments` | 실험 노트 최대 10개: `{ id, typeCode, sourceAnsweredAt, experiment, createdAt, dueAt, status, reflection, completedAt }` |
| `study-character:v1:session` (`sessionStorage`) | 현재 결과 카드와 학급 분포 추가 여부(탭을 닫으면 사라짐) |
| `study-character:v1:classLocked` (`sessionStorage`) | 학급 분포 편집 잠금 상태(실수 방지용, 탭 세션 동안 유지) |

- 테스트 답변 원문은 메모리에만 두며 저장하지 않습니다.
- 실험 노트의 회고는 선택 입력이며 최대 80자, 줄바꿈은 공백으로 정리해 저장합니다.
- 학급 인원(`total`)은 0이면 제한 없음, 1~99이면 그 인원을 넘겨 집계할 수 없습니다. 이미 집계된 인원보다 작게 줄일 수 없습니다.
- `다음 학생 시작`은 현재 결과 세션과 별명을 지우고 시작 화면으로 돌아갑니다. 학급 카운트·지난 결과·실험 노트는 유지됩니다.
- 데이터 초기화는 지난 결과·실험 노트·학급 분포·설정·별명·세션·잠금을 모두 지웁니다.

## 폴더 구조

```
├── index.html                   # 메타·OG/Twitter·PWA 배너·저장 안내
├── vite.config.ts               # CSP(빌드 전용), PWA(prompt 업데이트), BASE_PATH
├── vitest.config.ts
├── playwright.config.ts
├── biome.json                   # Biome 린트·포맷 설정
├── lighthouserc.json            # Lighthouse CI 예산
├── public/
│   ├── favicon.svg
│   ├── manifest.webmanifest
│   ├── og-image.png             # 1200×630 공유 미리보기
│   ├── robots.txt, sitemap.xml
│   └── icons/
├── scripts/
│   ├── validate-content.mjs     # 콘텐츠팩 검증 (prebuild)
│   ├── check-bundle.mjs         # 초기 gzip 150KB·CSP·PWA·OG 산출물 점검
│   └── generate-icons.mjs       # 아이콘·OG 이미지 생성
├── src/
│   ├── main.ts                  # 라우팅·설정 적용·PWA UI·저장 불가 안내
│   ├── app/{router,store,pwa}.ts
│   ├── domain/{types,content,scoring,distribution,nickname,experiments,comparison}.ts
│   ├── data/{content.json,teacher-content.ts}
│   ├── ui/                      # home, test, result, result-card, share, experiments,
│   │                            # class-distribution, quick-tally, teacher-guide, print-materials,
│   │                            # settings, dialogs, stamp, icons, toast, dom
│   ├── storage/local.ts
│   ├── realtime/room.ts         # Phase 4(선택) 연결 지점 — 현재 로컬 모드
│   ├── styles/main.css
│   └── vite-env.d.ts
├── tests/
│   ├── unit/{scoring,content,distribution,storage,experiments,comparison}.test.ts
│   └── e2e/character-card.spec.ts
└── docs/
    ├── design/study-character-card.md
    ├── implementation-plan-2026-12-24.md
    ├── QA-CHECKLIST.md
    ├── PILOT-GUIDE.md
    └── UPDATELOG.md
```

## 디자인 메모

- 방향: "학교 인쇄실 리소그래프(zine) + 공부 카드". 종이 노란 바탕(`#EDE4CF`), 코발트 잉크(`#1F44D6`), 형광 노랑, 산호색 포인트, 하프톤 점, 살짝 기울인 카드와 테이프, 하드 오프셋 그림자.
- 글꼴: 외부 폰트 없이 시스템 폰트만 사용합니다. 명조 계열 디스플레이(`AppleMyungjo`/`Batang`/`Times New Roman`), 산세리프 본문(`Apple SD Gothic Neo`/`Malgun Gothic`/`Noto Sans KR`), 모노 코드(`SF Mono`/`Menlo`/`Consolas`).
- 카드 도장: 3축 조합을 하나의 "공부 친구" SVG로 그립니다. 시간대(해/달) × 진행 방식(체크리스트/번개) × 환경(헤드폰/친구)이 조합마다 달라집니다.
- 카드 테마 3종은 카드 안에서만 색이 바뀌며, 본문 대비 4.5:1 이상을 유지합니다.
- 인쇄 자료 4종은 화면 DOM과 분리된 인쇄 전용 시트로 만들고, 결과 카드는 인쇄 시 90% 크기로 줄여 어떤 유형이든 A4 한 장에 들어오게 합니다.
- `prefers-reduced-motion` 또는 설정의 '모션 줄이기'에서 모든 애니메이션·전환·펄스가 꺼집니다. `prefers-contrast: more`와 강제 색상 모드도 지원합니다.

## 접근성

- 각 문항은 `<fieldset><legend>` 안의 네이티브 라디오 4개, 문항 변경 시 `aria-live` 알림과 fieldset 초점 이동.
- 키보드: Tab으로 라디오 진입, Space/Enter로 선택·자동 이동, 방향키로 탐색하면 자동 이동 대신 `다음 문항` 버튼 표시(Enter로 이동). `이전`으로 돌아온 문항은 답을 유지한 채 `다음 문항`으로 넘어갈 수 있습니다.
- 문항 읽어주기: 브라우저 음성 합성(Web Speech API)으로 현재 문항을 읽고, 다시 누르거나 문항을 넘기면 멈춥니다. 미지원 브라우저에서는 버튼이 보이지 않습니다.
- 결과 제목에 초점을 옮겨 스크린리더가 유형 이름을 먼저 읽고, 3축 막대 옆에 가까운 쪽 점수·양쪽 점수 문장과 별도 점수 표를 함께 제공합니다.
- 모든 버튼 최소 48×48px, 320px 폭·200% 확대·글자 크기 1.25배에서 가로 스크롤 없이 동작합니다.
- 대화상자는 네이티브 `<dialog>`를 사용하며, 파괴적 동작은 2차 확인과 함께 기본 초점을 '취소'에 둡니다.
- axe 자동 검사(E2E)와 수동 실기기 체크리스트(`docs/QA-CHECKLIST.md`)를 함께 운영합니다. 실제 초등 고학년 낭독, VoiceOver/NVDA/TalkBack, 실제 기기 인쇄는 배포 후 한 번 더 확인해 주세요.

## 개인정보 · 보안

- 빌드된 `index.html`에만 CSP 메타 태그를 넣습니다: `default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data: blob:; font-src 'self'; connect-src 'none'; worker-src 'self'; manifest-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'`.
- 별명·회고는 삽입 후 `textContent` 또는 이스케이프로만 렌더하며, `<b>별</b>` 같은 입력도 글자 그대로 표시됩니다.
- PNG 저장은 `html-to-image`(MIT)를 저장 버튼을 처음 누를 때만 동적으로 불러옵니다. 웹폰트 임베드를 끄고(`skipFonts`) 시스템 폰트만 사용해 외부 전송이 없습니다.
- 서비스 워커는 `prompt` 방식입니다. 새 버전이 준비되면 자동으로 바꾸지 않고 배너로 알린 뒤, 사용자가 `새로고침`을 누를 때만 활성화해 열려 있던 페이지의 지연 로딩 청크가 깨지지 않게 합니다.
- OG/Twitter 메타 태그의 절대 URL 외에는 외부 도메인을 참조하지 않습니다. OG 이미지는 오프라인 캐시에서 제외해 첫 방문 전송량을 아낍니다.
- 결과를 학생의 성적·행동 평가·상담 기록에 넣지 말라는 교사용 안내를 설정과 수업 가이드에 표시합니다.

## 배포 (GitHub Pages)

`.github/workflows/deploy.yml`이 `main` 브랜치 푸시 시 GitHub Pages로 배포합니다. 배포 주소: <https://wbmaker2.github.io/study-character-card/>

- `build` 작업: Biome 검사 → 콘텐츠 검증 → 타입 검사 → 단위 테스트 → `BASE_PATH=/${{ github.event.repository.name }}/` 빌드 → 번들/CSP/PWA/OG 점검
- `e2e` 작업: Playwright Chromium 설치 후 `npm run test:e2e` (16개 시나리오)
- `lighthouse` 작업: Chromium 설치 → 빌드 → Lighthouse CI(접근성·모범 사례·SEO 0.9, 성능 0.85 경고)
- `deploy` 작업: `build`·`e2e`·`lighthouse`가 모두 통과해야 배포
- `BASE_PATH`로 하위 경로 빌드를 지원하며, 로컬에서 확인하려면: `BASE_PATH=/저장소이름/ npm run build && BASE_PATH=/저장소이름/ npm run check:bundle`

### 배포 후 수동 확인

- `docs/QA-CHECKLIST.md`의 수동 실기기 점검(특히 iOS Safari PNG 저장·공유, 학교 태블릿, 인쇄 미리보기, 업데이트 배너, 학교 네트워크 접속)을 확인합니다.
- vibehong.shop 아카이브 등록은 관리자 계정이 필요해 자동 배포 범위에 넣지 않았습니다. 등록 시 설명·썸네일은 홈 화면 또는 `og-image.png`를 사용할 수 있습니다.

## Phase 4(선택) 실시간 학급 분포

이 빌드는 Phase 1~3과 비백엔드 개선(v1.1.0)을 완성한 상태입니다. 여러 기기에서 익명 유형을 모으는 Phase 4는 선택 기능이며, Supabase 프로젝트·RPC(`class_add_type`, `class_tally`)·RLS·24시간 만료 정책이 준비되어야 합니다. 연결 지점은 `src/realtime/room.ts`에 주석으로 정리해 두었고, 현재는 항상 "한 기기 집계"로 동작합니다. Phase 4를 켜면 CSP의 `connect-src`를 Supabase origin으로 빌드 시점에 맞춰 열어야 합니다.

## 라이선스

- 앱 코드·콘텐츠: 프로젝트 소유자
- [`html-to-image`](https://github.com/bubkoo/html-to-image): MIT
- 개발 도구(Vite, Vitest, Playwright, vite-plugin-pwa, sharp, Biome, Lighthouse CI): 각 패키지의 라이선스를 따릅니다.
