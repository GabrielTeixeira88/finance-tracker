import {
  addDays,
  addMonths,
  countDays,
  listDays,
  listMonths,
  MAX_DAILY_CASH_FLOW_DAYS,
  monthDays,
  monthOf,
} from '@finance-tracker/core';

/** The ready-made periods, in the order their buttons are shown. */
export const PERIOD_CHOICES = [
  'this_month',
  'last_month',
  '3_months',
  '6_months',
  'this_year',
  '12_months',
] as const;
export type PeriodChoice = (typeof PERIOD_CHOICES)[number];

/** Calendar days such as "2026-12-01", both included. */
export interface DateRange {
  from: string;
  to: string;
}

/** How much time each bar of the chart covers. */
export type Grain = 'day' | 'week' | 'month';

export interface Period extends DateRange {
  /** What it is compared with, or null when that would be too long to ask for. */
  previous: DateRange | null;
  grain: Grain;
  /** The last day the chart draws. The current month is drawn whole, though it ends today. */
  chartTo: string;
}

/** `day`'s number in `month`, or the month's last day when it is shorter. */
function sameDayIn(month: string, day: string): string {
  const same = `${month}-${day.slice(8)}`;
  const { to } = monthDays(month);
  return same < to ? same : to;
}

/** As many days as `range` has, right before it. */
function daysBefore({ from, to }: DateRange): DateRange {
  return { from: addDays(from, -countDays(from, to)), to: addDays(from, -1) };
}

/** The days a ready-made period covers, counted from `today`. None goes past today. */
export function chosenPeriod(choice: PeriodChoice, today: string): Period {
  const month = monthOf(today);

  /** Whole calendar months up to today, against the same months right before them. */
  function months(count: number, grain: Grain): Period {
    return {
      from: monthDays(addMonths(month, 1 - count)).from,
      to: today,
      previous: {
        from: monthDays(addMonths(month, 1 - 2 * count)).from,
        to: sameDayIn(addMonths(month, -count), today),
      },
      grain,
      chartTo: today,
    };
  }

  switch (choice) {
    case 'this_month':
      return { ...months(1, 'day'), chartTo: monthDays(month).to };
    case 'last_month': {
      const range = monthDays(addMonths(month, -1));
      const previous = monthDays(addMonths(month, -2));
      return { ...range, previous, grain: 'day', chartTo: range.to };
    }
    case '3_months':
      return months(3, 'week');
    case '6_months':
      return months(6, 'week');
    case 'this_year': {
      const range = { from: `${today.slice(0, 4)}-01-01`, to: today };
      return { ...range, previous: daysBefore(range), grain: 'month', chartTo: today };
    }
    case '12_months':
      return months(12, 'month');
  }
}

/** Any days the person picked. */
export function customPeriod(range: DateRange): Period {
  const length = countDays(range.from, range.to);
  const previous = daysBefore(range);
  return {
    ...range,
    previous: 2 * length <= MAX_DAILY_CASH_FLOW_DAYS ? previous : null,
    grain: length <= 31 ? 'day' : length <= 186 ? 'week' : 'month',
    chartTo: range.to,
  };
}

/** One bar of the chart. */
export interface Slot extends DateRange {
  /** After the period's last day, or before the first transaction: drawn as an empty place. */
  empty: boolean;
  /** Covers less than its whole day, week or month, so it does not count for the average. */
  partial: boolean;
}

/**
 * The days, weeks or months a period's chart is made of, oldest first. `firstDay` is the day of
 * the first transaction: nothing is known about the time before it, so it is not drawn as zero.
 */
export function chartSlots(
  { from, to, grain, chartTo }: Period,
  firstDay: string | null = null,
): Slot[] {
  const earlier = (a: string, b: string) => (a < b ? a : b);
  const unknown = (end: string) => firstDay !== null && end < firstDay;

  switch (grain) {
    case 'day':
      return listDays(from, chartTo).map((day) => ({
        from: day,
        to: day,
        empty: day > to || unknown(day),
        partial: false,
      }));
    case 'week':
      // Weeks count from the period's first day, whatever day of the week it is.
      return listDays(from, to)
        .filter((_, index) => index % 7 === 0)
        .map((day) => {
          const end = addDays(day, 6);
          return { from: day, to: earlier(end, to), empty: unknown(end), partial: end > to };
        });
    case 'month':
      return listMonths(monthOf(from), monthOf(to)).map((month) => {
        const whole = monthDays(month);
        return {
          from: whole.from < from ? from : whole.from,
          to: earlier(whole.to, to),
          empty: unknown(whole.to),
          partial: whole.from < from || whole.to > to,
        };
      });
  }
}
