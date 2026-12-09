import { describe, expect, it } from 'vitest';
import {
  formatDay,
  formatMoment,
  formatMonth,
  formatShortDay,
  formatShortMonth,
  localToday,
} from './format-day.ts';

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

describe('formatMoment', () => {
  it('writes the moment briefly, with its time where the person is', () => {
    const moment = '2026-12-08T06:00:00.000Z';

    expect(formatMoment(moment, 'pt-BR', 'America/Sao_Paulo')).toBe('8 de dez. de 2026, 03:00');
    expect(formatMoment(moment, 'en', 'America/Sao_Paulo')).toBe('Dec 8, 2026, 3:00 AM');
  });
});

describe('formatShortDay', () => {
  it('writes the day briefly, in the given language', () => {
    expect(formatShortDay('2026-12-07', 'pt-BR')).toBe('7 de dez. de 2026');
    expect(formatShortDay('2026-12-07', 'en')).toBe('Dec 7, 2026');
  });

  it('keeps the first day of the year in its own year', () => {
    expect(formatShortDay('2027-01-01', 'en')).toBe('Jan 1, 2027');
  });
});

describe('formatMonth', () => {
  it('writes the month and year in full, in the given language', () => {
    expect(formatMonth('2026-12', 'pt-BR')).toBe('dezembro de 2026');
    expect(formatMonth('2026-12', 'en')).toBe('December 2026');
  });

  it('keeps January in its own year', () => {
    expect(formatMonth('2026-01', 'pt-BR')).toBe('janeiro de 2026');
  });

  it('has a short form', () => {
    expect(formatShortMonth('2026-12', 'pt-BR')).toBe('dez. de 2026');
    expect(formatShortMonth('2026-12', 'en')).toBe('Dec 2026');
  });
});

describe('localToday', () => {
  it('gives the local calendar day, not the UTC one', () => {
    // 23:30 on 7 December in local time, whatever the time zone.
    expect(localToday(new Date(2026, 11, 7, 23, 30))).toBe('2026-12-07');
    expect(localToday(new Date(2026, 0, 1, 0, 5))).toBe('2026-01-01');
  });
});
