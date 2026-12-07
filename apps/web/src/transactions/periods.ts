/** Ready-made periods to filter by, each relative to today. */
export const PERIODS = ['this_month', 'last_month', 'this_year', 'last_year'] as const;
export type Period = (typeof PERIODS)[number];

export function isPeriod(value: string): value is Period {
  return (PERIODS as readonly string[]).includes(value);
}

/** Calendar days such as "2026-12-01", both included. */
export interface DateRange {
  from: string;
  to: string;
}

/** The days in `period`, counted from `today`, such as "2026-12-07". */
export function periodRange(period: Period, today: string): DateRange {
  const year = Number(today.slice(0, 4));
  const month = Number(today.slice(5, 7));
  switch (period) {
    case 'this_month':
      return monthRange(year, month);
    case 'last_month':
      return month === 1 ? monthRange(year - 1, 12) : monthRange(year, month - 1);
    case 'this_year':
      return { from: `${year}-01-01`, to: `${year}-12-31` };
    case 'last_year':
      return { from: `${year - 1}-01-01`, to: `${year - 1}-12-31` };
  }
}

/** The ready-made period that `from` to `to` is, if it is one. */
export function matchPeriod(
  from: string | undefined,
  to: string | undefined,
  today: string,
): Period | undefined {
  return PERIODS.find((period) => {
    const range = periodRange(period, today);
    return range.from === from && range.to === to;
  });
}

/** `month` counts from 1, for January. */
function monthRange(year: number, month: number): DateRange {
  // Day 0 of the next month is the last day of this one.
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const prefix = `${year}-${String(month).padStart(2, '0')}`;
  return { from: `${prefix}-01`, to: `${prefix}-${lastDay}` };
}
