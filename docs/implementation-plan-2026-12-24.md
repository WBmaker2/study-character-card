# 공부 캐릭터 카드 — 백엔드 제외 전체 개선 구현 계획

> 이 문서는 Plan 모드에서 작성한 임시 계획을 프로젝트 `docs/implementation-plan-2026-12-24.md`로 옮긴 최종 구현 계획이다.  
> 전역 plan 디렉터리의 임시 파일은 삭제했으며, 구현 결과와 배포 내역은 `docs/UPDATELOG.md`와 `README.md`에 기록한다.

| 항목 | 내용 |
| --- | --- |
| 작성일 | 2026-12-24 |
| 대상 | `study-character-card` v1.0.0 → v1.1.0 |
| 배포 | https://wbmaker2.github.io/study-character-card/ |
| 저장소 | https://github.com/WBmaker2/study-character-card |
| 제외 범위 | Phase 4 실시간 학급 분포(Supabase/RPC/RLS 등 모든 백엔드), 계정·로그인, 외부 아카이브 관리자 등록 |

---

## 0. 목표와 완료 기준

### 목표

1. **수업 도구로 완성**: 교사가 설명 없이 20~30분 또는 40분 수업을 진행하고, 분포 포스터·토론 활동지·환경 실험 카드·가정 안내문을 인쇄할 수 있다.
2. **결과를 실천으로 연결**: 카드의 ‘오늘 해볼 실험’을 기기에 저장하고, 3일 뒤 스스로 돌아보는 로컬 루프를 만든다.
3. **결과 이해도·연령 적합성 향상**: 3축 점수를 양쪽 점수와 함께 명확히 보여 주고, 기본/중·고등 말투를 고를 수 있게 한다.
4. **오프라인·업데이트 신뢰도 강화**: 오프라인 준비 상태를 보여 주고, 자동 업데이트 대신 새 버전 알림 후 새로고침하며, 저장 불가 환경을 안내한다.
5. **발견성·설치성·접근성 보강**: OG 미리보기·설치 유도·문항 읽어주기·고대비 모드·자동 접근성 검사를 추가한다.
6. **회귀 방지 자동화**: 단위·E2E·접근성·인쇄 PDF 쪽수·린트·Lighthouse CI를 갖춘다.

### 완료 정의(DoD)

- [ ] `npm run check` 통과 (Biome 검사 → 콘텐츠 검증 → 타입 검사 → 단위 테스트 → 빌드 → 번들/CSP/PWA 점검)
- [ ] GitHub Actions에서 `build`·`e2e`·`lighthouse` 통과 후 GitHub Pages 자동 배포 성공
- [ ] 배포 URL에서 핵심 흐름(테스트→카드→실험 저장→실험 노트→학급 분포→칠판 모드→인쇄 자료→오프라인 새로고침) 확인
- [ ] 초기 전송량 gzip 150KB 이하 유지
- [ ] axe 자동 검사 위반 0건, 새 화면 320px 폭·글자 크기 1.25배에서 가로 넘침 없음
- [ ] `docs/UPDATELOG.md`, `README.md`, `docs/QA-CHECKLIST.md`, `docs/PILOT-GUIDE.md`, `docs/implementation-plan-2026-12-24.md` 최신화
- [ ] Phase 4(백엔드)는 건드리지 않고 `src/realtime/room.ts`의 로컬 모드 주석 유지

### 사람이 해야 하는 일(이번 구현 범위 밖)

- 실제 초등·중·고 학생 대상 파일럿과 Think-aloud 인터뷰 수행 → `docs/PILOT-GUIDE.md` 키트로 대체
- 실제 iOS 기기(Safari), 학교 태블릿, VoiceOver/NVDA/TalkBack 낭독, 학교 네트워크 접속 확인 → `docs/QA-CHECKLIST.md`로 대체
- vibehong.shop 아카이브 등록(관리자 계정 필요) → README 체크리스트에 남김

---

## 1. 현재 기준선 (v1.0.0)

- 정적 PWA(Vite + Vanilla TS), `html-to-image`는 PNG 저장 시 지연 로딩
- 9문항·3축(0~9점)·8유형, 결과 카드 테마 3종, 도장 캐릭터 SVG
- 학급 분포 한 기기 집계(손들기/이어서 하기), 최대잔여법 퍼센트, 토론 질문 2개
- localStorage `study-character:v1:{myResults,classCounts,settings,lastNickname}` + sessionStorage `:session`
- 단위 테스트 64개, Playwright E2E 10개(CI 통과), axe 수동 확인 위반 0건, gzip 약 44.6KB
- Phase 4 실시간 분포는 미연결(`src/realtime/room.ts`)

---

## 2. 구현 항목 총괄

| ID | 영역 | 내용 | 우선순위 |
| --- | --- | --- | --- |
| A | 데이터·콘텐츠 기반 | 콘텐츠 버전 마이그레이션, 중·고등 말투 콘텐츠, 실험 저장소, 결과 삭제 | 1 |
| B | 결과·지난 결과 | 3축 점수 명확화, 상황 안내, 이전 결과 비교, 개별 삭제, 오래된 버전 안내 | 1 |
| C | 실험 → 돌아보기 | 결과에서 실험 저장, `#/experiments` 실험 노트, 홈 리마인더 | 1 |
| D | 교사 수업 패키지 | 수업 가이드(30초·20~30분·40분), 익명 손들기 팁, 칠판 모드, 편집 잠금, 인쇄 자료 4종 | 1 |
| E | PWA·설치·발견성 | 업데이트 알림 방식, 오프라인 상태 표시, 저장 불가 안내, 설치 유도, OG/Twitter/robots | 1 |
| F | 접근성·읽어주기 | 문항 TTS, 고대비 미디어, axe E2E, QA 체크리스트 | 2 |
| G | 품질 자동화 | Biome, 인쇄 PDF 쪽수 E2E, Lighthouse CI, 버전 1.1.0 | 2 |
| H | 문서 | 구현 계획 이동, 파일럿 키트, README·UPDATELOG | 1 |

---

## 3. 상세 설계

### A. 데이터·콘텐츠 기반

