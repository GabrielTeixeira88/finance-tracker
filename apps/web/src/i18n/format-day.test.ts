import { describe, expect, it } from 'vitest';
import { formatDay } from './format-day.ts';

describe('formatDay', () => {
  it('writes the day in full, in the given language', () => {
    expect(formatDay('2026-12-07', 'pt-BR')).toBe('segunda-feira, 7 de dezembro de 2026');
    expect(formatDay('2026-12-07', 'en')).toBe('Monday, December 7, 2026');
  });

  it('keeps the first day of the year in its own year', () => {
    // A local-time reading west of UTC would show 31 December 2025.
    expect(formatDay('2026-01-01', 'pt-BR')).toBe('quinta-feira, 1 de janeiro de 2026');
  });
});
