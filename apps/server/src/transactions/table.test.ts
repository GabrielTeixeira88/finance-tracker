import type { DatabaseSync } from 'node:sqlite';
import { describe, expect, it } from 'vitest';
import { migrate } from '../db/migrate.ts';
import { loadMigrations } from '../db/migration-files.ts';
import { MIGRATIONS_DIR } from '../db/setup.ts';
import { openMigratedTestDatabase, openTestDatabase } from '../test-support.ts';

// These tests check the table's own rules, which protect the data even if the API
// validation were bypassed.

const NOW = '2026-12-07T12:00:00.000Z';

type Fields = Record<string, string | number | bigint | null>;

function setup(db = openMigratedTestDatabase().db) {
  db.prepare(
    `INSERT INTO account (id, name, type, currency, archived, created_at, updated_at)
     VALUES ('nubank', 'Nubank', 'checking', 'BRL', 0, :now, :now)`,
  ).run({ now: NOW });
  db.prepare(
    `INSERT INTO category (id, name, kind, archived, created_at, updated_at)
     VALUES ('mercado', 'Mercado', 'expense', 0, :now, :now),
            ('salario', 'Salário', 'income', 0, :now, :now)`,
  ).run({ now: NOW });
  return db;
}

function insert(db: DatabaseSync, fields: Fields = {}) {
  const row = {
    id: crypto.randomUUID(),
    account_id: 'nubank',
    currency: 'BRL',
    kind: 'expense',
    date: '2026-12-07',
    amount_micros: -42_500_000n,
    category_id: 'mercado',
    description: 'Padaria',
    transfer_id: null,
    ...fields,
  };
  db.prepare(
    `INSERT INTO "transaction" (id, account_id, currency, kind, date, amount_micros, category_id,
                                description, transfer_id, created_at, updated_at)
     VALUES (:id, :account_id, :currency, :kind, :date, :amount_micros, :category_id,
             :description, :transfer_id, :now, :now)`,
  ).run({ ...row, now: NOW });
}

/** A transfer leg of `amount_micros`, from or to the account 'nubank' unless told otherwise. */
function leg(amount_micros: bigint, fields: Fields = {}): Fields {
  return { kind: 'transfer', amount_micros, category_id: null, transfer_id: 'pix', ...fields };
}

describe('transaction table', () => {
  it('stores a valid expense and income', () => {
    const db = setup();

    insert(db);
    insert(db, { kind: 'income', amount_micros: 5_000_000_000n, category_id: 'salario' });

    const amounts = db.prepare('SELECT amount_micros FROM "transaction" ORDER BY 1').all();
    expect(amounts).toEqual([{ amount_micros: -42_500_000n }, { amount_micros: 5_000_000_000n }]);
  });

  it.each(['2026-02-30', '2026-2-3', '07/12/2026', '2026-12-07 10:00', ''])(
    'rejects the date "%s"',
    (date) => {
      expect(() => insert(setup(), { date })).toThrow('CHECK constraint failed');
    },
  );

  it.each([
    ['an expense that is positive', { amount_micros: 1n }],
    ['an expense of zero', { amount_micros: 0n }],
    ['income that is negative', { kind: 'income', category_id: 'salario', amount_micros: -1n }],
    ['an opening balance with a category', { kind: 'opening_balance', amount_micros: 1n }],
    ['an empty kind', { kind: '', category_id: null }],
    ['an untrimmed description', { description: ' Padaria' }],
    ['a description over 200 characters', { description: 'x'.repeat(201) }],
  ])('rejects %s', (_, fields) => {
    expect(() => insert(setup(), fields)).toThrow('CHECK constraint failed');
  });

  it('rejects fractional amounts, since money is whole micro-units', () => {
    expect(() => insert(setup(), { amount_micros: -42.5 })).toThrow();
  });

  it('accepts an opening balance of any sign, without a category', () => {
    const db = setup();

    expect(() =>
      insert(db, { kind: 'opening_balance', amount_micros: -100n, category_id: null }),
    ).not.toThrow();
  });

  it('allows one opening balance per account', () => {
    const db = setup();
    const opening = { kind: 'opening_balance', amount_micros: 0n, category_id: null };
    insert(db, opening);

    expect(() => insert(db, opening)).toThrow('UNIQUE constraint failed');
  });

  it('rejects an unknown account, or a currency that is not the account’s', () => {
    expect(() => insert(setup(), { account_id: 'missing' })).toThrow('FOREIGN KEY');
    expect(() => insert(setup(), { currency: 'USD' })).toThrow('FOREIGN KEY');
  });

  it('rejects an unknown category, or one of the other kind', () => {
    expect(() => insert(setup(), { category_id: 'missing' })).toThrow('FOREIGN KEY');
    expect(() => insert(setup(), { category_id: 'salario' })).toThrow('FOREIGN KEY');
  });

  it('accepts a transaction without a category', () => {
    expect(() => insert(setup(), { category_id: null })).not.toThrow();
  });

  it('keeps an account’s currency and a category’s kind while transactions use them', () => {
    const db = setup();
    insert(db);

    expect(() => db.exec(`UPDATE account SET currency = 'USD' WHERE id = 'nubank'`)).toThrow(
      'FOREIGN KEY',
    );
    expect(() => db.exec(`UPDATE category SET kind = 'income' WHERE id = 'mercado'`)).toThrow(
      'FOREIGN KEY',
    );
  });

  it('adds up a balance exactly, as an integer', () => {
    const db = setup();
    insert(db, { amount_micros: -100_000n });
    insert(db, { amount_micros: -200_000n });
    insert(db, { kind: 'opening_balance', amount_micros: 300_000n, category_id: null });

    const { total } = db.prepare('SELECT SUM(amount_micros) AS total FROM "transaction"').get() as {
      total: bigint;
    };

    expect(total).toBe(0n);
  });
});

