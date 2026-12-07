const formatters = new Map<string, Intl.DateTimeFormat>();

/**
 * Formats a calendar day such as "2026-12-07" in full: "segunda-feira, 7 de dezembro de 2026"
 * in Portuguese. The day is read and shown in UTC, so no time zone can move it a day back.
 */
export function formatDay(day: string, language: string): string {
  let formatter = formatters.get(language);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat(language, { dateStyle: 'full', timeZone: 'UTC' });
    formatters.set(language, formatter);
  }
  return formatter.format(new Date(`${day}T00:00:00Z`));
}
