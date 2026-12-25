import type { ExamRoutine } from '../domain/exam-routine';
import type { TypeCode } from '../domain/types';
import { getLocale, type Locale } from '../i18n';

/**
 * 유형별 시험 기간 루틴 카드(3일 전·하루 전·당일 각 3개).
 * "~형이니까 꼭 이렇게 해야 해"가 아니라 골라서 써 보는 선택형 팁이다.
 */
export const EXAM_ROUTINES: Record<TypeCode, ExamRoutine> = {
  MPS: {
    code: 'MPS',
    d3: [
      '아침 첫 30분은 가장 어려운 과목 한 가지에 먼저 써 보세요.',
      '과목별 할 일을 순서대로 적고 쉬는 시간도 계획에 넣어요.',
      '조용한 자리에서 혼자 집중하는 25분 공부를 만들어 보세요.',
    ],
    d1: [
      '새 문제집은 펴지 말고 오답 노트와 요약만 다시 봐요.',
      '내일 시간표와 준비물을 미리 책상 위에 올려 두세요.',
      '평소보다 30분 일찍 자서 아침 머리를 맑게 해요.',
    ],
    day: [
      '아침에 가장 중요한 과목 핵심만 10분 훑고 시작해요.',
      '문제를 끝까지 읽고, 풀 수 있는 문제부터 차분히 풀어요.',
      '시험 사이 쉬는 시간에는 정답을 맞히지 말고 다음 과목을 준비해요.',
    ],
  },
  MPT: {
    code: 'MPT',
    d3: [
      '아침에 과목별 공부 순서를 적고, 짝과 시간표를 함께 확인해요.',
      '친구와 서로 어려운 문제를 하나씩 설명해 주는 시간을 만들어요.',
      '할 일을 다 하면 좋아하는 노래 한 곡으로 쉬어 가요.',
    ],
    d1: [
      '친구와 핵심 요약을 주고받으며 빠진 부분을 채워요.',
      '준비물과 시험 시간표를 적어 가방에 먼저 넣어 둬요.',
      '계획을 다 못 지켰어도 괜찮아요. 남은 시간에 중요한 것부터 해요.',
    ],
    day: [
      '아침에 친구와 핵심 한 가지씩 말하며 머리를 깨워요.',
      '문제를 다 풀기 전에 친구 속도에 흔들리지 말고 내 페이스로 풀어요.',
      '시험 후에는 친구와 어땠는지 이야기하고 다음 과목으로 기분을 바꿔요.',
    ],
  },
  MIS: {
    code: 'MIS',
    d3: [
      '아침에 오늘 해볼 공부 방법 세 가지를 가볍게 적어 봐요.',
      '가장 어려운 과목을 15분만 먼저 시작해 보세요.',
      '책상에 스마트폰을 치우고 집중이 잘되는 자리를 새로 만들어 봐요.',
    ],
    d1: [
      '새로운 방법을 더 시도하기보다 해 본 방법 중 잘 맞는 것만 골라요.',
      '과목별로 꼭 봐야 할 부분에 형광펜으로 표시해 두세요.',
      '내일 아침에 할 일 세 가지만 종이에 적어 책상에 붙여요.',
    ],
    day: [
      '아침에 계획이 틀어져도 괜찮아요. 지금 풀 문제부터 시작해요.',
      '문제를 끝까지 읽은 뒤 풀 수 있는 문제부터 빠르게 골라요.',
      '시험이 끝난 과목은 잊고, 다음 과목에 쓸 에너지를 아껴 둬요.',
    ],
  },
  MIT: {
    code: 'MIT',
    d3: [
      '친구와 20분씩 서로 가르쳐 주는 공부를 해 봐요.',
      '아침에 가장 어려운 과목을 15분 먼저 시작해 보세요.',
      '오늘 할 일 세 가지를 크게 적어 눈에 보이는 곳에 붙여요.',
    ],
    d1: [
      '친구와 핵심 문제를 하나씩 풀어 보며 빠진 부분을 확인해요.',
      '준비물을 챙기고 시험 시간표를 가방에 넣어 둬요.',
      '늦게까지 깨어 있지 말고 평소보다 조금 일찍 자요.',
    ],
    day: [
      '아침에 친구와 핵심 내용을 5분만 서로 말해 봐요.',
      '문제를 끝까지 읽고, 쉬운 문제부터 풀어요.',
      '시험 사이에는 정답 이야기 대신 다음 과목에 필요한 것만 챙겨요.',
    ],
  },
  EPS: {
    code: 'EPS',
    d3: [
      '저녁 공부 전에 과목별 할 일을 순서대로 적어요.',
      '조용한 방에서 가장 어려운 과목 30분을 먼저 정해요.',
      '하루 공부가 끝나면 내일 할 일 세 가지를 적어 두세요.',
    ],
    d1: [
      '새 내용은 줄이고 오답 노트와 요약을 다시 봐요.',
      '시험 시간표와 준비물을 미리 챙겨 두세요.',
      '평소보다 조금 일찍 자서 내일 컨디션을 지켜요.',
    ],
    day: [
      '아침에 일어나 가장 어려운 과목 핵심만 10분 훑어요.',
      '문제를 끝까지 읽고, 계획한 순서대로 차분히 풀어요.',
      '시험 사이에는 조용한 곳에서 다음 과목 핵심만 다시 봐요.',
    ],
  },
  EPT: {
    code: 'EPT',
    d3: [
      '저녁에 친구와 공부 순서를 정하고 시간표를 함께 확인해요.',
      '서로 어려운 문제를 하나씩 설명해 주는 시간을 만들어요.',
      '계획한 공부가 끝나면 함께 10분 쉬는 시간을 가져요.',
    ],
    d1: [
      '친구와 핵심 요약을 나누며 빠진 부분을 채워요.',
      '시간표와 준비물을 적어 가방에 먼저 넣어 둬요.',
      '늦게까지 깨어 있지 말고 정한 시간에 잠자리에 들어요.',
    ],
    day: [
      '아침에 친구와 서로 응원하며 핵심 한 가지를 말해요.',
      '친구 속도에 흔들리지 말고 계획한 순서대로 풀어요.',
      '시험 후에는 정답을 맞히기보다 다음 과목 준비를 함께 챙겨요.',
    ],
  },
  EIS: {
    code: 'EIS',
    d3: [
      '저녁에 가장 어려운 과목을 20분만 먼저 시작해 봐요.',
      '오늘 해볼 공부 방법 두 가지를 가볍게 정해요.',
      '스마트폰을 다른 방에 두고 집중이 잘되는 자리를 만들어요.',
    ],
    d1: [
      '새로운 문제집보다 해 본 문제 중 틀린 것만 다시 풀어요.',
      '과목별로 꼭 봐야 할 부분에 표시해 두세요.',
      '하고 싶은 마음이 생겨도 정한 시간에 잠자리에 들어요.',
    ],
    day: [
      '아침에 계획이 없어도 괜찮아요. 지금 중요한 한 과목부터 시작해요.',
      '문제를 끝까지 읽고, 풀 수 있는 문제부터 빠르게 골라요.',
      '시험이 끝난 과목은 잊고, 다음 과목에 쓸 에너지를 아껴 둬요.',
    ],
  },
  EIT: {
    code: 'EIT',
    d3: [
      '친구와 20분씩 서로 가르쳐 주는 공부를 해 봐요.',
      '저녁 공부 전에 오늘 할 일 세 가지를 크게 적어요.',
      '공부가 끝나면 친구와 오늘 배운 것 한 가지씩 말해요.',
    ],
    d1: [
      '친구와 핵심 문제를 하나씩 풀어 보며 빠진 부분을 확인해요.',
      '준비물을 챙기고 시험 시간표를 가방에 넣어 둬요.',
      '늦게까지 깨어 있지 말고 정한 시간에 잠자리에 들어요.',
    ],
    day: [
      '아침에 친구와 핵심 내용을 5분만 서로 말해 봐요.',
      '쉬운 문제부터 풀고, 막히면 표시해 두고 넘어가요.',
      '시험 사이에는 정답 이야기 대신 다음 과목에 필요한 것만 챙겨요.',
    ],
  },
};