#### A-1. 콘텐츠 버전 마이그레이션 (기존 구멍 보완)

현재 `normalizeResult`가 `contentVersion === 1`만 허용해서, 콘텐츠 버전이 바뀌면 “지난 결과는 이전 버전이에요” 화면에 도달하기 전에 저장 단계에서 결과가 버려진다.

- `TestResult.contentVersion`, `ContentPack.version`을 `number`로 일반화(현재 값은 1 유지)
- `normalizeResult`: `contentVersion`이 1 이상의 정수이면 보존
- `resolveView(at)`:
  - `at` 결과가 없으면 `not-found`
  - 콘텐츠 버전이 현재와 다르거나 유형 코드를 찾을 수 없으면 `{ kind: 'old-version', result }`로 반환해 해당 결과의 코드·날짜를 안내
  - `at`이 없고 활성 세션이 없으면 기존처럼 “표시할 결과 카드가 없어요”
- 지난 결과 목록: 이전 버전 결과도 “지난 결과는 이전 버전이에요” 행으로 표시하고 삭제 가능
- E2E: localStorage에 `contentVersion: 2` 결과를 심고 목록 표시·`?at=` 안내·삭제 확인

#### A-2. 중·고등 말투 콘텐츠

`src/data/content.json`의 각 유형에 `senior` 선택 객체를 추가한다(기본 필드는 초·중학생용 톤 유지).

```ts
type SeniorVariant = {
  description: string;          // 2~3문장, 30~200자
  tips: [string, string, string]; // 10~65자, 권유형
  todayExperiment: string;      // 10~60자
  togetherTip: string;          // 10~65자
};
type CharacterType = {
  // ...기존 필드
  senior: SeniorVariant;
};
```

- `tip`·`todayExperiment`·`togetherTip`은 고등학생 맥락(시험 기간, 수행평가, 자습, 긴 공부 시간, 학교 일정)을 반영하되 진단·평가·단정 표현 금지
- `strengths`·`watchOuts`·`name`·`alias`는 공통 사용
- 설정 `Settings`에 `tone: 'basic' | 'senior'` 추가(기본 `basic`)
- `resolveTypeCopy(type, tone)` 헬퍼로 카드·요약·실험에 사용할 문구 묶음을 반환
- 설정 대화상자와 결과 화면 ‘카드 꾸미기’에 **설명 말투: 기본 / 중·고등** 선택 추가(결과 카드 즉시 갱신)
- `scripts/validate-content.mjs`와 `src/domain/content.ts` 검증기 모두 `senior` 필드 길이·문장 수·개수·금칙어 검사
- 텍스트 요약·실험 저장·카드 PNG·인쇄 모두 현재 말투를 반영

#### A-3. 저장소 변경

`src/storage/local.ts` 네임스페이스 `study-character:v1` 유지, 키 추가/기능 확장:

| 키 | 값 |
| --- | --- |
| `:myResults` | 최대 5개 (기존). `removeResult(answeredAt)` 추가 |
| `:classCounts` | 기존 |
| `:settings` | `{ theme, fontSize, reducedMotion, nickname, tone }` |
| `:lastNickname` | 기존 |
| `:experiments` **(신규)** | `ExperimentEntry[]` 최대 10개, 최신순 |
| `:session` (sessionStorage) | 기존 |
| `:classLocked` (sessionStorage) **(신규)** | `'1'`이면 학급 분포 편집 잠금. 데이터 초기화 시 함께 삭제 |

```ts
type ExperimentEntry = {
  id: string;                 // `exp-${sourceAnsweredAt}`
  typeCode: TypeCode;
  sourceAnsweredAt: number;   // 결과 카드의 answeredAt (중복 저장 방지 키)
  experiment: string;         // 저장 시점의 실험 문구
  createdAt: number;
  dueAt: number;              // createdAt + 3일
  status: 'active' | 'done';
  reflection: string;         // 최대 80자, 줄바꿈 없이 저장
  completedAt: number | null;
};
```

- `EXPERIMENT_REVIEW_DAYS = 3`, `MAX_EXPERIMENTS = 10`, `MAX_REFLECTION_LENGTH = 80`
- 실험 추가는 `sourceAnsweredAt`으로 중복 방지, 10개 초과 시 가장 오래된 항목 제거
- `createSessionStore`에 `loadClassLocked()` / `saveClassLocked(boolean)` 추가, `clear()`는 둘 다 삭제
- `AppStore`:
  - `removeResult(answeredAt)`
  - `addExperiment(input)`, `updateExperiment(id, patch)`, `removeExperiment(id)`
  - `loadClassLocked`/`setClassLocked`
  - `clearAllData()`가 실험·잠금까지 초기화
- 저장소 지속 가능 여부 감지: `isPersistentStorageAvailable()` (localStorage probe 실패 시 false). MemoryStorage 폴백과 함께 `localStore.persistent` 노출
- 도메인 헬퍼 `src/domain/experiments.ts`: `isExperimentDue(entry, now)`, `pickReminderExperiment(entries, now)`, `validateReflection(raw)`, `normalizeExperiment(unknown)` — 순수 함수로 단위 테스트

---

### B. 결과 카드·지난 결과

#### B-1. 3축 점수 표현 명확화

현재 뒤쪽 성향일 때 `즉흥 쪽 · 계획 3/9`가 헷갈릴 수 있다. **저장·계산은 기존 원점수(아침·계획·함께 기준 0~9)를 유지**하되, 표시는 가까운 쪽 기준 점수와 양쪽 점수를 함께 보여 준다.

- `readAxis` 반환 확장:
  - `leaningScore = isHigh ? score : 9 - score` (가까운 쪽 기준 0~9)
  - `otherScore = 9 - leaningScore`
  - `text = "${leaningLabel} 쪽 ${leaningScore}/9"` — 예: `아침 쪽 6/9`, `즉흥 쪽 6/9`
  - `rawText = "${highLabel} ${score} · ${lowLabel} ${9 - score}"` — 예: `아침 6 · 저녁 3`, `계획 3 · 즉흥 6`
