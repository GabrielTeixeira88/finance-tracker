import { describe, expect, it } from 'vitest';
import { formatPercent } from './format-percent.ts';

describe('formatPercent', () => {
  it('writes a share with two decimal places', () => {
    expect(formatPercent(1n, 4n, 'pt-BR')).toBe('25,00%');
    expect(formatPercent(1n, 3n, 'en')).toBe('33.33%');
    expect(formatPercent(3n, 2n, 'pt-BR')).toBe('150,00%');
  });

  it('keeps a minus sign, and adds a plus only when asked', () => {
    expect(formatPercent(-1n, 4n, 'pt-BR')).toBe('-25,00%');
    expect(formatPercent(1n, 4n, 'pt-BR', { signed: true })).toBe('+25,00%');
    expect(formatPercent(0n, 4n, 'pt-BR', { signed: true })).toBe('0,00%');
  });

  it('is zero when there is nothing to compare with', () => {
    expect(formatPercent(5n, 0n, 'pt-BR')).toBe('0,00%');
  });
});
