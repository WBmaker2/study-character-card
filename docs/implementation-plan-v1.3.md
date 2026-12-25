# 공부 캐릭터 카드 v1.3.0 구현 계획 — 업데이트 내역 · 영어 지원 · 문항 자동 읽어주기 · QA 보강

> 2026-12-24 대화에서 정한 v1.3.0 작업 범위를 구현하기 전에 정리한 계획이다.  
> 백엔드(실시간 학급 분포 서버·Supabase 적용)는 이번 범위에서 제외한다.  
> 구현 결과와 배포 내역은 `docs/UPDATELOG.md`와 `README.md`에 기록한다.

| 항목 | 내용 |
| --- | --- |
| 작성일 | 2026-12-24 |
| 대상 | `study-character-card` v1.2.1 → v1.3.0 |
| 배포 | https://wbmaker2.github.io/study-character-card/ |
| 콘텐츠 버전 | `contentPack.version`은 1 유지 (문항 9개·3축·채점 규칙·유형 8개 변동 없음) |
| 원칙 | 기본 빌드 네트워크 요청 0건, 개인정보 미수집, 진단·평가 표현 금지, 초기 전송량 gzip 150KB 이하 |

---

## 0. 범위

### 구현하는 것

| ID | 구분 | 항목 | 내용 |
| --- | --- | --- | --- |
| D1 | 업데이트 내역 | 날짜별 기록 데이터 | `docs/UPDATELOG.md`를 바탕으로 처음 제작 시점부터 현재까지 날짜별·버전별 기록을 `src/data/updates.ts`에 구조화 |
| D2 | 업데이트 내역 | 홈 버튼 + 오버레이 팝업 | 홈(랜딩)에 `업데이트 내역` 버튼을 두고, 누르면 `<dialog>` 오버레이 팝업으로 날짜별 기록을 순서대로 표시 |
| I1 | 다국어 | 언어 설정·저장 | `Settings.locale`(`ko`/`en`, 기본 `ko`), 설정에 언어 선택, `<html lang>` 반영, 새로고침 후 유지 |
| I2 | 다국어 | 영어 콘텐츠팩 | `src/data/content.en.json`(9문항·쉬운 말 문항·8유형·중·고등 말투·면책) 추가, 언어별 검증 규칙(`LANGUAGE_RULES`) |
| I3 | 다국어 | UI 문구 이중 언어 | `src/i18n`의 `t(ko, en)`/`pick()`로 홈·테스트·결과·실험 노트·시험 루틴·설정·공유·학급 화면·수업 가이드·인쇄 자료·업데이트 팝업 문구를 영어로 전환 |
| I4 | 다국어 | 교사 콘텐츠 영어 | 시험 기간 루틴 문구(`exam-routine`), 교사용 가이드·인쇄 자료 문구(`teacher-content`) 영어 버전 |
| I5 | 다국어 | 형식·음성 | 날짜 표기, 선택지·테마·말투 라벨, 축 점수 문장, 문항 읽어주기 언어(`ko-KR`/`en-US`)를 현재 언어에 맞춤 |
| R1 | 문항 읽어주기 | 자동 읽어주기 | 설문 화면에서 각 문항을 처음 볼 때 1회 기본으로 읽어줌(같은 문항으로 돌아왔을 때는 반복하지 않음) |
| R2 | 문항 읽어주기 | 끄기 버튼 | `읽어주기 끄기` 버튼을 누르면 앞으로 자동으로 읽지 않음. 설정(`autoRead`)에 저장되고 버튼은 `읽어주기 켜기`로 바뀜. 수동 `문항 읽어주기`는 계속 사용 가능 |
| N1 | 이름 입력 | 설문 시작 이름·별명 | 설문 첫 문항 화면에서 이름 또는 별명(선택, 최대 8자)을 입력. 입력값은 `settings.nickname`에 저장되어 결과 카드에 `○○님의 카드`로 표시 |
| N2 | 이름 입력 | 결과 카드 표시 | 결과 카드의 이름 줄은 입력한 이름이 있을 때만 보이고, 결과 화면의 `이름 또는 별명` 입력·지우기와 연동. 고정 예시 이름(`예: 민지`)은 안내 문구에서 제거 |
| Q1 | QA 보강 | 시각 회귀 확장 | 기존 3개(결과 카드 테마 3종·홈 320px·예시 분포)에 시험 기간 루틴·수업 타이머·QR 전달·업데이트 내역 팝업·영어 홈 화면 스냅샷 추가 |
| Q2 | QA 보강 | 오프라인 E2E | v1.2·v1.3 기능(시험 루틴·업데이트 내역)이 오프라인 새로고침 후에도 동작하는지 확인 |
| Q3 | QA 보강 | 키보드·모션·언어 E2E | 업데이트 내역 팝업 ESC·닫기·배경 클릭·초점, 자동 읽어주기·끄기 버튼, 이름 입력, 언어 전환 후 영어 홈·문항·결과 카드·학급·시험 루틴, axe 자동 접근성 검사 포함 |
| Q4 | QA 보강 | PWA 자동 점검 | 설치된 Lighthouse 13.9에는 PWA 카테고리가 없어(performance·accessibility·best-practices·seo·agentic-browsing만 제공) `lighthouserc.json`에는 추가하지 않고, `scripts/check-bundle.mjs`에서 매니페스트 필수 필드·192/512/maskable 아이콘·서비스 워커 precache를 점검하도록 보강 |