- 카드 축 행: 막대(왼쪽=아침·계획·함께, 원점수 위치 그대로) + 점수 줄에 `text`(굵게)와 `rawText`(작게) 병기
- 카드 안내 문구: “막대는 왼쪽(아침·계획·함께)에서 센 0~9점 위치예요. 점수는 더 가까운 쪽을 기준으로 9점 만점에 얼마나 가까운지 보여 줘요.”
- 결과 화면 점수 표: `축 | 양쪽 점수 | 가까운 쪽` 구성(예: `아침·저녁 | 아침 6 · 저녁 3 | 아침 쪽 6/9`)
- 텍스트 요약: `세 축 점수: 아침 쪽 6/9 (아침 6 · 저녁 3) · 즉흥 쪽 6/9 (계획 3 · 즉흥 6) · 함께 쪽 6/9 (함께 6 · 혼자 3)`
- sr-only 문장: “즉흥 쪽에 더 가까워요. 계획 3점, 즉흥 6점이에요.”
- 관련 테스트·E2E·README 문구 갱신

#### B-2. 상황 안내 문구

- 테스트 시작 전/힌트: “평소의 나를 떠올리며 골라요. 오늘 기분이나 상황에 따라 달라질 수 있어요.”
- 결과 화면 하단/점수표 아래: “오늘 컨디션이나 상황에 따라 결과가 달라질 수 있어요. 점수는 나를 평가하는 값이 아니에요.”
- 카드 footer는 기존 고정 문구 유지(“재미로 보는 공부 습관 힌트 · 진단 아님”)

#### B-3. 지난 결과 개별 삭제 + 이전 버전 행

- `openPastResultsDialog` 목록 각 항목을 `[결과 링크/비활성 행] + [삭제 아이콘 버튼]` 구조로 변경
- 삭제 버튼 `aria-label`: `${typeName} 결과 삭제`
- 삭제 시 `store.removeResult(answeredAt)` → 목록 재렌더, 토스트 “지난 결과를 삭제했어요.”, 스크린리더 알림, 빈 목록이면 빈 상태 표시
- 이전 버전 결과 행에도 삭제 버튼 제공(제목 “지난 결과는 이전 버전이에요”)
- 결과 최대 5개 유지, 삭제 후 새로고침해도 유지

#### B-4. 이전 결과와 비교

- 도메인 `src/domain/comparison.ts`:
  ```ts
  findPreviousResult(current, results) // answeredAt < current.answeredAt 중 가장 최근
  compareScores(previous, current, pack) // 축별 { previous, current, delta, deltaLabel, text }
  ```
- 결과 화면 패널 “지난 결과와 비교”:
  - 이전 결과가 없으면 패널 숨김
  - 이전 유형 → 현재 유형(코드·이름, 이전 버전 코드는 코드만) 표시
  - 3축: `아침 3 → 6` + `+3 · 아침 쪽`, `계획 6 → 6` + `그대로`, `함께 6 → 3` + `-3 · 혼자 쪽` (원점수 델타 기준)
  - 안내: “점수가 달라진 건 성장이나 퇴보가 아니에요. 그날의 상황과 컨디션에 따른 차이일 수 있어요.”
- 활성 결과(`#/result`)와 지난 카드(`#/result?at=`) 모두에서 자기보다 오래된 결과와 비교
- 단위 테스트: 이전 결과 선택, 델타 0/양수/음수 라벨, 이전 결과 없음

---

### C. 실험 → 돌아보기 루프 (로컬)

#### C-1. 결과 화면 “오늘 해볼 실험” 패널

- 저장/나누기 패널 아래에 실험 패널 추가:
  - 현재 말투의 `todayExperiment` 문구 표시
  - 미저장: 버튼 **이 실험 해보기** → `store.addExperiment(...)`, 토스트 “실험 노트에 저장했어요. 3일 뒤에 돌아볼게요.”, 버튼이 **실험 노트에서 보기** 링크로 변경
  - 저장됨(활성/완료 모두): **실험 노트에서 보기** 링크(`#/experiments`) + 저장일 안내
  - 활성/지난 카드 모두에서 저장 가능(지난 카드는 `sourceAnsweredAt`으로 중복 방지)
- 결과의 실험 문구는 저장 시점 말투로 `experiment`에 고정 저장

#### C-2. 새 화면 `#/experiments` — 내 실험 노트

- 라우터에 `experiments` 추가, `body[data-route="experiments"]`, `src/ui/experiments.ts`
- 헤더: “이 기기에만 저장됨 / 내 실험 노트 / 카드에서 고른 작은 실험을 적어 두고, 며칠 뒤에 스스로 돌아보는 곳이에요. 점수나 순위는 없어요.”
- **돌아볼 실험** 섹션(활성):
  - 카드: 유형 코드·이름, 실험 문구, 메타(저장일 · `D-n` 또는 “돌아볼 시간이에요”)
  - 한 줄 돌아보기 입력(선택, 최대 80자, `aria-label` 포함)
  - 버튼: **해냈어요**(완료 처리, `completedAt=now`, 회고 저장), **조금 더 해볼래요**(`dueAt=now+2일`, 회고 저장), **삭제**
  - 완료 시 “해낸 실험”으로 이동, 알림·토스트, 포커스는 섹션 제목으로
- **해낸 실험** 섹션(완료, 최신 완료순):
  - 실험 문구, 회고(있으면 따옴표), “YYYY.MM.DD 해냄”, **삭제**
- 빈 상태: “아직 저장한 실험이 없어요. 테스트 결과 카드에서 ‘이 실험 해보기’를 눌러 저장해 보세요.” + 테스트 시작 CTA
- 최대 10개, 모두 로컬 저장, 데이터 초기화 시 삭제
- 삭제는 즉시(단일 항목, 저위험) + 토스트, 포커스 이동 처리

#### C-3. 홈 화면

- 히어로 버튼 영역에 세 번째 보조 버튼 **실험 노트**(`book` 아이콘, 활성 실험 개수 배지) 추가
- 활성 실험이 있으면 히어로 아래·축 섹션 위에 **리마인더 패널** 표시:
  - 우선순위: 기한 지난 활성 실험(가장 오래된 것) → 없으면 가장 최근 활성 실험
  - 문구 예: “3일 전에 고른 실험을 돌아볼 시간이에요” / “저장한 실험을 이어가고 있어요 (D-1)”
  - 실험 문구·유형 코드 + **실험 노트 열기** 버튼, 활성 실험이 여러 개면 “외 N개”
