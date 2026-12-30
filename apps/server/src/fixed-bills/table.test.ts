import { describe, expect, it } from 'vitest';
import { openMigratedTestDatabase } from '../test-support.ts';

// These tests check the table's own rules, which protect the data even if the API validation
// were bypassed.

const NOW = '2026-12-07T12:00:00.000Z';

function setup() {
  const { db } = openMigratedTestDatabase();
  db.prepare(
    `INSERT INTO account (id, name, type, currency, archived, created_at, updated_at)
     VALUES ('nubank', 'Nubank', 'checking', 'BRL', 0, :now, :now)`,
  ).run({ now: NOW });
  db.prepare(
    `INSERT INTO category (id, name, kind, archived, created_at, updated_at)
     VALUES ('moradia', 'Moradia', 'expense', 0, :now, :now),
            ('salario', 'Salário', 'income', 0, :now, :now)`,
  ).run({ now: NOW });
  return (fields: Record<string, string | bigint | null> = {}) =>
    () =>
      db
        .prepare(
          `INSERT INTO fixed_bill (id, description, account_id, currency, amount_micros, day,
                                   yearly_month, category_id, payment_method, created_at, updated_at)
           VALUES ('rent', :description, :account_id, 'BRL', :amount_micros, :day, :yearly_month,
                   :category_id, 'boleto', :now, :now)`,
        )
        .run({
          description: 'Aluguel',
          account_id: 'nubank',
          amount_micros: 1_950_000_000n,
          day: 8n,
          yearly_month: null,
          category_id: 'moradia',
          ...fields,
          now: NOW,
        });
}

describe('fixed_bill table', () => {
  it('accepts a bill', () => {
    expect(setup()()).not.toThrow();
  });

  it('refuses income categories and unknown accounts', () => {
    const insert = setup();
    expect(insert({ category_id: 'salario' })).toThrow(/FOREIGN KEY/);
    expect(insert({ account_id: 'nope' })).toThrow(/FOREIGN KEY/);
  });

  it('refuses empty descriptions, amounts that are not positive and impossible days', () => {
    const insert = setup();
    expect(insert({ description: '' })).toThrow(/CHECK/);
    expect(insert({ amount_micros: 0n })).toThrow(/CHECK/);
    expect(insert({ day: 32n })).toThrow(/CHECK/);
    expect(insert({ yearly_month: 0n })).toThrow(/CHECK/);
  });
});
