import { describe, expect, it } from 'vitest';
import { isoDate, moneyInput } from './inputs.ts';
import { Money } from './money.ts';

describe('moneyInput', () => {
  it('reads the API format into an exact Money', () => {
    const result = moneyInput.parse({ amount: '-1234.56', currency: 'BRL' });

    expect(result).toBeInstanceOf(Money);
    expect(result.micros).toBe(-1_234_560_000n);
  });

  it('refuses JSON numbers, unknown currencies and extra fields', () => {
    expect(moneyInput.safeParse({ amount: 12.5, currency: 'BRL' }).success).toBe(false);
    expect(moneyInput.safeParse({ amount: '12.50', currency: 'USD' }).success).toBe(false);
    expect(moneyInput.safeParse({ amount: '1', currency: 'BRL', rate: 1 }).success).toBe(false);
  });

  it('points at the amount when it is not an exact decimal', () => {
    const result = moneyInput.safeParse({ amount: '1.234,56', currency: 'BRL' });

    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.path).toEqual(['amount']);
  });
});

describe('isoDate', () => {
  it('accepts real calendar days, leap days included', () => {
    expect(isoDate.safeParse('2026-12-07').success).toBe(true);
    expect(isoDate.safeParse('2024-02-29').success).toBe(true);
  });

  it('refuses impossible dates and other formats', () => {
    for (const value of [
      '2026-02-29',
      '2026-02-30',
      '2026-13-01',
      '07/12/2026',
      '2026-12-07T10:00',
    ]) {
      expect(isoDate.safeParse(value).success, value).toBe(false);
    }
  });

  it('refuses years that are probably typos', () => {
    expect(isoDate.safeParse('0226-12-07').success).toBe(false);
    expect(isoDate.safeParse('20260-12-07').success).toBe(false);
  });
});