- 활성 실험이 없고 완료만 있으면 리마인더 패널은 숨김(실험 노트 버튼으로 접근)

---

### D. 교사 수업 패키지

#### D-1. 교사용 콘텐츠 분리

- `src/data/teacher-content.ts`: 수업 흐름(20~30분/40분), 익명 손들기 팁, 대화 문장(좋은 질문/피할 말), 환경 실험 프리셋, 인쇄 자료 설명을 타입 있는 상수로 분리
- UI 컴포넌트: `src/ui/teacher-guide.ts`(가이드 대화상자), `src/ui/print-materials.ts`(인쇄 자료 대화상자 + 인쇄 실행)

#### D-2. 학급 화면 헤더 액션

- 기존 `홈으로` 옆에 버튼 추가(모바일 wrap):
  - **수업 가이드** (`#open-guide`)
  - **칠판 모드** (`#toggle-board`, `aria-pressed`)
  - **홈으로** (ghost)
- 분포 관리 패널의 `분포 인쇄하기` 버튼은 **인쇄 자료**로 이름 변경 → 인쇄 자료 대화상자 열기
- 분포 관리 패널에 **분포 편집 잠금** 토글 추가 (`#toggle-lock`, `aria-pressed`)

#### D-3. 수업 가이드 대화상자

네이티브 `<dialog class="modal guide-modal">`, 최대 폭 760px, 스크롤:

1. **30초 안내** (3단계 번호 카드)
   - ① 학급 인원 정하기(선택) ② 모으기 방법 고르기: 손들기 빠른 집계 vs 이어서 하기 ③ 분포 보며 함께 이야기하기
2. **익명 손들기 진행 팁**
   - “손을 들면 친구에게 유형이 보일 수 있어요. 눈을 감고 손을 들거나 종이에 적어 내는 방법을 함께 안내해 주세요. 참여가 부담스러운 학생은 건너뛰어도 괜찮아요.”
   - “분포는 개인 기록이 아니라 학급 환경을 이야기하는 재료로만 사용해요.”
3. **수업 흐름 2종** (좌우 2열, 모바일 1열)
   - **20~30분**: 테스트 5분 → 짝과 카드 소개 5분 → 분포 보기·토론 10분 → 환경 실험 정하기 5분
   - **40분**: 테스트 5분 → 카드 꾸미기·소개 10분 → 분포 보기·토론 10분 → 환경 실험 정하기 10분 → 마무리 5분
   - 각 단계: 시간 배지, 제목, 교사/학생 활동 한 줄
4. **결과를 대화로 잇기**
   - 좋은 질문 3개 예시 / 피하면 좋은 말 3개 예시
   - “결과를 성적·행동 평가·상담 기록에 넣지 않아요.”
5. 하단 버튼: **인쇄 자료 보기**(가이드 닫고 인쇄 자료 대화상자 열기), **칠판 모드로 시작**(가이드 닫고 칠판 모드 진입), **닫기**

#### D-4. 칠판 모드 (발표 모드)

- 학급 화면 지역 상태 `boardMode` (저장하지 않음, 화면 이탈 시 해제)
- 켜기: `.class-page.is-board`, `document.body.classList.add('board-mode')`, 버튼 라벨 “칠판 모드 끝내기”, `aria-pressed="true"`, 알림
- 끄기/화면 이탈 cleanup: 클래스·body 클래스 제거
- 표시 변화:
  - `body.board-mode`에서 `.app-header`, `.app-footer` 숨김
  - `.class-side`, `.class-summary-card`의 편집 버튼(`#edit-total`), `.class-updated`, eyebrow·부제·홈으로 숨김
  - 참여 인원·제목·축 분포·유형 막대·토론 질문을 크게 표시
  - 토론 질문·힌트는 그대로 두어 교실에서 바로 읽을 수 있게 함
  - `#toggle-board` 버튼은 항상 보이고 접근 가능(고정 위치 아님, 헤더 행 우측)
  - 좁은 화면에서는 기존 반응형 그리드(유형 행 3열 스택)를 유지하며 글자만 확대
  - 인쇄 CSS에서는 칠판 모드 버튼/헤더 숨김 규칙 유지
- 포커스: 켤 때 `#toggle-board` 유지, 끌 때도 동일 버튼에 포커스

#### D-5. 분포 편집 잠금 (실수 방지)

- sessionStorage `:classLocked`에 저장(탭 세션 동안 유지, 데이터 초기화 시 삭제)
- 잠금 시: `#edit-total`, `#open-tally`, `#relay-start`, `#reset-class` 숨김(또는 비활성) + 안내 문구 “분포 편집이 잠겨 있어요. 아래 ‘잠금 풀기’를 누르면 다시 고칠 수 있어요.”
- `#toggle-lock` 버튼은 항상 표시, 라벨 “분포 편집 잠금” ↔ “잠금 풀기”, `aria-pressed`
- 보안 기능이 아니라 **실수 방지용**임을 문구에 명시(PIN 없음)
- 인쇄·칠판 모드는 잠금과 무관하게 사용 가능
- 결과 화면의 익명 추가/취소는 잠금과 무관하게 동작(학생 참여 흐름 유지)

#### D-6. 인쇄 자료 대화상자 + 인쇄 전용 시트 4종

`<dialog class="modal print-materials-modal">`, 제목 “무엇을 인쇄할까요?”, 안내 “A4 한 장에 맞춰 인쇄돼요. 화면의 분포가 인쇄물에 반영돼요.”

