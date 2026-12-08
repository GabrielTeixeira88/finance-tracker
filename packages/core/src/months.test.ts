import { describe, expect, it } from 'vitest';
import { addMonths, countMonths, isoMonth, listMonths, monthDays, monthOf } from './months.ts';

describe('isoMonth', () => {
  it.each(['2026-12', '2026-01', '1900-01', '2999-12'])('accepts %s', (month) => {
    expect(isoMonth.safeParse(month).success).toBe(true);
  });

  it.each(['2026-13', '2026-00', '2026-1', '2026-12-07', '1899-12', '3000-01', ''])(
    'refuses "%s"',
    (month) => {
      expect(isoMonth.safeParse(month).success).toBe(false);
    },
  );
});

describe('month arithmetic', () => {
  it('moves across years in both directions', () => {
    expect(addMonths('2026-12', 1)).toBe('2027-01');
    expect(addMonths('2026-01', -1)).toBe('2025-12');
    expect(addMonths('2026-07', -18)).toBe('2025-01');
    expect(addMonths('2026-07', 0)).toBe('2026-07');
  });

  it('counts and lists months, both ends included', () => {
    expect(countMonths('2026-11', '2027-02')).toBe(4);
    expect(countMonths('2026-12', '2026-12')).toBe(1);
    expect(countMonths('2026-12', '2026-11')).toBe(0);
    expect(listMonths('2026-11', '2027-02')).toEqual(['2026-11', '2026-12', '2027-01', '2027-02']);
    expect(listMonths('2026-12', '2026-11')).toEqual([]);
  });

  it('knows the month of a day, and the first and last days of a month', () => {
    expect(monthOf('2026-12-07')).toBe('2026-12');
    expect(monthDays('2026-12')).toEqual({ from: '2026-12-01', to: '2026-12-31' });
    expect(monthDays('2026-02')).toEqual({ from: '2026-02-01', to: '2026-02-28' });
    expect(monthDays('2028-02')).toEqual({ from: '2028-02-01', to: '2028-02-29' });
  });
});
