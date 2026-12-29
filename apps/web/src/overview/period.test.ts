import { describe, expect, it } from 'vitest';
import { chartSlots, chosenPeriod, customPeriod } from './period.ts';

const TODAY = '2026-12-29';

describe('chosenPeriod', () => {
  it('compares this month with the same days of the last one, and draws it whole', () => {
    expect(chosenPeriod('this_month', TODAY)).toEqual({
      from: '2026-12-01',
      to: '2026-12-29',
      previous: { from: '2026-11-01', to: '2026-11-29' },
      grain: 'day',
      chartTo: '2026-12-31',
    });
  });

  it('stops at the end of a shorter month', () => {
    expect(chosenPeriod('this_month', '2026-03-31').previous).toEqual({
      from: '2026-02-01',
      to: '2026-02-28',
    });
  });

  it('compares last month with the whole month before, across years', () => {
    expect(chosenPeriod('last_month', '2027-01-15')).toMatchObject({
      from: '2026-12-01',
      to: '2026-12-31',
      previous: { from: '2026-11-01', to: '2026-11-30' },
    });
  });

  it.each([
    ['3_months', '2026-10-01', '2026-07-01', '2026-09-29', 'week'],
    ['6_months', '2026-07-01', '2026-01-01', '2026-06-29', 'week'],
    ['12_months', '2026-01-01', '2025-01-01', '2025-12-29', 'month'],
  ] as const)('covers whole months for %s', (choice, from, previousFrom, previousTo, grain) => {
    expect(chosenPeriod(choice, TODAY)).toMatchObject({
      from,
      to: TODAY,
      previous: { from: previousFrom, to: previousTo },
      grain,
    });
  });

  it('compares this year with as many days before it', () => {
    expect(chosenPeriod('this_year', '2026-01-10')).toMatchObject({
      from: '2026-01-01',
      previous: { from: '2025-12-22', to: '2025-12-31' },
    });
  });
});

describe('customPeriod', () => {
  it('chooses days, weeks or months by its length', () => {
    const grain = (from: string, to: string) => customPeriod({ from, to }).grain;
    expect(grain('2026-10-01', '2026-10-31')).toBe('day');
    expect(grain('2026-10-01', '2026-11-01')).toBe('week');
    expect(grain('2026-01-01', '2026-12-31')).toBe('month');
  });

  it('is compared with as many days before it, unless that is too much to ask for', () => {
    expect(customPeriod({ from: '2026-10-05', to: '2026-10-11' }).previous).toEqual({
      from: '2026-09-28',
      to: '2026-10-04',
    });
    expect(customPeriod({ from: '2018-01-01', to: '2026-12-29' }).previous).toBeNull();
  });
});

describe('chartSlots', () => {
  it('keeps a place for each day still to come this month', () => {
    const slots = chartSlots(chosenPeriod('this_month', TODAY));
    expect(slots).toHaveLength(31);
    expect(slots.filter((slot) => slot.empty).map((slot) => slot.from)).toEqual([
      '2026-12-30',
      '2026-12-31',
    ]);
  });

  it('leaves the time before the first transaction empty', () => {
    const empty = (choice: 'this_month' | '3_months' | '12_months', firstDay: string) =>
      chartSlots(chosenPeriod(choice, TODAY), firstDay).filter((slot) => slot.empty).length;

    // January to June: July has the first transaction, so it counts.
    expect(empty('12_months', '2026-07-20')).toBe(6);
    expect(empty('3_months', '2026-10-15')).toBe(2);
    // Two days before it, and two still to come.
    expect(empty('this_month', '2026-12-03')).toBe(4);
  });

  it('splits months into weeks from the first day, the last one partial', () => {
    const slots = chartSlots(chosenPeriod('3_months', TODAY));
    expect(slots[0]).toMatchObject({ from: '2026-10-01', to: '2026-10-07', partial: false });
    expect(slots.at(-1)).toMatchObject({ from: '2026-12-24', to: '2026-12-29', partial: true });
  });

  it('cuts the first and last months to the days picked', () => {
    const slots = chartSlots(customPeriod({ from: '2026-01-10', to: '2026-12-31' }));
    expect(slots[0]).toMatchObject({ from: '2026-01-10', to: '2026-01-31', partial: true });
    expect(slots.at(-1)).toMatchObject({ from: '2026-12-01', to: '2026-12-31', partial: false });
    expect(slots).toHaveLength(12);
  });

  it('covers every day of the period exactly once', () => {
    for (const choice of ['this_month', 'last_month', '6_months', 'this_year'] as const) {
      const period = chosenPeriod(choice, TODAY);
      const slots = chartSlots(period).filter((slot) => !slot.empty);
      expect(slots[0]?.from).toBe(period.from);
      expect(slots.at(-1)?.to).toBe(period.to);
      for (const [index, slot] of slots.entries()) {
        const next = slots[index + 1];
        if (next) expect(Date.parse(next.from) - Date.parse(slot.to)).toBe(86_400_000);
      }
    }
  });
});
