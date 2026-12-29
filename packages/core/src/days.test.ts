import { describe, expect, it } from 'vitest';
import { addDays, countDays, listDays } from './days.ts';

describe('day arithmetic', () => {
  it('moves across months, leap days and years in both directions', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2028-02-28', 1)).toBe('2028-02-29');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
    expect(addDays('2026-12-13', -365)).toBe('2025-12-13');
  });

  it('counts and lists days, both ends included', () => {
    expect(countDays('2026-12-01', '2026-12-31')).toBe(31);
    expect(countDays('2026-12-13', '2026-12-13')).toBe(1);
    expect(countDays('2026-12-13', '2026-12-12')).toBe(0);
    expect(listDays('2026-12-30', '2027-01-02')).toEqual([
      '2026-12-30',
      '2026-12-31',
      '2027-01-01',
      '2027-01-02',
    ]);
    expect(listDays('2026-12-13', '2026-12-12')).toEqual([]);
  });
});