### 하지 않는 것 (이번 범위 밖)

- **백엔드**: Supabase 프로젝트 생성·SQL 적용, 실시간 학급 분포 RPC/폴링 동작 변경, 서버 저장·분석
- 수동 실기기 QA(`docs/QA-CHECKLIST.md`), 학급 파일럿·Think-aloud(`docs/PILOT-GUIDE.md`)
- vibehong.shop 아카이브 등록, 운영 도메인·미러
- 콘텐츠 원문의 문화별 최종 검수(영어 번역 초안은 구현하고, 검수 필요 항목은 문서에 남김)

---

## 1. 업데이트 내역 (D1·D2)

### 데이터 (`src/data/updates.ts`)

```ts
export interface UpdateRelease {
  version: string;      // '1.0.0' | '1.1.0' | ...
  title: string;        // 버전 한 줄 제목 (ko/en)
  items: { ko: string; en: string }[]; // 바뀐 점 목록
}

export interface UpdateDay {
  date: string;         // 'YYYY-MM-DD' (로컬 기준)
  releases: UpdateRelease[];
}

export const UPDATE_HISTORY: readonly UpdateDay[] = [...]; // 오래된 날짜·버전 → 최신 순
```

- `docs/UPDATELOG.md`의 2026-12-24 기록(v1.0.0 → v1.3.0)을 날짜별로 묶어 정리한다.
- 날짜는 `YYYY-MM-DD` 형식, 하루 안에서는 오래된 버전 → 최신 버전 순으로 둔다.
- 최신 항목은 현재 버전(`__APP_VERSION__`)과 비교해 `최신` 배지를 붙인다.
- 새 버전이 생기면 `UPDATE_HISTORY` 맨 아래에 항목을 추가한다.

### 화면 (`src/ui/updates.ts`)

- 홈 화면 아래쪽(면책 문구 위)에 `업데이트 내역` 버튼(`#open-updates`, `data-testid="open-updates"`)과 소개 문구를 둔다.
- 버튼을 누르면 네이티브 `<dialog class="modal updates-modal">`로 오버레이 팝업을 연다.
  - `showModal()` + `::backdrop` 어두운 오버레이, 바깥 클릭·ESC로 닫기
  - 제목 `업데이트 내역`, 닫기 버튼(`aria-label="업데이트 내역 닫기"`), 아래 `닫기` 버튼
  - 날짜별 제목(`2026년 12월 24일` / `December 24, 2026`) → 버전 카드(`v1.0.0`, 제목, 항목 목록, 최신 배지)
  - 처음 제작 날짜부터 현재까지 순서대로 표시
- 접근성: `aria-labelledby`, 제목으로 초점 이동, 열린 동안 배경 스크롤 잠금(네이티브 dialog), 320px 폭에서 가로 넘침 없음, axe 위반 0건.
- 스타일: `src/styles/v1-3-features.css`에 타임라인 형태로 추가하고 `main.css`에서 불러온다.

---

## 2. 다국어(영어) 지원 (I1~I5)

### 2.1 i18n 기반 (`src/i18n/index.ts`)