| 자료 | 설명 | 인쇄 동작 |
| --- | --- | --- |
| 분포 포스터 | 8유형·3축 분포, 토론 질문 2개, 존중 문구 | 기존 학급 분포 인쇄(PDF 1장) |
| 토론 활동지 | 모둠이 적는 A4 활동지. 상단에 현재 분포 요약, 질문 3개와 쓰기 칸 | `printMode='worksheet'` |
| 환경 실험 카드 | 학급이 이번 주에 해볼 환경 실험을 적어 붙이는 카드 | `printMode='experiment'` |
| 가정 안내문 | 학부모님께 건네는 대화 안내 한 장(개인 데이터 없음) | `printMode='family'` |

- **환경 실험 카드 선택 UI**: 대화상자 안에 프리셋 라디오/셀렉트 + 직접 입력(최대 40자)
  - 프리셋 예: “조용한 10분 시간 갖기”, “짝에게 5분 설명하기”, “수업 시작 전 오늘 목표 3가지 말하기”, “자리 바꿔 앉아 보기”, “직접 입력”
  - 선택/입력 즉시 `.print-experiment-text`(textContent) 갱신
- **인쇄 실행**:
  ```ts
  function printWithMode(mode: 'poster' | 'worksheet' | 'experiment' | 'family') {
    syncPrintSheets(); // 현재 분포·실험 문구 반영
    document.body.dataset.printMode = mode;
    try { window.print(); } finally { delete document.body.dataset.printMode; }
  }
  ```
- **인쇄 전용 DOM** (`.class-page` 끝, 화면에서는 `display:none`):
  - `.print-sheet.print-worksheet`
    - 제목 “우리 반 공부 환경 탐험 활동지”, 이름/모둠·날짜 빈칸
    - 현재 분포 요약(참여 N명, 아침/저녁·계획/즉흥·함께/혼자 수) — `syncPrintSheets()`가 textContent로 채움
    - 질문 3개 + 점선 쓰기 영역: ① 가장 많은 유형과 적은 유형은? ② 우리 반 환경을 어떤 점에서 바꾸면 좋을까? ③ 이번 주에 우리 모둠이 해볼 환경 실험 한 가지
    - 존중 문구
  - `.print-sheet.print-experiment`
    - “우리 반 환경 실험” 라벨, 큰 실험 문구(`.print-experiment-text`), 기간 빈칸, “함께 지킬 약속” 쓰기 줄 2개, 존중 문구
    - 점선 테두리(잘라서 게시 가능)
  - `.print-sheet.print-family`
    - 제목 “가정에서 함께 읽는 공부 습관 안내”
    - “우리 반에서 ‘공부 캐릭터 카드’ 활동을 했습니다. 이 카드는 재미로 보는 공부 습관 힌트이며 진단이 아니에요.”
    - 3축 설명(아침·저녁 / 계획·즉흥 / 함께·혼자)
    - 집에서 이렇게 대화해요 3가지 + 이렇게 말하면 좋아요 / 조심해요 예시
    - “자녀의 결과를 성적이나 행동 평가에 연결하지 않아요.” footer
  - 인쇄 CSS:
    - `body[data-print-mode="worksheet"|"experiment"|"family"]`일 때 기존 학급 포스터 영역(`.class-head`, `.class-summary-card`, `.class-layout`) 숨김, 해당 `.print-sheet`만 `display:block !important`
    - 모드가 없으면 기존 포스터 인쇄(현행 유지), `.print-sheet` 숨김
    - 각 시트 A4 1장에 맞추고 `page-break-inside: avoid`
    - E2E에서 Chromium `page.pdf()`로 각 모드 1페이지인지 검증

---

### E. PWA·설치·발견성

#### E-1. 업데이트 알림 방식 (자동 → 사용자 확인)

- `vite.config.ts`: `VitePWA({ registerType: 'prompt', ... workbox: { skipWaiting: false, clientsClaim: true, cleanupOutdatedCaches: true, ... } })`
- 신규 `src/app/pwa.ts`:
  - `registerSW({ immediate: true, onNeedRefresh, onOfflineReady, onRegisterError })`
  - 상태: `offlineReady`, `needRefresh`, `installPromptAvailable`, `installed`
  - `applyUpdate()` → `updateSW(true)` (새로고침)
  - `dismissUpdate()` → 배너만 숨김(다음 방문 시 다시 확인)
  - `beforeinstallprompt` 이벤트 캡처(preventDefault), `promptInstall()` → `prompt.prompt()` 후 결과 처리, `appinstalled` 처리
  - `getPwaState()`, `subscribePwa(listener)`
- **새 버전 배너**: 하단 고정(토스트와 겹치지 않게 토스트 위/별도 위치), `role="status"`, “새 버전이 준비됐어요.” + **새로고침** + **나중에** 버튼. 포커스 강탈 없음, 320px 대응
- **오프라인 상태 표시**:
  - 푸터 `.footer-meta`에 `#offline-status`: “오프라인 준비 중…” → “오프라인 사용 가능” (준비 완료 시). 미지원 브라우저는 “온라인 연결 필요” 또는 숨김
  - 설정 대화상자 “앱 설치 · 오프라인” 섹션에 같은 상태 표시 + 설치 버튼/안내
- 기존 E2E 오프라인 테스트: 오프라인 전환 전 `#offline-status`가 “오프라인 사용 가능”일 때까지 기다리도록 개선

#### E-2. 저장 불가 환경 안내

- `localStore.persistent` (localStorage probe 성공 여부) 노출
- false이면 `main.ts`에서 상단(헤더 아래) 배너 표시: “이 브라우저에서는 기록이 저장되지 않아요. 탭을 닫으면 지난 결과·실험 노트·학급 분포가 사라져요.” (`role="status"`, 닫기 버튼, 세션 동안만 숨김)

#### E-3. 설치 유도

- 설정 대화상자에 **앱 설치 · 오프라인** 섹션 추가:
  - 오프라인 상태, 업데이트 방식 안내(“새 버전이 준비되면 알려 드려요”)
  - `beforeinstallprompt`를 잡았으면 **홈 화면에 설치** 버튼
  - 설치 프롬프트가 없으면 기기별 안내:
    - iOS: “공유 버튼 → 홈 화면에 추가”
    - 그 외: “브라우저 메뉴에서 ‘앱 설치’ 또는 ‘홈 화면에 추가’를 선택하세요.”
  - 이미 설치(standalone)면 “앱으로 실행 중이에요” 표시

