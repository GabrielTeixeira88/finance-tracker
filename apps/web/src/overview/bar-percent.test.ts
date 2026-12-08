import { describe, expect, it } from 'vitest';
import { barPercent } from './bar-percent.ts';

describe('barPercent', () => {
  it('gives the share of the longest bar, down to a hundredth of a percent', () => {
    expect(barPercent(1_457_320_000n, 6_500_000_000n)).toBe(22.42);
    expect(barPercent(1n, 3n)).toBe(33.33);
    expect(barPercent(6_500_000_000n, 6_500_000_000n)).toBe(100);
  });

  it('draws a negative amount by its size', () => {
    expect(barPercent(-250_000_000n, 1_000_000_000n)).toBe(25);
  });

  it('draws nothing when there is nothing to compare with', () => {
    expect(barPercent(0n, 0n)).toBe(0);
  });

  it('stays exact for the largest amounts', () => {
    // Beyond Number.MAX_SAFE_INTEGER, where a number would lose the last digits.
    expect(barPercent(9_007_199_254_740_993n, 18_014_398_509_481_986n)).toBe(50);
  });
});
