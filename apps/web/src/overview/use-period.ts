import { countDays, isoDate, MAX_DAILY_CASH_FLOW_DAYS } from '@finance-tracker/core';
import { useSearchParams } from 'react-router';
import { localToday } from '../i18n/format-day.ts';
import {
  chosenPeriod,
  customPeriod,
  type DateRange,
  PERIOD_CHOICES,
  type Period,
  type PeriodChoice,
} from './period.ts';

const DEFAULT_CHOICE: PeriodChoice = 'this_month';

/** Each choice's name in the page address. Short and stable, since people bookmark them. */
const PARAM_VALUES: Record<PeriodChoice, string> = {
  this_month: 'month',
  last_month: 'last-month',
  '3_months': '3m',
  '6_months': '6m',
  this_year: 'year',
  '12_months': '12m',
};

/** Whether `range` is made of two calendar days, in order and not too far apart to load. */
export function isUsableRange(range: { from: string; to: string }): range is DateRange {
  return (
    isoDate.safeParse(range.from).success &&
    isoDate.safeParse(range.to).success &&
    range.from <= range.to &&
    countDays(range.from, range.to) <= MAX_DAILY_CASH_FLOW_DAYS
  );
}

export interface PeriodState {
  period: Period;
  /** The ready-made period in use, or null when the days were picked. */
  choice: PeriodChoice | null;
  choose: (choice: PeriodChoice) => void;
  pick: (range: DateRange) => void;
}

/**
 * The period the page shows, kept in its address so it can be bookmarked: `?period=3m`, or
 * `?from=2026-10-05&to=2026-11-12` for picked days. This month when the address has neither, or
 * something that is not a period.
 */
export function usePeriod(): PeriodState {
  const [params, setParams] = useSearchParams();
  const today = localToday();
  const range = { from: params.get('from') ?? '', to: params.get('to') ?? '' };
  const picked = isUsableRange(range);
  const choice =
    PERIOD_CHOICES.find((option) => PARAM_VALUES[option] === params.get('period')) ??
    DEFAULT_CHOICE;

  return {
    period: picked ? customPeriod(range) : chosenPeriod(choice, today),
    choice: picked ? null : choice,
    // The bare address already opens on this month.
    choose: (next) => setParams(next === DEFAULT_CHOICE ? {} : { period: PARAM_VALUES[next] }),
    pick: ({ from, to }) => setParams({ from, to }),
  };
}