#### E-4. OG/Twitter·검색 메타데이터

- `index.html` head 추가:
  - `og:type`, `og:site_name`, `og:title`, `og:description`, `og:url`, `og:image`(절대 URL), `og:image:width=1200`, `og:height=630`, `og:locale=ko_KR`
  - `twitter:card=summary_large_image`, `twitter:title`, `twitter:description`, `twitter:image`
  - `<link rel="canonical" href="https://wbmaker2.github.io/study-character-card/">`
  - `apple-mobile-web-app-capable`, `apple-mobile-web-app-title`, `mobile-web-app-capable`
- `public/og-image.png` 1200×630 생성 (`scripts/generate-icons.mjs`에 OG 생성 추가, sharp로 SVG→PNG; 한글 텍스트 렌더 결과 눈으로 확인)
- `public/robots.txt`:
  ```
  User-agent: *
  Allow: /
  Sitemap: https://wbmaker2.github.io/study-character-card/sitemap.xml
  ```
- `public/sitemap.xml` (단일 URL, 절대 URL은 운영 주소 고정)
- Vite base가 바뀌어도 OG 절대 URL은 운영 주소 기준 유지(문서화)
- check-bundle 스크립트에 OG 이미지 존재·용량(예: 300KB 이하) 점검 추가

---

### F. 접근성·읽어주기

#### F-1. 문항 읽어주기 (Web Speech API)

- 테스트 화면 fieldset 상단 또는 topbar에 버튼 **문항 읽어주기** (`#speak-question`, `aria-label="현재 문항 읽어주기"`), 48px 이상
- `window.speechSynthesis`·`SpeechSynthesisUtterance` 지원 시에만 표시(미지원 브라우저는 숨김)
- 동작:
  - 클릭 → `cancel()` 후 `new SpeechSynthesisUtterance(question.text)` (`lang='ko-KR'`, rate 0.95) → `speak`
  - 말하는 동안 라벨 “읽기 중지” + `aria-pressed="true"`; 다시 누르면 `cancel()`
  - 문항 이동·이전·화면 이탈 시 `speechSynthesis.cancel()`, 상태 초기화
  - `onend`/`onerror`에서 상태 복귀, 버튼 라벨/알림 갱신
- E2E: `page.addInitScript`로 `speechSynthesis`/`SpeechSynthesisUtterance` 스텁 주입 → 클릭 시 질문 텍스트로 speak 호출, 다음 문항 이동 시 cancel 호출 확인

#### F-2. 고대비·강제 색상

- `@media (prefers-contrast: more)`:
  - body 점 패턴 제거, `--ink-soft`/`--line-soft` 진하게, 버튼·패널 테두리 2px, 막대 대비 강화
- `@media (forced-colors: active)`:
  - 주요 버튼·선택 상태에 `border`/`outline`이 시스템 색으로 유지되도록 `forced-color-adjust` 점검, 선택된 옵션은 텍스트·체크 표시 유지
- 기존 글자 크기 1.25배·모션 줄이기·200% 확대 동작 유지

#### F-3. 자동 접근성 검사 (E2E)

- `@axe-core/playwright`의 `AxeBuilder` 추가(E2E 1개 테스트):
  - 홈, 문항 화면, 결과 화면, 학급 분포(기본·칠판 모드), 설정 대화상자, 수업 가이드, 인쇄 자료, 실험 노트
  - WCAG 2.0/2.1/2.2 A·AA 태그, `violations` 0건 확인
  - `color-contrast`는 배경 패턴 때문에 incomplete로 남을 수 있으나 violation이 아니면 통과(수동 대비표는 QA 문서에 기록)

---

### G. 품질 자동화·버전

#### G-1. Biome

- devDependency `@biomejs/biome` 추가, `biome.json` 설정
  - 대상: `src`, `tests`, `scripts`, `*.ts`, `*.json`, `index.html` 제외(HTML 미지원), `dist`·`node_modules`·`public` 제외
  - 포맷: 스페이스 2, 작은따옴표, 세미콜론, trailing commas, lineWidth 100
  - 린트: recommended 중 프로젝트에 맞지 않는 규칙(예: `noNonNullAssertion` 필요 시 off)만 조정
- scripts: `lint`: `biome check .`, `format`: `biome format --write .`
- `check`: `npm run lint && npm run validate:content && npm run typecheck && npm run test:unit && npm run build && npm run check:bundle`
- 기존 코드 전체에 `biome check --write` 적용 후 테스트 통과 확인

#### G-2. 인쇄 PDF 쪽수 E2E

- Playwright E2E에 PDF 테스트 추가(Chromium 전용):
  - 결과 카드: `page.pdf({ printBackground: true, preferCSSPageSize: true })` → 페이지 수 1
  - 학급 포스터(기본 인쇄): 1페이지
  - `body.dataset.printMode = 'worksheet' | 'experiment' | 'family'` 각각 1페이지
  - 페이지 수는 PDF 버퍼의 `/Type /Page` 매칭으로 계산(필요 시 `pdf-lib` 대신 정규식, 실패 시 라이브러리 검토)
- 큰 글자 설정에서도 인쇄가 기본 크기로 1장에 맞는지 확인(기존 `html[data-font-size="lg"] { font-size:100% !important }` 유지)

#### G-3. Lighthouse CI

- devDependency `@lhci/cli`, `lighthouserc.json`:
  ```json
  {
    "ci": {
      "collect": { "staticDistDir": "./dist", "numberOfRuns": 1 },
      "assert": {
        "assertions": {
          "categories:accessibility": ["error", { "minScore": 0.9 }],
          "categories:best-practices": ["error", { "minScore": 0.9 }],
          "categories:seo": ["error", { "minScore": 0.9 }],
          "categories:performance": ["warn", { "minScore": 0.85 }]
        }
      },
      "upload": { "target": "temporary-public-storage" }
    }
  }
  ```
