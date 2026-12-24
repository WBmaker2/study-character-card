import { describe, expect, it } from 'vitest';
import {
  buildExperimentIcs,
  escapeIcsText,
  foldIcsLine,
  formatIcsUtc,
  icsFileName,
  REVIEW_EVENT_MINUTES,
} from '../../src/domain/calendar';

const DUE = Date.UTC(2026, 11, 27, 9, 0, 0);
const NOW = Date.UTC(2026, 11, 24, 1, 2, 3);

describe('실험 돌아보기 캘린더(.ics)', () => {
  it('UTC 시각 형식으로 변환한다', () => {
    expect(formatIcsUtc(NOW)).toBe('20261224T010203Z');
  });

  it('iCalendar TEXT를 이스케이프한다', () => {
    expect(escapeIcsText('쉼표, 세미콜론; 역슬래시\\ 줄바꿈\n둘째')).toBe(
      '쉼표\\, 세미콜론\\; 역슬래시\\\\ 줄바꿈\\n둘째',
    );
  });

  it('긴 줄은 75옥텟 이하로 접고 이어 줄은 공백으로 시작한다', () => {
    const long = `실험: ${'가나다라마바사아자차카타파하'.repeat(6)}`;
    const folded = foldIcsLine(long);
    const physical = folded.split('\r\n');
    expect(physical.length).toBeGreaterThan(1);
    for (const line of physical) {
      expect(new TextEncoder().encode(line).length).toBeLessThanOrEqual(75);
    }
    for (const line of physical.slice(1)) expect(line.startsWith(' ')).toBe(true);
    expect(folded.replace(/\r\n /g, '')).toBe(long);
  });

  it('VEVENT에 돌아보기 일정과 실험·유형을 담고 CRLF로 끝난다', () => {
    const entry = {
      id: 'exp-1766000000000',
      typeCode: 'MIT' as const,
      experiment: '가장 어려운 과목을 아침에 15분 먼저 시작해 보기',
      createdAt: NOW,
      dueAt: DUE,
    };
    const ics = buildExperimentIcs(entry, '아침 왁자지껄 러너', NOW);
    expect(ics.endsWith('\r\n')).toBe(true);
    expect(ics).not.toMatch(/(?<!\r)\n/);
    expect(ics).toContain('BEGIN:VCALENDAR');
    expect(ics).toContain('BEGIN:VEVENT');
    expect(ics).toContain('UID:exp-1766000000000@study-character-card');
    expect(ics).toContain(`DTSTAMP:${formatIcsUtc(NOW)}`);
    expect(ics).toContain('DTSTART:20261227T090000Z');
    expect(ics).toContain(`DTEND:${formatIcsUtc(DUE + REVIEW_EVENT_MINUTES * 60 * 1000)}`);
    expect(ics).toContain('SUMMARY:공부 캐릭터 카드 실험 돌아보기');
    const unfolded = ics.replace(/\r\n /g, '');
    expect(unfolded).toContain(
      'DESCRIPTION:실험: 가장 어려운 과목을 아침에 15분 먼저 시작해 보기\\n',
    );
    expect(unfolded).toContain('유형: 아침 왁자지껄 러너 (MIT)');
  });

  it('파일명은 돌아보는 날짜를 쓴다', () => {
    const localNoon = new Date(2026, 11, 27, 12, 0, 0).getTime();
    expect(icsFileName({ dueAt: localNoon })).toBe('study-character-review_20261227.ics');
  });
});
