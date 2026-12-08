const STYLES = {
  day: { dateStyle: 'full' },
  shortDay: { dateStyle: 'medium' },
  month: { month: 'long', year: 'numeric' },
  shortMonth: { month: 'short', year: 'numeric' },
} satisfies Record<string, Intl.DateTimeFormatOptions>;

const formatters = new Map<string, Intl.DateTimeFormat>();

/**
 * Formats the start of `day` in UTC, which is how days are read, so no time zone can move it
 * a day back. Formatters are kept, since making one is slow.
 */
function format(day: string, style: keyof typeof STYLES, language: string): string {
  const key = `${style} ${language}`;
  let formatter = formatters.get(key);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat(language, { ...STYLES[style], timeZone: 'UTC' });
    formatters.set(key, formatter);
  }
  return formatter.format(new Date(`${day}T00:00:00Z`));
}

/**
 * Formats a calendar day such as "2026-12-07" in full: "segunda-feira, 7 de dezembro de 2026"
 * in Portuguese.
 */
export function formatDay(day: string, language: string): string {
  return format(day, 'day', language);
}

/** Formats a calendar day such as "2026-12-07" briefly: "7 de dez. de 2026" in Portuguese. */
export function formatShortDay(day: string, language: string): string {
  return format(day, 'shortDay', language);
}

/** Formats a month such as "2026-12" in full: "dezembro de 2026" in Portuguese. */
export function formatMonth(month: string, language: string): string {
  return format(`${month}-01`, 'month', language);
}

/** Formats a month such as "2026-12" briefly: "dez. de 2026" in Portuguese. */
export function formatShortMonth(month: string, language: string): string {
  return format(`${month}-01`, 'shortMonth', language);
}

/** The calendar day it is now where the person is, such as "2026-12-07". */
export function localToday(now = new Date()): string {
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}
