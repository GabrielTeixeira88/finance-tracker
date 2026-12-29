import { percentOf } from './percent-of.ts';

/**
 * `part` as a share of `whole`, both exact micro-units, such as "17,40%". With `signed`, a plus
 * or minus says which way it went.
 */
export function formatPercent(
  part: bigint,
  whole: bigint,
  language: string,
  { signed = false } = {},
): string {
  const size = percentOf(part, whole) / 100;
  return new Intl.NumberFormat(language, {
    style: 'percent',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
    signDisplay: signed ? 'exceptZero' : 'negative',
  }).format(part < 0n ? -size : size);
}
