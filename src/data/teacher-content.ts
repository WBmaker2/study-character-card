/** 교사용 수업 가이드·인쇄 자료에 쓰는 정적 콘텐츠. */

import { pick } from '../i18n';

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

const QUICK_START_STEPS_EN: readonly QuickStartStep[] = [
  {
    title: 'Set class size (optional)',
    detail:
      'Set the class size with Edit count on the distribution screen to see the participation rate. If it is 0, responses are counted without a limit.',
  },
  {
    title: 'Pick how to collect responses',
    detail:
      'Quick hand tally counts raised hands by type right away. Continue lets students pass a device around and add responses anonymously on the result screen.',
  },
  {
    title: 'Talk together about the distribution',
    detail:
      'Show the distribution large in Board mode and talk about study environments with the two discussion questions. You can hand out the worksheet and experiment cards from Print materials.',
  },
];

const ANONYMOUS_TIPS_EN: readonly string[] = [
  'When students raise their hands, friends may see their type. Please also suggest raising hands with eyes closed or writing answers on paper.',
  'Please tell students first that anyone who feels uncomfortable taking part may skip.',
  'The distribution is only a way to talk about the class environment, not a personal record. Do not use the results for grades, behavior evaluations, or counseling records.',
];

const LESSON_FLOWS_EN: readonly LessonFlow[] = [
  {
    id: 'short',
    label: '20–30 min lesson',
    total: 'About 25 min',
    summary: 'A basic flow with the test, a short discussion, and one experiment to try.',
    steps: [
      {
        time: '5 min',
        title: 'Take the test',
        detail:
          'Students answer 9 questions on their own or by passing a device around, then get their card.',
      },
      {
        time: '5 min',
        title: 'Share cards with a partner',
        detail: 'Each student tells a partner their type name and one experiment to try today.',
      },
      {
        time: '10 min',
        title: 'View distribution · Discuss',
        detail:
          'Look at the class distribution together and talk using the two discussion questions.',
      },
      {
        time: '5 min',
        title: 'Choose an experiment',
        detail: 'Pick one experiment for the class to try this week.',
      },
    ],
  },
  {
    id: 'full',
    label: '40 min lesson',
    total: '40 min',
    summary: 'A fuller flow with time to decorate and share cards and to make an action plan.',
    steps: [
      {
        time: '5 min',
        title: 'Take the test',
        detail: 'Answer 9 questions and get your own study character card.',
      },
      {
        time: '10 min',
        title: 'Decorate · Share cards',
        detail:
          'Choose a nickname and theme to decorate your card, then each group member introduces theirs.',
      },
      {
        time: '10 min',
        title: 'View distribution · Discuss',
        detail:
          'View the distribution large in Board mode and talk using the discussion questions.',
      },
      {
        time: '10 min',
        title: 'Choose an experiment',
        detail: 'Fill out the experiment card together and decide on this week’s action plan.',
      },
      {
        time: '5 min',
        title: 'Wrap up',
        detail:
          'Save the chosen experiment in your experiment notebook and agree to look back on it in 3 days.',
      },
    ],
  },
];

const CONVERSATION_GOOD_EN: readonly string[] = [
  'Which part of this card feels similar to you?',
  'Which experiment from today seems most doable right now?',
  'When and where do you feel most comfortable studying?',
];

const CONVERSATION_AVOID_EN: readonly string[] = [
  "You're the spontaneous type, so you probably can't make plans.",
  "This type doesn't get better grades.",
  "That's just the way you are.",
];

const EXPERIMENT_PRESETS_EN: readonly string[] = [
  'Take 10 quiet minutes',
  'Explain something to a partner for 5 minutes',
  'Say three goals for today before class starts',
  'Try sitting in a different seat',
];

const PRINT_MATERIALS_EN: readonly PrintMaterialInfo[] = [
  {
    mode: 'poster',
    title: 'Distribution poster',
    description:
      'Fits the 8-type, 3-axis distribution, two discussion questions, and a respect message on one A4 page.',
    buttonLabel: 'Print poster',
  },
  {
    mode: 'worksheet',
    title: 'Discussion worksheet',
    description:
      'A worksheet for groups to look at the distribution, write, and talk together. The current distribution summary goes at the top.',
    buttonLabel: 'Print worksheet',
  },
  {
    mode: 'experiment',
    title: 'Experiment card',
    description:
      'A card to write down and post the experiment you will try this week. Choose an experiment below or enter your own.',
    buttonLabel: 'Print experiment card',
  },
  {
    mode: 'family',
    title: 'Family letter',
    description:
      'A one-page conversation guide to share with families. It does not include individual results or scores.',
    buttonLabel: 'Print family letter',
  },
];

const FAMILY_AXIS_GUIDE_EN: readonly { title: string; text: string }[] = [
  {
    title: 'Morning · Evening',
    text: 'This result looks at when your mind feels clearest during the day. It shows whether morning or evening feels more comfortable for you.',
  },
  {
    title: 'Planned · Spontaneous',
    text: 'This result looks at whether you like to decide what to do before you start studying or go with whatever comes to mind.',
  },
  {
    title: 'Together · Alone',
    text: 'This result looks at whether you focus better with friends or need a quiet space to yourself.',
  },
];

export function getQuickStartSteps(): readonly QuickStartStep[] {
  return pick(QUICK_START_STEPS, QUICK_START_STEPS_EN);
}

export function getAnonymousTips(): readonly string[] {
  return pick(ANONYMOUS_TIPS, ANONYMOUS_TIPS_EN);
}

export function getLessonFlows(): readonly LessonFlow[] {
  return pick(LESSON_FLOWS, LESSON_FLOWS_EN);
}

export function getConversationGood(): readonly string[] {
  return pick(CONVERSATION_GOOD, CONVERSATION_GOOD_EN);
}

export function getConversationAvoid(): readonly string[] {
  return pick(CONVERSATION_AVOID, CONVERSATION_AVOID_EN);
}

export function getExperimentPresets(): readonly string[] {
  return pick(EXPERIMENT_PRESETS, EXPERIMENT_PRESETS_EN);
}

export function getPrintMaterials(): readonly PrintMaterialInfo[] {
  return pick(PRINT_MATERIALS, PRINT_MATERIALS_EN);
}

export function getFamilyAxisGuide(): readonly { title: string; text: string }[] {
  return pick(FAMILY_AXIS_GUIDE, FAMILY_AXIS_GUIDE_EN);
}
