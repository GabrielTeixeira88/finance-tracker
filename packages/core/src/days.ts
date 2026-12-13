const MS_PER_DAY = 86_400_000;

/** The calendar day `day`, such as "2026-12-07", as a count of days since 1970-01-01. */
function dayNumber(day: string): number {
  const [year = 1970, month = 1, date = 1] = day.split('-').map(Number);
  return Date.UTC(year, month - 1, date) / MS_PER_DAY;
}

function fromDayNumber(count: number): string {
  return new Date(count * MS_PER_DAY).toISOString().slice(0, 10);
}

/** The day `count` days after `day`, or before it when `count` is negative. */
export function addDays(day: string, count: number): string {
  return fromDayNumber(dayNumber(day) + count);
}

/** How many days there are from `from` to `to`, both included; 0 if `to` comes first. */
export function countDays(from: string, to: string): number {
  return Math.max(0, dayNumber(to) - dayNumber(from) + 1);
}

/** Every day from `from` to `to`, both included, oldest first. */
export function listDays(from: string, to: string): string[] {
  const start = dayNumber(from);
  return Array.from({ length: countDays(from, to) }, (_, offset) => fromDayNumber(start + offset));
}
