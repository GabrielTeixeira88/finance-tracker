import { monthOf } from '@finance-tracker/core';
import { formatMonth, formatMonthName, localToday } from '../i18n/format-day.ts';

/** The month a bill is named after, with its year when that is not this one. */
export function billMonthName(month: string, language: string): string {
  const thisYear = month.slice(0, 4) === monthOf(localToday()).slice(0, 4);
  return thisYear ? formatMonthName(month, language) : formatMonth(month, language);
}
