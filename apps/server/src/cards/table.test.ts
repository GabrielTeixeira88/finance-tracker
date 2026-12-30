import { describe, expect, it } from 'vitest';
import { openMigratedTestDatabase } from '../test-support.ts';

// These tests check the table's own rules, which protect the data even if the API validation
// were bypassed.

const NOW = '2026-12-07T12:00:00.000Z';

type Fields = Record<string, string | bigint | null>;

function setup() {
  const { db } = openMigratedTestDatabase();
  db.exec(`
    INSERT INTO account (id, name, type, currency, archived, created_at, updated_at)
    VALUES ('card', 'Cartão', 'credit_card', 'BRL', 0, '${NOW}', '${NOW}'),
           ('nubank', 'Nubank', 'checking', 'BRL', 0, '${NOW}', '${NOW}');
  `);
  return (fields: Fields = {}) =>
    () =>
      db
        .prepare(
          `INSERT INTO card_terms (account_id, currency, closing_day, due_day, limit_micros,
                                   pay_from_account_id)
           VALUES (:account, :currency, :closing, :due, :limit, :payer)`,
        )
        .run({
          account: 'card',
          currency: 'BRL',
          closing: 3n,
          due: 12n,
          limit: null,
          payer: 'nubank',
          ...fields,
        });
}

describe('card_terms table', () => {
  it('refuses impossible days and limits', () => {
    const terms = setup();
    const wrong: Fields[] = [{ closing: 0n }, { due: 32n }, { limit: 0n }];
    for (const fields of wrong) {
      expect(terms(fields)).toThrow(/CHECK constraint failed/);
    }
    expect(terms()).not.toThrow();
  });

  it('refuses unknown accounts, another currency, and a card that pays itself', () => {
    const terms = setup();
    expect(terms({ account: 'nobody' })).toThrow(/FOREIGN KEY constraint failed/);
    expect(terms({ currency: 'USD' })).toThrow(/FOREIGN KEY constraint failed/);
    expect(terms({ payer: 'nobody' })).toThrow(/FOREIGN KEY constraint failed/);
    expect(terms({ payer: 'card' })).toThrow(/CHECK constraint failed/);
  });
});