- `SUPPORTED_LOCALES = ['ko', 'en']`, `LOCALE_PROFILES`에 `label`·`htmlLang`·문장 맺음말 규칙 추가.
- 현재 언어 상태와 헬퍼:
  - `resolveLocale(value)` / `applyLocale(value)` — `document.documentElement.lang` 반영
  - `getLocale()` — 현재 언어
  - `t(ko, en)` / `pick(ko, en)` — 현재 언어에 맞는 문구 선택(문구 쌍을 코드 가까이에 둔다)
  - `questionTextFor(question, { easyRead })` — 기존 유지
  - `answerOptionsFor(locale)` — 선택지 라벨(ko/en)
  - `speechLang()` — `ko-KR` / `en-US`
- 공통 형식: `formatDateKo`·`formatDateTimeKo`가 현재 언어에 맞는 표기(한국어 `2026. 12. 24.`, 영어 `Dec 24, 2026`)를 사용.

### 2.2 설정·저장소

- `Settings`에 `locale: Locale`(기본 `'ko'`), `autoRead: boolean`(기본 `true`) 추가.
- `src/storage/local.ts`의 `normalizeSettings`에서 지원하지 않는 locale은 기본값으로 되돌리고, boolean만 반영.
- 설정 대화상자에 `언어` 2택(한국어 / English, `name="setting-locale"`). 바꾸면 저장 후 화면을 다시 불러와 모든 문구·콘텐츠·`lang`을 일관되게 적용.
- 데이터 초기화 시 locale은 `ko`로 돌아간다.

### 2.3 콘텐츠팩·검증

- `src/data/content.en.json`: `content.json`과 같은 구조로 9문항·`easyText`·8유형(설명·강점 3·주의점 2·팁 3·오늘 실험·함께 팁)·`senior`(별도 문체)·면책 문구를 영어로 작성.
- `src/domain/content.ts`와 `scripts/validate-content.mjs`에 `LANGUAGE_RULES` 추가:
  - 한국어: 기존 규칙 유지
  - 영어: 문장 맺음말(`.` 등), 금칙어 목록, 면책에 `not a diagnosis` 포함, 영어 문장에 맞는 길이 상한
- `validate-content.mjs`가 `content.json`과 `content.en.json`을 모두 검사하고, 빌드 전에 실패하면 빌드되지 않게 한다.
- `validateContentPack(pack, locale)` / `applyContentPack(pack, locale)`를 언어별 규칙으로 동작하게 하고, 현재 언어 기본 팩을 고르는 `setContentLocale(locale)` 추가.
- 학급 맞춤 문항(JSON)은 현재 언어 기준으로 검증하고, 다운로드도 현재 언어 콘텐츠팩을 내려받는다.

### 2.4 화면 문구

- `src/ui/*`의 사용자에게 보이는 문구를 `t(ko, en)`/`pick()`로 이중화한다.
  - 홈, 테스트, 결과, 결과 카드, 공유·QR 전달, 실험 노트, 시험 기간 루틴, 설정, 업데이트 내역, 참여 화면
  - 학급 분포·빠른 집계·실시간 방 패널·수업 가이드·수업 타이머·인쇄 자료·맞춤 문항 편집
  - 대화상자 공통 문구, 토스트·스크린리더 안내, `index.html`의 정적 크롬(헤더·푸터·PWA 배너·저장 안내)
- `src/domain/*`에서 화면에 표시되는 문구(축 점수 문장 `아침 쪽 6/9` → `Morning side 6/9`, 비교 변화 라벨, 입력 검증 메시지, 저장소 오류 메시지)도 현재 언어에 맞춘다.
- `src/data/exam-routine.ts`·`src/data/teacher-content.ts`에 영어 문구를 추가하고 현재 언어로 선택한다.
- `src/app/pwa.ts`의 오프라인 상태 라벨 등 공통 상태 문구도 이중화한다.

### 2.5 공유·저장 호환

- 저장된 결과(`myResults`)·QR 공유 코드(`scc1.`)·백업 JSON의 형식은 바꾸지 않는다.
- 받은 QR 카드는 받은 기기의 언어로 유형 이름·설명을 보여 준다(유형 코드는 그대로).

---

## 3. 문항 자동 읽어주기 (R1·R2)

### 3.1 동작

- 설문 화면(`src/ui/test.ts`)에서 음성 합성이 가능한 브라우저는 기본적으로(`settings.autoRead = true`) 각 문항을 **처음 볼 때 1회** 자동으로 읽어준다.
  - `viewedQuestionIds` 집합으로 이미 본 문항을 기억해 `이전`/`다음 문항`으로 돌아와도 다시 자동으로 읽지 않는다.
  - `처음부터 다시`를 누르면 본 문항 기록을 비워 다시 처음부터 자동으로 읽는다.
  - 문항을 넘기면 이전 읽어주기를 멈추고 새 문항을 읽는다.
