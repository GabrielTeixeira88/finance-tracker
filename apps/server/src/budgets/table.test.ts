import { describe, expect, it } from 'vitest';
import { openMigratedTestDatabase } from '../test-support.ts';

// These tests check the tables' own rules, which protect the data even if the API validation
// were bypassed.

const NOW = '2026-12-07T12:00:00.000Z';

function setup() {
  const { db } = openMigratedTestDatabase();
  db.prepare(
    `INSERT INTO category (id, name, kind, archived, created_at, updated_at)
     VALUES ('mercado', 'Mercado', 'expense', 0, :now, :now),
            ('salario', 'Salário', 'income', 0, :now, :now)`,
  ).run({ now: NOW });
  const target = (categoryId: string, month: string, micros: bigint | null) => () =>
    db
      .prepare(
        `INSERT INTO budget_target (category_id, month, only_month, currency, amount_micros, updated_at)
         VALUES (?, ?, 0, 'BRL', ?, ?)`,
      )
      .run(categoryId, month, micros, NOW);
  const rollover = (categoryId: string, month: string) => () =>
    db
      .prepare(
        'INSERT INTO budget_rollover (category_id, since_month, updated_at) VALUES (?, ?, ?)',
      )
      .run(categoryId, month, NOW);
  return { target, rollover };
}

describe('budget tables', () => {
  it('accept a target, none and a rollover for an expense category', () => {
    const { target, rollover } = setup();
    expect(target('mercado', '2026-11', 100_000_000n)).not.toThrow();
    expect(target('mercado', '2026-12', null)).not.toThrow();
    expect(rollover('mercado', '2026-12')).not.toThrow();
  });

  it('refuse income and unknown categories', () => {
    const { target, rollover } = setup();
    expect(target('salario', '2026-12', 0n)).toThrow(/FOREIGN KEY/);
    expect(target('nope', '2026-12', 0n)).toThrow(/FOREIGN KEY/);
    expect(rollover('salario', '2026-12')).toThrow(/FOREIGN KEY/);
  });

  it('refuse negative targets and impossible months', () => {
    const { target, rollover } = setup();
    expect(target('mercado', '2026-12', -1n)).toThrow(/CHECK/);
    expect(target('mercado', '2026-13', 0n)).toThrow(/CHECK/);
    expect(rollover('mercado', '2026-12-01')).toThrow(/CHECK/);
  });

  it('refuse two targets of the same scope in a month', () => {
    const { target } = setup();
    target('mercado', '2026-12', 0n)();
    expect(target('mercado', '2026-12', 0n)).toThrow(/UNIQUE/);
  });
});
