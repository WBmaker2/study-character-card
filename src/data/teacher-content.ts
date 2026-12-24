/** 교사용 수업 가이드·인쇄 자료에 쓰는 정적 콘텐츠. */

export interface QuickStartStep {
  title: string;
  detail: string;
}

export interface LessonStep {
  time: string;
  title: string;
  detail: string;
}

export interface LessonFlow {
  id: 'short' | 'full';
  label: string;
  total: string;
  summary: string;
  steps: LessonStep[];
}

export const QUICK_START_STEPS: readonly QuickStartStep[] = [
  {
    title: '학급 인원 정하기 (선택)',
    detail:
      '분포 화면의 인원 수정에서 학급 인원을 정하면 참여율을 볼 수 있어요. 0이면 제한 없이 집계해요.',
  },
  {
    title: '모으기 방법 고르기',
    detail:
      '손들기 빠른 집계는 손을 든 학생을 유형별로 바로 세요. 이어서 하기는 기기를 돌려가며 학생이 결과 화면에서 익명으로 추가해요.',
  },
  {
    title: '분포 보며 함께 이야기하기',
    detail:
      '칠판 모드로 분포를 크게 보여 주고 토론 질문 2개로 공부 환경을 이야기해요. 인쇄 자료로 활동지와 환경 실험 카드를 나눠 줄 수 있어요.',
  },
];

export const ANONYMOUS_TIPS: readonly string[] = [
  '손을 들면 친구에게 유형이 보일 수 있어요. 눈을 감고 손을 들거나 종이에 적어 내는 방법을 함께 안내해 주세요.',
  '참여가 부담스러운 학생은 건너뛰어도 괜찮다고 먼저 말해 주세요.',
  '분포는 개인 기록이 아니라 학급 환경을 이야기하는 재료로만 사용해요. 결과를 성적·행동 평가·상담 기록에 넣지 않아요.',
];

export const LESSON_FLOWS: readonly LessonFlow[] = [
  {
    id: 'short',
    label: '20~30분 수업',
    total: '25분 내외',
    summary: '테스트와 짧은 토론, 환경 실험 하나를 정하는 기본 흐름이에요.',
    steps: [
      {
        time: '5분',
        title: '테스트하기',
        detail: '학생이 각자 또는 기기를 돌려가며 9문항에 답하고 카드를 받아요.',
      },
      {
        time: '5분',
        title: '짝과 카드 소개',
        detail: '짝에게 유형 이름과 오늘 해볼 실험을 한 가지씩 소개해요.',
      },
      {
        time: '10분',
        title: '분포 보기 · 토론',
        detail: '우리 반 분포를 함께 보고 토론 질문 2개로 이야기해요.',
      },
      {
        time: '5분',
        title: '환경 실험 정하기',
        detail: '우리 반이 이번 주에 해볼 환경 실험 하나를 골라요.',
      },
    ],
  },
  {
    id: 'full',
    label: '40분 수업',
    total: '40분',
    summary: '카드를 꾸미고 소개하는 시간과 실천 계획을 세우는 시간을 넉넉히 담았어요.',
    steps: [
      {
        time: '5분',
        title: '테스트하기',
        detail: '9문항에 답하고 나만의 공부 캐릭터 카드를 받아요.',
      },
      {
        time: '10분',
        title: '카드 꾸미기 · 소개',
        detail: '별명·테마를 골라 카드를 꾸미고, 모둠에서 한 명씩 소개해요.',
      },
      {
        time: '10분',
        title: '분포 보기 · 토론',
        detail: '칠판 모드로 분포를 크게 보고 토론 질문으로 이야기해요.',
      },
      {
        time: '10분',
        title: '환경 실험 정하기',
        detail: '환경 실험 카드를 함께 작성하고 이번 주 실천 계획을 정해요.',
      },
      {
        time: '5분',
        title: '마무리',
        detail: '고른 실험을 실험 노트에 저장하고 3일 뒤 스스로 돌아보기로 약속해요.',
      },
    ],
  },
];

export const CONVERSATION_GOOD: readonly string[] = [
  '이 카드에서 너랑 비슷하다고 느낀 부분은 어디야?',
  '오늘 해볼 실험 중에 지금 가장 해볼 만한 건 뭐야?',
  '공부할 때 어떤 시간과 자리가 제일 편해?',
];

export const CONVERSATION_AVOID: readonly string[] = [
  '너는 즉흥형이니까 계획은 못 세우겠네.',
  '이 유형은 성적이 안 오르는 유형이야.',
  '너는 원래 이래.',
];

export const EXPERIMENT_PRESETS: readonly string[] = [
  '조용한 10분 시간 갖기',
  '짝에게 5분 설명하기',
  '수업 시작 전 오늘 목표 3가지 말하기',
  '자리 바꿔 앉아 보기',
];

export const EXPERIMENT_CUSTOM_MAX = 40;

export type PrintMode = 'poster' | 'worksheet' | 'experiment' | 'family';

export interface PrintMaterialInfo {
  mode: PrintMode;
  title: string;
  description: string;
  buttonLabel: string;
}

export const PRINT_MATERIALS: readonly PrintMaterialInfo[] = [
  {
    mode: 'poster',
    title: '분포 포스터',
    description: '8유형·3축 분포와 토론 질문 2개, 존중 문구를 A4 한 장에 담아요.',
    buttonLabel: '포스터 인쇄',
  },
  {
    mode: 'worksheet',
    title: '토론 활동지',
    description:
      '모둠이 분포를 보고 적으며 이야기하는 활동지예요. 상단에 현재 분포 요약이 들어가요.',
    buttonLabel: '활동지 인쇄',
  },
  {
    mode: 'experiment',
    title: '환경 실험 카드',
    description:
      '이번 주에 실천할 환경 실험을 적어 붙이는 카드예요. 아래에서 실험을 고르거나 직접 입력해요.',
    buttonLabel: '실험 카드 인쇄',
  },
  {
    mode: 'family',
    title: '가정 안내문',
    description: '학부모님께 건네는 대화 안내 한 장이에요. 개인별 결과나 점수는 들어가지 않아요.',
    buttonLabel: '가정 안내문 인쇄',
  },
];

export const FAMILY_AXIS_GUIDE: readonly { title: string; text: string }[] = [
  {
    title: '아침 · 저녁',
    text: '하루 중 언제 머리가 더 맑은지 살펴본 결과예요. 아침형과 저녁형 중 어느 쪽이 더 편한지 보여 줘요.',
  },
  {
    title: '계획 · 즉흥',
    text: '공부를 시작할 때 할 일을 미리 정하는 편인지, 떠오르는 대로 하는 편인지 살펴본 결과예요.',
  },
  {
    title: '함께 · 혼자',
    text: '친구와 함께할 때 집중이 잘되는지, 조용한 혼자만의 공간이 필요한지 살펴본 결과예요.',
  },
];
