import { describe, expect, it } from 'vitest';
import { percentOf } from './percent-of.ts';

describe('percentOf', () => {
  it('gives the percentage, down to a hundredth of a percent', () => {
    expect(percentOf(1_457_320_000n, 6_500_000_000n)).toBe(22.42);
    expect(percentOf(1n, 3n)).toBe(33.33);
    expect(percentOf(6_500_000_000n, 6_500_000_000n)).toBe(100);
  });

  it('counts a negative part by its size', () => {
    expect(percentOf(-250_000_000n, 1_000_000_000n)).toBe(25);
  });

  it('gives zero when there is nothing to compare with', () => {
    expect(percentOf(0n, 0n)).toBe(0);
  });

  it('stays exact for the largest amounts', () => {
    // Beyond Number.MAX_SAFE_INTEGER, where a number would lose the last digits.
    expect(percentOf(9_007_199_254_740_993n, 18_014_398_509_481_986n)).toBe(50);
  });
});