- 문항 도구 영역에 `읽어주기 끄기` 버튼(`#toggle-auto-read`, `data-testid="toggle-auto-read"`)을 둔다.
  - 누르면 현재 읽어주기를 멈추고 `settings.autoRead = false`로 저장 → 앞으로 자동으로 읽지 않는다. 버튼은 `읽어주기 켜기`로 바뀐다.
  - 다시 누르면 `autoRead = true`로 저장 → 다음 새 문항부터 다시 자동으로 읽는다.
  - 설정은 기기에 저장되어 새로 테스트해도 유지된다.
- 기존 수동 `문항 읽어주기`/`읽기 중지` 버튼은 그대로 두어, 자동 읽어주기를 꺼도 원할 때 현재 문항을 다시 들을 수 있다.
- 음성 합성을 지원하지 않는 브라우저에서는 버튼을 숨기고 자동 읽지 않는다.

---

## 3.5 설문 시작 이름·별명 입력 (N1·N2)

- 설문 첫 문항(Q1) 화면 위에 `이름 또는 별명` 입력 칸(`#test-name-input`, `data-testid="test-name-input"`)과 `지우기` 버튼을 둔다.
  - 선택 입력·최대 8자, 기존 `validateNickname` 규칙(이모지·줄바꿈·제어문자 불가, HTML은 텍스트로만 렌더)을 그대로 쓴다.
  - 입력할 때마다 검사해 통과하면 `settings.nickname`에 저장하고, 실패하면 오류 메시지(`#test-name-error`)를 보여 주고 저장하지 않는다.
  - 첫 문항에만 보이고, 새로고침으로 이어 풀 때는 저장된 이름을 그대로 쓴다.
- 결과 카드는 입력한 이름이 있을 때만 `○○님의 카드`(영어 `○○'s card`) 줄을 보여 준다. 이름이 비면 줄을 숨긴다.
- 결과 화면의 이름 입력도 `이름 또는 별명`으로 맞추고 고정 예시 `예: 민지` 안내를 없앤다. 이름을 바꾸거나 지우면 카드·요약·QR 전달에 바로 반영된다.
- `다음 학생 시작`은 기존처럼 이름을 비운다.

---

## 4. QA 자동화 보강 (Q1~Q4)

- **시각 회귀** (`tests/e2e/visual.spec.ts`): 기존 3개에 시험 기간 루틴 카드, 수업 타이머 대화상자, QR 전달 대화상자, 업데이트 내역 팝업, 영어 홈 화면을 추가하고 기준 이미지를 갱신한다.
- **오프라인 E2E**: 오프라인 전환 후 시험 루틴·업데이트 내역 팝업·실험 노트가 열리고, 기존 결과·설정이 유지되는지 확인.
- **자동 읽어주기 E2E**: 가짜 음성 합성으로
  - 첫 문항 진입 시 자동 1회 읽기
  - 다음 문항 진입 시 자동 읽기
  - `이전`으로 돌아왔을 때 다시 읽지 않음
  - `읽어주기 끄기` 후 다음 문항은 읽지 않고, 버튼이 `읽어주기 켜기`로 바뀌고 설정에 저장됨
  - 수동 `문항 읽어주기`는 계속 동작
- **언어 E2E**: 설정에서 English 선택 → 새로고침 후 홈·문항·결과 카드가 영어 문구·`content.en` 문장으로 표시, `document.documentElement.lang === 'en'`, 다시 한국어로 되돌리기.
- **업데이트 내역 E2E**: 홈 버튼 → 팝업 열림, 날짜·버전 순서, 최신 배지, 닫기·ESC·배경 클릭, axe 위반 없음.
- **단위 테스트**: 업데이트 데이터 구조/날짜 순서, locale 설정 저장·정규화, `validateContentPack` 영어팩 통과·잘못된 영어팩 거부, 자동 읽어주기 설정 기본값, 영어 시험 루틴 검증.
- **PWA 점검**: Lighthouse 13.9는 PWA 카테고리를 제공하지 않으므로 `check-bundle.mjs`가 매니페스트 필수 필드(`name`·`short_name`·`start_url`·`display`), 192/512/maskable 아이콘, 서비스 워커 precache를 점검한다. 기존 Lighthouse 예산(접근성·모범 사례·SEO·성능)은 유지한다.

