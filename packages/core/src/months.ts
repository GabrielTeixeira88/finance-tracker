import { z } from 'zod';

/**
 * A calendar month such as "2026-12", with no day or time zone, in the years `isoDate`
 * accepts.
 */
export const isoMonth = z
  .string()
  .regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Expected a month such as 2026-12')
  .refine((value) => value >= '1900-01' && value <= '2999-12', {
    message: 'Expected a year between 1900 and 2999',
  });

function parts(month: string): { year: number; index: number } {
  const [year = 0, monthNumber = 1] = month.split('-').map(Number);
  return { year, index: monthNumber - 1 };
}

function fromIndex(total: number): string {
  const year = Math.floor(total / 12);
  const month = (total % 12) + 1;
  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}`;
}

/** The month `count` months after `month`, or before it when `count` is negative. */
export function addMonths(month: string, count: number): string {
  const { year, index } = parts(month);
  return fromIndex(year * 12 + index + count);
}

/** How many months there are from `from` to `to`, both included; 0 if `to` comes first. */
export function countMonths(from: string, to: string): number {
  const start = parts(from);
  const end = parts(to);
  return Math.max(0, end.year * 12 + end.index - (start.year * 12 + start.index) + 1);
}

/** Every month from `from` to `to`, both included, oldest first. */
export function listMonths(from: string, to: string): string[] {
  return Array.from({ length: countMonths(from, to) }, (_, offset) => addMonths(from, offset));
}

/** The month a calendar day such as "2026-12-07" falls in. */
export function monthOf(day: string): string {
  return day.slice(0, 7);
}

/** A day of `month`, such as the 31st, or its last one when it is shorter. */
export function dayInMonth(month: string, day: number): string {
  const { to: lastDay } = monthDays(month);
  const date = `${month}-${String(day).padStart(2, '0')}`;
  return date < lastDay ? date : lastDay;
}

/** A month's first and last days, such as "2026-02-01" and "2026-02-28". */
export function monthDays(month: string): { from: string; to: string } {
  const { year, index } = parts(month);
  // Day 0 of the next month is the last day of this one.
  const lastDay = new Date(Date.UTC(year, index + 1, 0)).getUTCDate();
  return { from: `${month}-01`, to: `${month}-${String(lastDay).padStart(2, '0')}` };
}