- scripts: `lighthouse`: `lhci autorun`
- GitHub Actions에 `lighthouse` job 추가: 의존성 설치 → Playwright Chromium 설치 → `CHROME_PATH` 지정 → `npm run lighthouse`
  - Chromium 경로는 Playwright의 `chromium.executablePath()` 사용
  - 업로드는 불필요할 수 있으므로 `upload.target`은 `filesystem` 또는 제거 검토(로그에 결과 출력)
- 성능은 CI 변동성을 고려해 warn, 접근성·모범 사례·SEO는 error
- 로컬 수동 실행은 생략(브라우저 실행 규칙 준수, CI에서 검증)

#### G-4. 버전

- `package.json` version `1.1.0` (`package-lock.json` 루트 버전 동기화)
- 설정·푸터 버전 자동 반영(`__APP_VERSION__`), E2E의 버전 문자열 기대값 갱신

---

### H. 문서

- `docs/implementation-plan-2026-12-24.md`: 이 계획 이동(임시 plan 파일 삭제)
- `docs/QA-CHECKLIST.md`:
  - 자동 점검 항목(단위·E2E·axe·PDF·Lighthouse·번들)
  - 수동 실기기 체크리스트(iOS Safari 저장/공유, Android 태블릿, Firefox/Safari 인쇄, VoiceOver/NVDA/TalkBack, 200% 확대, 320px, 키보드, 오프라인 첫 방문·업데이트 배너, 설치 프롬프트, 학교 네트워크 접속)
  - 결과 기록 표
- `docs/PILOT-GUIDE.md`:
  - 2~3학급 파일럿 목표·일정·역할
  - 학생 Think-aloud 질문지(문항 이해, 축 점수 이해, 카드/팁 사용성, 실험 노트)
  - 교사 인터뷰 질문(수업 흐름, 칠판 모드, 인쇄 자료, 한 기기 집계 병목)
  - 관찰 기록표·피드백 분류·다음 버전 결정 기준
- `README.md`: 기능·설정 말투·실험 노트·교사 자료·PWA 업데이트/설치·인쇄 자료·저장 키·스크립트·CI·문서 링크 갱신
- `docs/UPDATELOG.md`: 같은 날짜 섹션에 구현·문서 이동·배포 기록 추가

---

## 4. 화면·데이터 흐름 요약

```
[홈]
 ├─ 테스트 시작 → [문항 1~9 + 읽어주기] → [결과 카드]
 │                                         ├─ 꾸미기(별명·테마·날짜·말투)
 │                                         ├─ 저장/인쇄/복사/공유
 │                                         ├─ 이 실험 해보기 → [실험 노트]
 │                                         ├─ 지난 결과와 비교
 │                                         ├─ 점수표(양쪽 점수·가까운 쪽)
 │                                         └─ 학급 분포에 익명 추가(활성 결과만)
 ├─ 실험 노트(활성 실험 리마인더 패널) → [#/experiments]
 ├─ 지난 결과 보기(삭제·이전 버전 안내·카드 열기)
 └─ 교사용 → [학급 분포]
              ├─ 수업 가이드(30초·수업 흐름·대화 팁)
              ├─ 칠판 모드(편집 숨김·확대)
              ├─ 인쇄 자료(포스터/활동지/환경 실험 카드/가정 안내문)
              ├─ 편집 잠금
              └─ 손들기 빠른 집계 / 이어서 하기
```

---

## 5. 파일 영향 목록

### 신규
- `src/domain/experiments.ts`
- `src/domain/comparison.ts`
- `src/data/teacher-content.ts`
- `src/app/pwa.ts`
- `src/ui/experiments.ts`
- `src/ui/teacher-guide.ts`
- `src/ui/print-materials.ts`
- `public/og-image.png`, `public/robots.txt`, `public/sitemap.xml`
- `biome.json`, `lighthouserc.json`
- `docs/QA-CHECKLIST.md`, `docs/PILOT-GUIDE.md`, `docs/implementation-plan-2026-12-24.md`
- `tests/unit/experiments.test.ts`, `tests/unit/comparison.test.ts` (또는 기존 파일에 추가)

### 수정
- `src/data/content.json` (8유형 `senior` 문구)
- `src/domain/types.ts`, `content.ts`, `scoring.ts`, `nickname.ts`(회고 검증 재사용 여부)
- `src/storage/local.ts`, `src/app/store.ts`, `src/app/router.ts`, `src/main.ts`
- `src/ui/home.ts`, `test.ts`, `result-card.ts`, `result.ts`, `class-distribution.ts`, `quick-tally.ts`, `settings.ts`, `dom.ts`, `icons.ts`, `dialogs.ts`
- `src/styles/main.css`
- `index.html`, `vite.config.ts`, `package.json`, `package-lock.json`
- `scripts/validate-content.mjs`, `scripts/check-bundle.mjs`, `scripts/generate-icons.mjs`
- `tests/unit/{content,scoring,storage}.test.ts`, `tests/e2e/character-card.spec.ts`
- `.github/workflows/deploy.yml`
- `README.md`, `docs/UPDATELOG.md`

---

## 6. 단계별 실행 순서

### Phase 1 — 기반·콘텐츠 (A, B-1, B-2)
1. `types`/`content.json`에 `senior` 스키마·문구 8종 작성, 검증기 2곳 확장
2. `readAxis` 표시 점수·양쪽 점수로 확장, 카드·점수표·요약·테스트 갱신
3. `contentVersion` 일반화, `removeResult`, `tone` 설정 추가
4. 단위 테스트(content/scoring/storage) 갱신·추가, `npm run check` 통과

### Phase 2 — 실험 노트·지난 결과 (C, B-3, B-4)
1. `domain/experiments.ts`, 저장소·스토어 확장, 단위 테스트
2. `ui/experiments.ts` + 라우터, 결과 실험 패널, 홈 리마인더·버튼
3. 비교 도메인·패널, 지난 결과 삭제·이전 버전 행
4. E2E: 실험 저장→회고→완료, 비교, 삭제, 이전 버전

### Phase 3 — 교사 수업 패키지 (D)
1. `teacher-content.ts`, 가이드 대화상자 연결
2. 칠판 모드, 편집 잠금(sessionStorage), CSS
3. 인쇄 자료 대화상자 + 인쇄 전용 시트 4종 + 인쇄 CSS
4. E2E: 가이드·칠판 모드·잠금·인쇄 모드/PDF 쪽수, 320px/1280px 확인

