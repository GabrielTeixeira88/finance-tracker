/**
 * How long a bar for `amount` is, as a percentage of the longest bar, drawn for `longest`.
 * Both are exact micro-units, and only their ratio, which has no unit, becomes a `number`:
 * rounded down to a hundredth of a percent. A negative amount gets the bar of its size.
 * Zero when `longest` is zero, since then there is nothing to draw.
 */
export function barPercent(amount: bigint, longest: bigint): number {
  if (longest <= 0n) return 0;
  const size = amount < 0n ? -amount : amount;
  return Number((size * 10_000n) / longest) / 100;
}
