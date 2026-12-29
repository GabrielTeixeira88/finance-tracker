import { Money } from '@finance-tracker/core';
import { describe, expect, it } from 'vitest';
import { averageSpent, type Bar } from './spending-chart.tsx';

const bar = (amount: string, flags: Partial<Bar> = {}): Bar => ({
  from: '2026-12-01',
  to: '2026-12-01',
  empty: false,
  partial: false,
  spent: Money.parse(amount, 'BRL'),
  ...flags,
});

describe('averageSpent', () => {
  it('is the mean, days without spending included', () => {
    expect(averageSpent([bar('10'), bar('0'), bar('20')], 'BRL')?.toDecimalString()).toBe('10.00');
  });

  it('leaves out empty places, and ones that cover only part of their time', () => {
    const bars = [bar('10'), bar('30'), bar('1', { partial: true }), bar('0', { empty: true })];

    expect(averageSpent(bars, 'BRL')?.toDecimalString()).toBe('20.00');
  });

  it('is nothing without a whole bar', () => {
    expect(averageSpent([bar('5', { partial: true })], 'BRL')).toBeNull();
  });
});
