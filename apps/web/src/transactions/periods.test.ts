import { describe, expect, it } from 'vitest';
import { matchPeriod, PERIODS, periodRange } from './periods.ts';

describe('periodRange', () => {
  it('counts each period from today', () => {
    const today = '2026-12-07';
    expect(periodRange('this_month', today)).toEqual({ from: '2026-12-01', to: '2026-12-31' });
    expect(periodRange('last_month', today)).toEqual({ from: '2026-11-01', to: '2026-11-30' });
    expect(periodRange('this_year', today)).toEqual({ from: '2026-01-01', to: '2026-12-31' });
    expect(periodRange('last_year', today)).toEqual({ from: '2025-01-01', to: '2025-12-31' });
  });

  it('goes back to December of the year before in January', () => {
    expect(periodRange('last_month', '2027-01-15')).toEqual({
      from: '2026-12-01',
      to: '2026-12-31',
    });
  });

  it('ends February on the right day, leap years included', () => {
    expect(periodRange('this_month', '2026-02-10').to).toBe('2026-02-28');
    expect(periodRange('this_month', '2028-02-10').to).toBe('2028-02-29');
    expect(periodRange('last_month', '2028-03-31').to).toBe('2028-02-29');
  });
});

describe('matchPeriod', () => {
  it('recognizes each period from its days', () => {
    for (const period of PERIODS) {
      const { from, to } = periodRange(period, '2026-12-07');
      expect(matchPeriod(from, to, '2026-12-07')).toBe(period);
    }
  });

  it('finds none for other days, or for an open-ended range', () => {
    expect(matchPeriod('2026-12-02', '2026-12-31', '2026-12-07')).toBeUndefined();
    expect(matchPeriod('2026-12-01', undefined, '2026-12-07')).toBeUndefined();
    expect(matchPeriod(undefined, undefined, '2026-12-07')).toBeUndefined();
  });

  it('reads a bookmarked month as that month, not as this one, once time has passed', () => {
    expect(matchPeriod('2026-12-01', '2026-12-31', '2027-01-15')).toBe('last_month');
    expect(matchPeriod('2026-12-01', '2026-12-31', '2027-03-01')).toBeUndefined();
  });
});
