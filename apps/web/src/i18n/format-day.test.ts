import { describe, expect, it } from 'vitest';
import {
  formatDay,
  formatDayAndMonth,
  formatDays,
  formatHeadingDay,
  formatMoment,
  formatMonth,
  formatMonthName,
  formatShortDay,
  formatShortMonthName,
  formatWeekday,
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

  it('can give the name alone, in full or briefly', () => {
    expect(formatMonthName('2026-12', 'pt-BR')).toBe('dezembro');
    expect(formatMonthName('2026-01', 'en')).toBe('January');
    expect(formatShortMonthName('2026-12', 'pt-BR')).toBe('dez');
    expect(formatShortMonthName('2026-01', 'en')).toBe('Jan');
  });
});

describe('days without their year', () => {
  it('writes a day and its month', () => {
    expect(formatDayAndMonth('2026-12-07', 'pt-BR')).toBe('7 de dez.');
    expect(formatDayAndMonth('2026-12-07', 'en')).toBe('Dec 7');
  });

  it('adds the weekday for a heading, without marks', () => {
    expect(formatWeekday('2026-12-07', 'pt-BR')).toBe('seg 7 dez');
    expect(formatWeekday('2026-12-07', 'en')).toBe('Mon Dec 7');
  });
});

describe('formatHeadingDay', () => {
  it('leaves the year out when it is this one', () => {
    expect(formatHeadingDay('2026-01-07', '2026-12-31', 'pt-BR')).toBe(
      'quarta-feira, 7 de janeiro',
    );
    expect(formatHeadingDay('2026-01-07', '2026-12-31', 'en')).toBe('Wednesday, January 7');
    expect(formatHeadingDay('2025-12-31', '2026-01-01', 'pt-BR')).toBe(
      'quarta-feira, 31 de dezembro de 2025',
    );
  });
});

describe('formatDays', () => {
  // Intl puts thin spaces around the dash.
  const plain = (text: string) => text.replaceAll(/\s/g, ' ');

  it('says what two days have in common once', () => {
    expect(plain(formatDays('2026-10-05', '2026-11-12', 'pt-BR'))).toBe(
      '5 de out. – 12 de nov. de 2026',
    );
    expect(plain(formatDays('2026-10-05', '2026-11-12', 'en'))).toBe('Oct 5 – Nov 12, 2026');
  });

  it('writes a single day once', () => {
    expect(formatDays('2026-10-05', '2026-10-05', 'pt-BR')).toBe('5 de out. de 2026');
  });
});

describe('localToday', () => {
  it('gives the local calendar day, not the UTC one', () => {
    // 23:30 on 7 December in local time, whatever the time zone.
    expect(localToday(new Date(2026, 11, 7, 23, 30))).toBe('2026-12-07');
    expect(localToday(new Date(2026, 0, 1, 0, 5))).toBe('2026-01-01');
  });
});
