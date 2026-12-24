export const AXES = ['morning', 'planner', 'together'] as const;
export type Axis = (typeof AXES)[number];

export const DIRECTIONS = ['positive', 'reverse'] as const;
export type Direction = (typeof DIRECTIONS)[number];

export const ANSWER_VALUES = [0, 1, 2, 3] as const;
export type AnswerValue = (typeof ANSWER_VALUES)[number];

export const TYPE_CODES = ['MPS', 'MPT', 'MIS', 'MIT', 'EPS', 'EPT', 'EIS', 'EIT'] as const;
export type TypeCode = (typeof TYPE_CODES)[number];

export type QuestionId = 'q1' | 'q2' | 'q3' | 'q4' | 'q5' | 'q6' | 'q7' | 'q8' | 'q9';

export const QUESTION_IDS: readonly QuestionId[] = [
  'q1',
  'q2',
  'q3',
  'q4',
  'q5',
  'q6',
  'q7',
  'q8',
  'q9',
];

export type CardTheme = 'basic' | 'sunset' | 'forest';
export type FontSizeSetting = 'md' | 'lg';

export interface AxisMeta {
  highLabel: string;
  lowLabel: string;
  highChar: string;
  lowChar: string;
}

export interface Question {
  id: QuestionId;
  axis: Axis;
  text: string;
  direction: Direction;
}

export const TONES = ['basic', 'senior'] as const;
export type Tone = (typeof TONES)[number];

export const TONE_LABELS: Record<Tone, string> = {
  basic: '기본',
  senior: '중·고등',
};

export const EXPLANATION_TONE_LABELS: Record<Tone, string> = {
  basic: '기본 (초·중)',
  senior: '중·고등',
};

export interface SeniorVariant {
  description: string;
  tips: [string, string, string];
  todayExperiment: string;
  togetherTip: string;
}

export interface CharacterType {
  code: TypeCode;
  name: string;
  alias: string;
  description: string;
  strengths: [string, string, string];
  watchOuts: [string, string];
  tips: [string, string, string];
  todayExperiment: string;
  togetherTip: string;
  themeColor: string;
  /** 중·고등학생용 설명 말투. 기본 필드와 같은 규칙으로 검증한다. */
  senior: SeniorVariant;
}

export interface ContentPack {
  version: number;
  disclaimer: string;
  axes: Record<Axis, AxisMeta>;
  questions: [
    Question,
    Question,
    Question,
    Question,
    Question,
    Question,
    Question,
    Question,
    Question,
  ];
  types: CharacterType[];
}

export interface AxisScores {
  morning: number;
  planner: number;
  together: number;
}

export interface TestResult {
  typeCode: TypeCode;
  scores: AxisScores;
  answeredAt: number;
  contentVersion: number;
}

export interface Settings {
  theme: CardTheme;
  fontSize: FontSizeSetting;
  reducedMotion: boolean;
  nickname: string;
  tone: Tone;
}

export type ExperimentStatus = 'active' | 'done';

export interface ExperimentEntry {
  id: string;
  typeCode: TypeCode;
  sourceAnsweredAt: number;
  experiment: string;
  createdAt: number;
  dueAt: number;
  status: ExperimentStatus;
  reflection: string;
  completedAt: number | null;
}

export interface ClassCounts {
  counts: Record<TypeCode, number>;
  total: number;
  updatedAt: number;
}

export const DEFAULT_SETTINGS: Settings = {
  theme: 'basic',
  fontSize: 'md',
  reducedMotion: false,
  nickname: '',
  tone: 'basic',
};

export const CARD_THEMES: readonly CardTheme[] = ['basic', 'sunset', 'forest'];
export const CARD_THEME_LABELS: Record<CardTheme, string> = {
  basic: '기본',
  sunset: '노을',
  forest: '숲',
};

export const ANSWER_OPTIONS: readonly { value: AnswerValue; label: string }[] = [
  { value: 0, label: '전혀 아니야' },
  { value: 1, label: '별로 아니야' },
  { value: 2, label: '조금 그래' },
  { value: 3, label: '아주 그래' },
];
