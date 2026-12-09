const KILOBYTE = 1024;
const MEGABYTE = KILOBYTE * 1024;

/** A file's size briefly, such as "88 kB" or "1,5 MB" in Portuguese. Never below 1 kB. */
export function formatFileSize(bytes: number, language: string): string {
  const [value, unit] =
    bytes >= MEGABYTE
      ? [bytes / MEGABYTE, 'megabyte']
      : [Math.max(bytes / KILOBYTE, 1), 'kilobyte'];
  return new Intl.NumberFormat(language, {
    style: 'unit',
    unit,
    maximumFractionDigits: unit === 'megabyte' ? 1 : 0,
  }).format(value);
}