/** 영어 시험 기간 루틴 카드(한국어와 같은 8유형 × 3단계 × 3개). */
export const EXAM_ROUTINES_EN: Record<TypeCode, ExamRoutine> = {
  MPS: {
    code: 'MPS',
    d3: [
      'Spend the first 30 minutes of your morning on one subject you find hardest.',
      'List your tasks for each subject in order, and add breaks to your plan too.',
      'Find a quiet spot and try a 25-minute solo focus session.',
    ],
    d1: [
      'Skip new workbooks today and review only your notes and summaries.',
      'Put the schedule and supplies for tomorrow on your desk the night before.',
      'Go to bed 30 minutes early so your mind feels clear in the morning.',
    ],
    day: [
      'Spend 10 minutes in the morning skimming key points of your most important subject.',
      'Read each question to the end, then calmly solve the ones you can.',
      'Between tests, skip answer checks and get ready for the next subject.',
    ],
  },
  MPT: {
    code: 'MPT',
    d3: [
      'In the morning, write your subject order and check the timetable with a partner.',
      'Make time to explain one tricky problem each with a friend.',
      'When you finish your tasks, take a break with a favorite song.',
    ],
    d1: [
      'Swap key summaries with a friend and fill in what you missed.',
      'Write down your supplies and exam schedule, and pack them early.',
      'It is okay if you did not finish your plan. Do the most important things first.',
    ],
    day: [
      'Wake up your mind by sharing one key point each with a friend.',
      'Do not rush to keep up with a friend. Solve at your own speed.',
      'After a test, talk with a friend and reset your mood for the next subject.',
    ],
  },
  MIS: {
    code: 'MIS',
    d3: [
      'In the morning, jot down three study methods to try today.',
      'Start with just 15 minutes on the subject you find hardest.',
      'Put your phone away and try a new spot that helps you focus.',
    ],
    d1: [
      'Stick with the methods that worked well instead of trying new ones.',
      'Highlight the must-review parts for each subject.',
      'Write three tasks for tomorrow morning and stick the note on your desk.',
    ],
    day: [
      'It is okay if your morning plan slips. Start with the questions in front of you.',
      'Read each question fully, then quickly pick the ones you can solve.',
      'Let go of finished tests and save your energy for the next subject.',
    ],
  },
  MIT: {
    code: 'MIT',
    d3: [
      'Try studying with a friend by taking turns teaching for 20 minutes.',
      'In the morning, start with 15 minutes on your hardest subject.',
      'Write three tasks for today in big letters and post them where you can see.',
    ],
    d1: [
      'Solve one key problem at a time with a friend and spot gaps together.',
      'Pack your supplies and put your exam schedule in your bag.',
      'Do not stay up late. Go to bed a little earlier than usual.',
    ],
    day: [
      'In the morning, take five minutes to say key points to a friend.',
      'Read each question to the end, then start with the easy ones.',
      'Between tests, skip answer talk and prepare only what the next subject needs.',
    ],
  },
  EPS: {
    code: 'EPS',
    d3: [
      'Before evening study, list what to do for each subject in order.',
      'Set aside 30 minutes in a quiet room for your hardest subject first.',
      'When study ends for the day, write three tasks for tomorrow.',
    ],
    d1: [
      'Cut back on new material and review your notes and summaries.',
      'Get your exam schedule and supplies ready ahead of time.',
      'Go to bed a little early to keep your energy up for tomorrow.',
    ],
    day: [
      'After waking up, spend 10 minutes skimming key points of your hardest subject.',
      'Read each question fully, then calmly work through them in your planned order.',
      'Between tests, find a quiet spot and review only the key points for the next subject.',
    ],
  },
  EPT: {
    code: 'EPT',
    d3: [
      'In the evening, set your study order with a friend and check the timetable together.',
      'Take turns explaining one tough problem each with a friend.',
      'When your planned study is done, take a 10-minute break together.',
    ],
    d1: [
      'Share key summaries with a friend and fill in the missing parts.',
      'Write down your schedule and supplies, and pack them in your bag early.',
      'Do not stay up late. Go to bed at the time you set.',
    ],
    day: [
      'In the morning, cheer each other on and share one key point with a friend.',
      'Do not let a friend set your pace. Follow your planned order.',
      'After a test, focus on getting ready for the next subject instead of checking answers.',
    ],
  },
  EIS: {
    code: 'EIS',
    d3: [
      'In the evening, start with just 20 minutes on your hardest subject.',
      'Pick two study methods to try today and keep them simple.',
      'Leave your phone in another room and set up a spot where you can focus.',
    ],
    d1: [
      'Instead of a new workbook, redo only the questions you got wrong.',
      'Mark the parts you must review for each subject.',
      'Even if you feel like doing more, go to bed at your set time.',
    ],
    day: [
      'It is okay to have no morning plan. Start with one important subject now.',
      'Read each question to the end, then quickly pick the ones you can solve.',
      'Let go of finished tests and save your energy for the next subject.',
    ],
  },
  EIT: {
    code: 'EIT',
    d3: [
      'Try studying with a friend by taking turns teaching for 20 minutes.',
      'Before evening study, write three tasks for today in big letters.',
      'When study ends, tell a friend one thing you learned today.',
    ],
    d1: [
      'Solve one key problem at a time with a friend and check for gaps.',
      'Pack your supplies and put your exam schedule in your bag.',
      'Do not stay up late. Go to bed at the time you set.',
    ],
    day: [
      'In the morning, take five minutes to share key points with a friend.',
      'Start with easy questions, and mark any you get stuck on before moving on.',
      'Between tests, skip answer talk and bring only what the next subject needs.',
    ],
  },
};

/** 현재 언어에 맞는 시험 기간 루틴 데이터를 돌려준다. */
export function examRoutinesFor(locale: Locale = getLocale()): Record<TypeCode, ExamRoutine> {
  return locale === 'en' ? EXAM_ROUTINES_EN : EXAM_ROUTINES;
}
