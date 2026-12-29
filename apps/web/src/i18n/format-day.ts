const STYLES = {
  day: { dateStyle: 'full' },
  dayOfYear: { weekday: 'long', day: 'numeric', month: 'long' },
  shortDay: { dateStyle: 'medium' },
  month: { month: 'long', year: 'numeric' },
  dayAndMonth: { day: 'numeric', month: 'short' },
  weekday: { weekday: 'short', day: 'numeric', month: 'short' },
  monthName: { month: 'long' },
  shortMonthName: { month: 'short' },
} satisfies Record<string, Intl.DateTimeFormatOptions>;

const formatters = new Map<string, Intl.DateTimeFormat>();

/** Formatters are kept, since making one is slow. */
function formatterFor(style: keyof typeof STYLES, language: string): Intl.DateTimeFormat {
  const key = `${style} ${language}`;
  let formatter = formatters.get(key);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat(language, { ...STYLES[style], timeZone: 'UTC' });
    formatters.set(key, formatter);
  }
  return formatter;
}

/**
 * The start of `day` in UTC, which is also how formatters read it, so no time zone can move it
 * a day back.
 */
function startOf(day: string): Date {
  return new Date(`${day}T00:00:00Z`);
}

function format(day: string, style: keyof typeof STYLES, language: string): string {
  return formatterFor(style, language).format(startOf(day));
}

/** Only the words and numbers, in the language's order, without the marks between them. */
function formatBare(day: string, style: keyof typeof STYLES, language: string): string {
  return formatterFor(style, language)
    .formatToParts(startOf(day))
    .filter((part) => part.type !== 'literal')
    .map((part) => part.value.replace(/\.$/, ''))
    .join(' ');
}

/**
 * Formats a calendar day such as "2026-12-07" in full: "segunda-feira, 7 de dezembro de 2026"
 * in Portuguese.
 */
export function formatDay(day: string, language: string): string {
  return format(day, 'day', language);
}

/**
 * Formats a calendar day for the heading of a list: "segunda-feira, 7 de dezembro" in
 * Portuguese, with the year only when it is not the year of `today`.
 */
export function formatHeadingDay(day: string, today: string, language: string): string {
  return format(day, day.slice(0, 4) === today.slice(0, 4) ? 'dayOfYear' : 'day', language);
}

/** Formats a calendar day such as "2026-12-07" briefly: "7 de dez. de 2026" in Portuguese. */
export function formatShortDay(day: string, language: string): string {
  return format(day, 'shortDay', language);
}

/** Formats a month such as "2026-12" in full: "dezembro de 2026" in Portuguese. */
export function formatMonth(month: string, language: string): string {
  return format(`${month}-01`, 'month', language);
}

/** Formats a calendar day without its year, for charts: "7 de dez." in Portuguese. */
export function formatDayAndMonth(day: string, language: string): string {
  return format(day, 'dayAndMonth', language);
}

/** Formats a calendar day for a heading: "seg 7 dez" in Portuguese. */
export function formatWeekday(day: string, language: string): string {
  return formatBare(day, 'weekday', language);
}

/** Formats two calendar days and what is between them: "5 de out. – 12 de nov. de 2026". */
export function formatDays(from: string, to: string, language: string): string {
  return formatterFor('shortDay', language).formatRange(startOf(from), startOf(to));
}

/** The month's name alone: "dezembro" in Portuguese. */
export function formatMonthName(month: string, language: string): string {
  return format(`${month}-01`, 'monthName', language);
}

/** The month's name alone, briefly: "dez" in Portuguese. */
export function formatShortMonthName(month: string, language: string): string {
  return formatBare(`${month}-01`, 'shortMonthName', language);
}

/**
 * Formats a moment such as "2026-12-08T06:00:00.000Z" briefly, with its time, where the person
 * is: "8 de dez. de 2026, 03:00" in Portuguese, from São Paulo. Tests pass a time zone.
 */
export function formatMoment(timestamp: string, language: string, timeZone?: string): string {
  return new Intl.DateTimeFormat(language, {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone,
  }).format(new Date(timestamp));
}

/** The calendar day it is now where the person is, such as "2026-12-07". */
export function localToday(now = new Date()): string {
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}
