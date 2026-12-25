import { t } from '../i18n';
import type { ExperimentEntry } from './types';

/** 캘린더에 넣는 돌아보기 일정 길이(분) */
export const REVIEW_EVENT_MINUTES = 15;

type CalendarEntry = Pick<
  ExperimentEntry,
  'id' | 'typeCode' | 'experiment' | 'createdAt' | 'dueAt'
>;

function pad(value: number, length = 2): string {
  return String(value).padStart(length, '0');
}

/** RFC 5545 UTC 시각 형식: YYYYMMDDTHHMMSSZ */
export function formatIcsUtc(timestamp: number): string {
  const date = new Date(timestamp);
  return `${date.getUTCFullYear()}${pad(date.getUTCMonth() + 1)}${pad(date.getUTCDate())}T${pad(date.getUTCHours())}${pad(date.getUTCMinutes())}${pad(date.getUTCSeconds())}Z`;
}

/** iCalendar TEXT 값 이스케이프 (역슬래시, 세미콜론, 쉼표, 줄바꿈) */
export function escapeIcsText(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\r?\n/g, '\\n');
}

const encoder = new TextEncoder();

/** 긴 줄을 75옥텟 이하로 접는다. 이어지는 줄은 공백 한 칸으로 시작하며 한글 글자를 쪼개지 않는다. */
export function foldIcsLine(line: string): string {
  const chunks: string[] = [];
  let current = '';
  let bytes = 0;
  for (const char of line) {
    const charBytes = encoder.encode(char).length;
    if (bytes + charBytes > 75) {
      chunks.push(current);
      current = ` ${char}`;
      bytes = 1 + charBytes;
    } else {
      current += char;
      bytes += charBytes;
    }
  }
  chunks.push(current);
  return chunks.join('\r\n');
}

/**
 * 실험 돌아보기 일정을 담은 .ics 파일 내용을 만든다.
 * 서버·외부 요청 없이 기기에서만 만들어지며, 실험 문구와 유형 이름 외의 개인정보는 넣지 않는다.
 */
export function buildExperimentIcs(
  entry: CalendarEntry,
  typeName: string,
  now: number = entry.createdAt,
): string {
  const start = entry.dueAt;
  const end = start + REVIEW_EVENT_MINUTES * 60 * 1000;
  const description = [
    t(`실험: ${entry.experiment}`, `Experiment: ${entry.experiment}`),
    t(`유형: ${typeName} (${entry.typeCode})`, `Type: ${typeName} (${entry.typeCode})`),
    t(
      '3일 전에 고른 작은 실험을 돌아볼 시간이에요. 점수나 평가는 없어요.',
      'Time to look back on the small experiment you chose 3 days ago. There are no scores or grades.',
    ),
  ].join('\n');

  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Study Character Card//Classroom//KO',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:${entry.id}@study-character-card`,
    `DTSTAMP:${formatIcsUtc(now)}`,
    `DTSTART:${formatIcsUtc(start)}`,
    `DTEND:${formatIcsUtc(end)}`,
    `SUMMARY:${t('공부 캐릭터 카드 실험 돌아보기', 'Study Character Card experiment review')}`,
    `DESCRIPTION:${escapeIcsText(description)}`,
    'BEGIN:VALARM',
    'ACTION:DISPLAY',
    `DESCRIPTION:${t('실험 돌아보기', 'Experiment review')}`,
    'TRIGGER:PT0S',
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
  ];
  return `${lines.map(foldIcsLine).join('\r\n')}\r\n`;
}

/** 예: study-character-review_20261227.ics (돌아보는 날 기준) */
export function icsFileName(entry: Pick<ExperimentEntry, 'dueAt'>): string {
  const date = new Date(entry.dueAt);
  return `study-character-review_${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}.ics`;
}
