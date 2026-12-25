export interface LocalizedText {
  ko: string;
  en: string;
}

export interface UpdateRelease {
  version: string;
  title: LocalizedText;
  items: LocalizedText[];
}

export interface UpdateDay {
  /** YYYY-MM-DD (기기 로컬 날짜 기준) */
  date: string;
  releases: UpdateRelease[];
}

/**
 * 처음 제작한 날부터 지금까지의 업데이트 내역.
 * docs/UPDATELOG.md를 바탕으로 날짜별·오래된 버전 순서로 정리한다.
 * 새 버전이 나오면 맨 아래에 항목을 추가한다.
 */
export const UPDATE_HISTORY: readonly UpdateDay[] = [
  {
    date: '2026-12-24',
    releases: [
      {
        version: '1.0.0',
        title: {
          ko: '공부 캐릭터 카드가 처음 만들어졌어요',
          en: 'The Study Character Card is born',
        },
        items: [
          {
            ko: '9문항·3축(시간대·진행 방식·공부 환경)·8유형 테스트와 결과 카드',
            en: 'A 9-question test across 3 axes (time, planning, environment) with 8 types and a result card',
          },
          {
            ko: '별명·테마 3종(기본/노을/숲)·날짜 표시, PNG 저장·인쇄(PDF)·요약 복사',
            en: 'Nickname, 3 themes (Basic/Sunset/Forest), date toggle, PNG save, print (PDF), and summary copy',
          },
          {
            ko: '교사용 한 기기 학급 분포: 손들기 빠른 집계·이어서 하기·토론 질문',
            en: 'One-device class distribution for teachers: quick hand-count tally, pass-the-device mode, and discussion questions',
          },
          {
            ko: '설정·오프라인 PWA·접근성·내 기록은 이 기기에만 저장',
            en: 'Settings, offline PWA, accessibility, and records saved only on this device',
          },
        ],
      },
      {
        version: '1.1.0',
        title: {
          ko: '결과를 더 깊게 보고, 교실에서 더 쓰기 쉽게',
          en: 'Deeper results and easier classroom use',
        },
        items: [
          {
            ko: '3축 점수를 더 쉽게 읽는 표기(가까운 쪽 점수와 양쪽 점수 병기)와 설명 말투(기본/중·고등)',
            en: 'Clearer axis scores (nearest-side score plus both scores) and explanation tones (Standard / Middle–High)',
          },
          {
            ko: '오늘 해볼 실험을 저장하는 실험 노트, 3일 뒤 홈 리마인더와 한 줄 돌아보기',
            en: "Experiment note for saving today's experiment, a 3-day home reminder, and a one-line reflection",
          },
          {
            ko: '지난 결과 3축 비교·개별 삭제·이전 버전 안내',
            en: 'Compare past results across 3 axes, delete individual results, and see old-version notices',
          },
          {
            ko: '교사용 수업 가이드·칠판 모드·편집 잠금·인쇄 자료 4종, 새 버전 알림 배너·문항 읽어주기·Lighthouse CI',
            en: 'Teacher lesson guide, board mode, edit lock, 4 printable sheets, update banner, question read-aloud, and Lighthouse CI',
          },
        ],
      },
      {
        version: '1.2.0',
        title: {
          ko: '이어 풀기·카드 옮기기·시험 루틴·학급 확장',
          en: 'Resume tests, pass cards on, exam routines, and more class tools',
        },
        items: [
          {
            ko: '테스트 도중 새로고침해도 풀던 곳에서 이어 풀기, 쉬운 말 문항 설정',
            en: 'Resume from the same question after a refresh, and an easy-reading question mode',
          },
          {
            ko: 'QR로 결과 카드 옮기기, 실험 노트 캘린더 추가(.ics), 세 축 변화 그래프',
            en: 'Pass a result card by QR, add experiment reviews to a calendar (.ics), and view 3-axis trend charts',
          },
          {
            ko: '학급 확장: 되돌리기·예시 분포·스냅샷·백업/복원·이번 주 환경 실험·인쇄물 QR',
            en: 'Class add-ons: undo, sample distribution, snapshots, backup/restore, weekly class experiment, and printable QR codes',
          },
          {
            ko: '시험 기간 루틴 카드, 수업 타이머, 학급 맞춤 문항(JSON), 여러 기기 실시간 방(선택 설정)',
            en: 'Exam-period routine cards, lesson timer, local custom questions (JSON), and optional multi-device live rooms',
          },
        ],
      },
      {
        version: '1.2.1',
        title: {
          ko: '휴대폰에서 사진함에 더 쉽게 저장',
          en: 'Easier saving to the photo library on phones',
        },
        items: [
          {
            ko: '모바일에서는 ‘사진함에 저장’ 버튼이 공유 시트를 열어 사진 앱으로 저장',
            en: 'On mobile, the ‘Save to Photos’ button opens the share sheet so you can save to your photo app',
          },
          {
            ko: '공유 시트를 지원하지 않는 기기는 길게 눌러 저장·인쇄 안내로 대체',
            en: 'Devices without a share sheet fall back to long-press save and print guidance',
          },
          {
            ko: '모바일 저장 흐름 E2E 3개 추가',
            en: 'Added 3 E2E tests for the mobile saving flow',
          },
        ],
      },
      {
        version: '1.3.0',
        title: {
          ko: '업데이트 내역·영어 지원·문항 자동 읽어주기·이름 입력',
          en: 'Update history, English support, auto read-aloud, and name entry',
        },
        items: [
          {
            ko: '홈의 ‘업데이트 내역’ 버튼으로 날짜별 변화를 오버레이 팝업에서 보기',
            en: 'See date-by-date changes in an overlay popup from the ‘Update history’ button on Home',
          },
          {
            ko: '영어(English) 지원: 설정에서 언어를 바꾸면 문항·유형·화면 문구가 영어로 표시',
            en: 'English support: switch language in Settings to show questions, types, and screen text in English',
          },
          {
            ko: '설문을 시작할 때 이름 또는 별명을 입력하고 결과 카드에 내 이름 표시',
            en: 'Enter your name or nickname when starting the survey and see it on your result card',
          },
          {
            ko: '각 문항을 처음 볼 때 자동으로 한 번 읽어주고, ‘읽어주기 끄기’ 버튼으로 끌 수 있음',
            en: 'Each question is read aloud once when first shown, and the ‘Turn off read-aloud’ button stops it',
          },
          {
            ko: '시각 회귀·오프라인·언어·자동 읽어주기 E2E 등 QA 자동화 보강',
            en: 'Expanded automated QA with visual, offline, language, and read-aloud E2E checks',
          },
        ],
      },
    ],
  },
];