---

## 5. 파일 영향 목록

### 신규

- `docs/implementation-plan-v1.3.md`
- `src/data/updates.ts`, `src/data/content.en.json`
- `src/ui/updates.ts`
- `src/styles/v1-3-features.css`
- `tests/unit/updates.test.ts`, `tests/unit/i18n.test.ts`(확장)
- `tests/e2e/v1-3.spec.ts`

### 수정

- `src/i18n/index.ts`, `src/app/{store,router,pwa}.ts`, `src/main.ts`, `src/storage/local.ts`
- `src/domain/{types,content,scoring,comparison,nickname,experiments,class-experiment,exam-routine,backup,snapshots}.ts`
- `src/data/{exam-routine,teacher-content}.ts`
- `src/ui/*.ts` (홈·테스트·결과·카드·공유·실험·시험 루틴·학급·교사용·설정·업데이트)
- `index.html`, `scripts/validate-content.mjs`, `scripts/check-bundle.mjs`(필요 시)
- `lighthouserc.json`(PWA 카테고리 지원 시), `tests/e2e/visual.spec.ts`(+ 기준 이미지)
- `tests/unit/{storage,content,i18n}.test.ts`, `tests/e2e/{character-card,v1-2}.spec.ts`(기존 기대값 조정)
- `package.json`, `package-lock.json`(버전 1.3.0)
- `README.md`, `docs/UPDATELOG.md`, `docs/QA-CHECKLIST.md`, `docs/PILOT-GUIDE.md`

---

## 6. 단계별 실행 순서

1. **기반**: 버전 1.3.0, `Settings.locale`·`autoRead`, 저장소 정규화, `src/i18n` 헬퍼.
2. **업데이트 내역**: `content.en.json` 작성보다 먼저 `src/data/updates.ts`(한국어/영어 문구)와 `src/ui/updates.ts`, 홈 버튼·스타일, 단위 테스트.
3. **영어 콘텐츠·검증**: `content.en.json`, `LANGUAGE_RULES`, `validate-content.mjs`, `content.ts` 로케일 전환, 시험 루틴·교사 콘텐츠 영어.
4. **문항 자동 읽어주기·이름 입력**: `test.ts` 첫 문항 이름 입력과 결과 카드 표시, 자동 읽기·끄기 버튼, 설정 저장, E2E.
5. **화면 문구 이중화**: `src/ui/*`·`src/domain/*`·`index.html`·`pwa.ts`의 사용자 문구를 `t()`로 전환하고 영어 화면 확인.
6. **QA 보강**: 시각 회귀 확장·기준 이미지 갱신, 오프라인·언어·자동 읽기 E2E, Lighthouse 확인, axe.
7. **검증**: `npm run check`(lint → 콘텐츠 검증 → 타입 → 단위 → 빌드 → 번들/CSP/PWA), `npm run test:e2e`, `npm run test:visual`.
8. **문서**: README·QA 체크리스트·파일럿 가이드·UPDATELOG 갱신.

---

## 7. 완료 정의(DoD)

- [ ] 홈 `업데이트 내역` 버튼 → 날짜별 기록 오버레이 팝업이 열리고 닫기·ESC·배경 클릭이 동작
- [ ] 설정에서 English 선택 시 홈·테스트·결과·주요 대화상자·인쇄 자료가 영어로 표시되고 `content.en.json` 문항·유형이 적용됨
- [ ] 문항을 처음 볼 때 자동으로 1회 읽고, `읽어주기 끄기` 후에는 자동으로 읽지 않으며 설정이 유지됨
- [ ] 설문 첫 화면에서 이름을 입력하면 결과 카드에 `○○님의 카드`로 표시되고, 비우면 이름 줄이 숨겨짐
- [ ] `npm run check` 통과 (콘텐츠 검증이 한국어·영어팩 모두 통과, 초기 gzip 150KB 이하, 매니페스트·SW 점검)
- [ ] 단위 테스트·E2E(기존 + 신규)·시각 회귀 통과
- [ ] 백엔드(Supabase) 변경 없음, 기본 빌드 `connect-src 'none'` 유지
- [ ] README·UPDATELOG·QA 체크리스트·파일럿 가이드 최신화
