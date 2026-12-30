import { describe, expect, it } from 'vitest';
import { openMigratedTestDatabase } from '../test-support.ts';

// These tests check the tables' own rules, which protect the data even if the API validation
// were bypassed.

const NOW = '2026-12-07T12:00:00.000Z';

function setup() {
  const { db } = openMigratedTestDatabase();
  db.exec(`
    INSERT INTO account (id, name, type, currency, archived, created_at, updated_at)
    VALUES ('nubank', 'Nubank', 'checking', 'BRL', 0, '${NOW}', '${NOW}');
    INSERT INTO category (id, name, kind, archived, created_at, updated_at)
    VALUES ('mercado', 'Mercado', 'expense', 0, '${NOW}', '${NOW}');
  `);
  const rule =
    (fields: Record<string, string | bigint | null> = {}) =>
    () =>
      db
        .prepare(
          `INSERT INTO category_rule (id, match, text, min_micros, max_micros, category_id,
                                      created_at, updated_at)
           VALUES ('rule', 'contains', :text, :min, :max, :category, :now, :now)`,
        )
        .run({ text: 'padaria', min: null, max: null, category: 'mercado', ...fields, now: NOW });
  const spend = (category: string | null, ruleId: string | null) => () =>
    db
      .prepare(
        `INSERT INTO "transaction" (id, account_id, currency, kind, date, amount_micros,
                                    category_id, category_rule_id, created_at, updated_at)
         VALUES ('t', 'nubank', 'BRL', 'expense', '2026-12-07', -1, ?, ?, ?, ?)`,
      )
      .run(category, ruleId, NOW, NOW);
  return { db, rule, spend };
}

describe('category_rule table', () => {
  it('refuses empty text, unknown categories and amounts out of order', () => {
    const { rule } = setup();
    expect(rule({ text: '' })).toThrow(/CHECK/);
    expect(rule({ category: 'nope' })).toThrow(/FOREIGN KEY/);
    expect(rule({ min: 2n, max: 1n })).toThrow(/CHECK/);
    expect(rule({ min: 1n, max: 1n })).not.toThrow();
  });

  it('is only named by transactions that have a category', () => {
    const { db, rule, spend } = setup();
    rule()();
    expect(spend(null, 'rule')).toThrow(/CHECK/);
    expect(spend('mercado', 'nope')).toThrow(/FOREIGN KEY/);
    spend('mercado', 'rule')();

    db.exec("DELETE FROM category_rule WHERE id = 'rule'");
    expect(db.prepare('SELECT category_id, category_rule_id FROM "transaction"').get()).toEqual({
      category_id: 'mercado',
      category_rule_id: null,
    });
  });
});