### Phase 4 — PWA·설치·발견성 (E)
1. prompt 업데이트·오프라인 상태·업데이트 배너 (`pwa.ts`)
2. 설치 프롬프트·설정 설치 섹션, 저장 불가 배너
3. OG 이미지 생성 + 메타·robots·sitemap
4. E2E 오프라인 상태 대기 보강, 번들 점검 확장

### Phase 5 — 접근성·품질 자동화 (F, G)
1. 읽어주기 버튼 + 스텁 E2E, prefers-contrast/forced-colors CSS
2. axe E2E 테스트
3. Biome 도입·전체 적용, `check` 스크립트 갱신
4. Lighthouse CI 설정·워크플로 추가, 버전 1.1.0
5. 로컬 `npm run check` 통과 확인

### Phase 6 — 문서·배포 (H)
1. 계획서를 `docs/`로 이동·임시 파일 삭제, QA·파일럿 문서, README·UPDATELOG
2. 커밋·푸시 → GitHub Actions(build·e2e·lighthouse·deploy) 성공 확인
3. 배포 URL을 ego-browser로 열어 주요 흐름·칠판 모드·인쇄 자료·실험 노트·오프라인 새로고침 확인
4. 최종 보고에 배포 URL 포함

---

## 7. 테스트 계획 상세

### 단위 테스트
- `readAxis`: 네 축 경계(4/5), 위쪽/뒤쪽 성향의 `text`, `rawText`, `leaningScore`
- `compareScores`: 델타 0/양수/음수, 이전 결과 없음, 이전 유형 코드 미존재
- 콘텐츠 검증: 기존 + `senior` 필드 길이·문장 수·개수·금칙어·맺음말
- 저장소:
  - `contentVersion` 2 보존, `normalizeResult`
  - `removeResult` 최신순 유지·없는 항목 무시
  - 실험 추가/중복 방지/최대 10개/회고 80자·줄바꿈 정리/완료·재예약/삭제/초기화
  - `tone` 설정 기본값·저장·손상값 폴백
  - sessionStore `classLocked`
  - 지속 저장 불가 감지(probe 실패 목)
- AppStore: `removeResult`, 실험 CRUD, `setClassLocked`, `clearAllData`가 실험·잠금까지 삭제

### E2E (Playwright, CI Chromium)
- 기존 10개 시나리오 갱신(축 점수 텍스트, 버전, 오프라인 상태 대기)
- 새 시나리오:
  1. 말투(기본/중·고등) 전환 시 카드 팁·실험·요약·저장 실험 문구가 바뀐다
  2. 실험 저장 → 실험 노트에서 회고 입력·해냄 → 해낸 실험 이동, 홈 리마인더·배지, 새로고침 유지, 삭제, 데이터 초기화 시 삭제
  3. 테스트 두 번 완료 → 비교 패널 점수·델타 표시, 지난 결과 삭제 → 목록·저장소 감소
  4. 이전 버전 결과(`contentVersion: 2`) 목록 안내·카드 열기 안내·삭제
  5. 학급: 수업 가이드 열기, 칠판 모드 켜기/끄기(숨김·라벨·body 클래스·이탈 시 해제), 편집 잠금(숨김·유지·해제·데이터 초기화)
  6. 인쇄 자료 대화상자: 4종 버튼 + window.print 스텁으로 `data-print-mode` 캡처, 실험 카드 프리셋/직접 입력 반영
  7. 문항 읽어주기 스텁: speak 텍스트·cancel·문항 이동 시 정지
  8. axe 자동 접근성 검사(주요 화면·대화상자)
  9. PDF 쪽수: 결과 카드·포스터·활동지·환경 실험 카드·가정 안내문 각 1페이지

---

## 8. 리스크와 대응

| 리스크 | 대응 |
| --- | --- |
| 축 점수 표시 변경으로 기존 테스트·문서와 불일치 | `text`(가까운 쪽 기준)·`rawText`(양쪽 원점수)를 함께 제공하고 단위·E2E·README를 한 번에 갱신. 원점수 계산·저장은 변경하지 않음 |
| 중·고등 말투 문구 품질 | 금칙어·길이·맺음말 검증 유지, 단정·평가 표현 금지, 구현 후 전체 문구 재검토 |
| prompt 업데이트로 오프라인 첫 설치 동작 변화 | `onOfflineReady` 시점에만 “오프라인 사용 가능” 표시, E2E에서 상태 확인 후 오프라인 전환. 첫 설치 후 새 버전은 배너로 안내 |
| 인쇄 자료 4종으로 CSS 복잡도 증가 | 인쇄 전용 DOM을 화면과 분리(`.print-only`), 모드별 표시 규칙 단순화, PDF 쪽수 자동 검증 |
| 칠판 모드·큰 글자·320px 충돌 | 칠판 모드 확대 규칙은 넓은 화면 중심, 좁은 화면에서는 반응형 그리드 유지. E2E + 수동 320/1280 확인 |
| OG 이미지 한글 렌더 품질 | sharp SVG 렌더 결과를 이미지로 직접 확인, 깨지면 HTML/브라우저 캡처 대신 아이콘·도형 중심 디자인으로 대체 |
| Lighthouse CI 환경 변동 | 성능은 warn, 접근성·SEO·모범 사례만 error. Chromium 경로 명시, 실패 시 로그로 원인 수정 |
| Biome 도입으로 대규모 diff | 포맷 전용 커밋을 섞지 않고 기능 변경과 함께 최종 검증, 동작 변화 없는 포맷만 적용 |
| 일정 증가 | Phase별로 `npm run check`·관련 E2E를 확인하며 진행, 각 Phase 끝에 동작 확인 |

---

## 9. 예상 규모

- 코드: 신규 UI 3~4개, 도메인 2개, 테스트 15~20개 추가, CSS 약 400~600줄 추가
- 문서: README·UPDATELOG·QA·파일럿·계획서
- 예상: 사람 기준 2~3일, 에이전트 작업 Phase 1~6 순차 진행
