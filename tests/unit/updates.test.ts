import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it } from 'vitest';
import { UPDATE_HISTORY } from '../../src/data/updates';
import { applyLocale } from '../../src/i18n';
import { formatUpdateDate } from '../../src/ui/updates';

const pkg = JSON.parse(readFileSync(new URL('../../package.json', import.meta.url), 'utf8')) as {
  version: string;
};

afterEach(() => applyLocale('ko'));

describe('업데이트 내역 데이터', () => {
  it('날짜는 YYYY-MM-DD 형식이고 오래된 날짜부터 정렬되어 있다', () => {
    expect(UPDATE_HISTORY.length).toBeGreaterThan(0);
    const dates = UPDATE_HISTORY.map((day) => day.date);
    for (const date of dates) {
      expect(date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      const parsed = new Date(`${date}T00:00:00`);
      expect(Number.isNaN(parsed.getTime())).toBe(false);
    }
    expect([...dates].sort()).toEqual(dates);
  });

  it('버전은 겹치지 않고 오래된 버전부터 순서대로 있으며 최신 버전은 package.json과 같다', () => {
    const releases = UPDATE_HISTORY.flatMap((day) => day.releases);
    const versions = releases.map((release) => release.version);
    for (const version of versions) expect(version).toMatch(/^\d+\.\d+\.\d+$/);
    expect(new Set(versions).size).toBe(versions.length);
    expect(versions).toContain('1.0.0');
    expect(versions.at(-1)).toBe(pkg.version);

    const sorted = [...versions].sort((a, b) => {
      const left = a.split('.').map(Number);
      const right = b.split('.').map(Number);
      for (let index = 0; index < 3; index += 1) {
        if ((left[index] ?? 0) !== (right[index] ?? 0)) {
          return (left[index] ?? 0) - (right[index] ?? 0);
        }
      }
      return 0;
    });
    expect(versions).toEqual(sorted);
  });

  it('모든 버전에 제목과 한국어·영어 항목이 비어 있지 않게 들어 있다', () => {
    for (const day of UPDATE_HISTORY) {
      expect(day.releases.length).toBeGreaterThan(0);
      for (const release of day.releases) {
        expect(release.title.ko.trim()).not.toBe('');
        expect(release.title.en.trim()).not.toBe('');
        expect(release.items.length).toBeGreaterThan(0);
        for (const item of release.items) {
          expect(item.ko.trim()).not.toBe('');
          expect(item.en.trim()).not.toBe('');
          expect(item.ko).not.toBe(item.en);
        }
      }
    }
  });

  it('날짜 표기는 현재 언어에 맞게 바뀐다', () => {
    expect(formatUpdateDate('2026-12-24')).toBe('2026년 12월 24일');
    applyLocale('en');
    expect(formatUpdateDate('2026-12-24')).toBe('December 24, 2026');
  });
});