describe('transfer legs', () => {
  function setupTwoAccounts() {
    const db = setup();
    db.prepare(
      `INSERT INTO account (id, name, type, currency, archived, created_at, updated_at)
       VALUES ('inter', 'Inter', 'checking', 'BRL', 0, :now, :now)`,
    ).run({ now: NOW });
    return db;
  }

  it('stores a transfer as a leg leaving one account and a leg arriving in another', () => {
    const db = setupTwoAccounts();

    insert(db, leg(-100_000_000n));
    insert(db, leg(100_000_000n, { account_id: 'inter' }));

    const legs = db
      .prepare('SELECT account_id, amount_micros FROM "transaction" WHERE transfer_id = ?')
      .all('pix');
    expect(legs).toHaveLength(2);
  });

  it.each([
    ['a transfer leg without a transfer', leg(-1n, { transfer_id: null })],
    ['an expense in a transfer', { transfer_id: 'pix' }],
    [
      'income in a transfer',
      { kind: 'income', amount_micros: 1n, category_id: 'salario', transfer_id: 'pix' },
    ],
    [
      'an opening balance in a transfer',
      { kind: 'opening_balance', amount_micros: 1n, category_id: null, transfer_id: 'pix' },
    ],
    ['a transfer leg of zero', leg(0n)],
    ['a transfer leg with a category', leg(-1n, { category_id: 'mercado' })],
  ])('rejects %s', (_, fields) => {
    expect(() => insert(setup(), fields)).toThrow('CHECK constraint failed');
  });

  it('allows one leg leaving and one arriving per transfer', () => {
    const db = setupTwoAccounts();
    insert(db, leg(-1n));
    insert(db, leg(1n, { account_id: 'inter' }));

    expect(() => insert(db, leg(-1n, { account_id: 'inter' }))).toThrow('UNIQUE constraint failed');
    expect(() => insert(db, leg(1n))).toThrow('UNIQUE constraint failed');
    expect(() => insert(db, leg(1n, { transfer_id: 'ted' }))).not.toThrow();
  });
});

describe('the transfers migration', () => {
  it('keeps the transactions already stored, outside any transfer', () => {
    const { db } = openTestDatabase();
    const migrations = loadMigrations(MIGRATIONS_DIR);
    const before = migrations.findIndex((migration) => migration.name === 'add_transfers');
    migrate(db, migrations.slice(0, before));
    setup(db);
    db.prepare(
      `INSERT INTO "transaction" (id, account_id, currency, kind, date, amount_micros, category_id,
                                  description, created_at, updated_at)
       VALUES ('padaria', 'nubank', 'BRL', 'expense', '2026-12-07', -42500000, 'mercado',
               'Padaria', :now, :now)`,
    ).run({ now: NOW });

    migrate(db, migrations);

    const row = db.prepare('SELECT id, transfer_id FROM "transaction"').get();
    expect(row).toEqual({ id: 'padaria', transfer_id: null });
  });
});
