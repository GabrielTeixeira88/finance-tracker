/**
 * `part` as a percentage of `whole`, such as a bar's length next to the longest bar, or a
 * category's share of the month's spending. Both are exact micro-units, and only their
 * ratio, which has no unit, becomes a `number`: rounded down to a hundredth of a percent.
 * A negative part counts by its size. Zero when `whole` is zero, since then there is
 * nothing to compare with.
 */
export function percentOf(part: bigint, whole: bigint): number {
  if (whole <= 0n) return 0;
  const size = part < 0n ? -part : part;
  return Number((size * 10_000n) / whole) / 100;
}
