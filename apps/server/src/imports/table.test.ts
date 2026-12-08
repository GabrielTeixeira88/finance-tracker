import type { DatabaseSync } from 'node:sqlite';
import { describe, expect, it } from 'vitest';
import { openMigratedTestDatabase } from '../test-support.ts';

// These tests check the tables' own rules, which protect imported data even if the API's
// checks were bypassed.

const NOW = '2026-12-08T12:00:00.000Z';

type Fields = Record<string, string | number | bigint | null>;

function setup() {
  const { db } = openMigratedTestDatabase();
  db.prepare(
    `INSERT INTO account (id, name, type, currency, archived, created_at, updated_at)
     VALUES ('nubank', 'Nubank', 'checking', 'BRL', 0, :now, :now),
            ('cartao', 'Cartão', 'credit_card', 'BRL', 0, :now, :now)`,
  ).run({ now: NOW });
  return db;
}

function insertImport(db: DatabaseSync, fields: Fields = {}) {
  const row = {
    id: 'import-1',
    account_id: 'nubank',
    format: 'ofx',
    file_name: 'extrato.ofx',
    ...fields,
  };
  db.prepare(
    `INSERT INTO import (id, account_id, format, file_name, created_at)
     VALUES (:id, :account_id, :format, :file_name, :now)`,
  ).run({ ...row, now: NOW });
}

function insertTransaction(db: DatabaseSync, fields: Fields = {}) {
  const row = {
    id: crypto.randomUUID(),
    account_id: 'nubank',
    import_id: null,
    external_id: null,
    ...fields,
  };
  db.prepare(
    `INSERT INTO "transaction" (id, account_id, currency, kind, date, amount_micros,
                                import_id, external_id, created_at, updated_at)
     VALUES (:id, :account_id, 'BRL', 'expense', '2026-12-07', -42500000,
             :import_id, :external_id, :now, :now)`,
  ).run({ ...row, now: NOW });
}

describe('import table', () => {
  it('records a file imported into an account', () => {
    const db = setup();

    insertImport(db);

    expect(db.prepare('SELECT account_id, format, file_name FROM import').all()).toEqual([
      { account_id: 'nubank', format: 'ofx', file_name: 'extrato.ofx' },
    ]);
  });

  it.each([
    ['an unknown account', { account_id: 'nowhere' }],
    ['an empty format', { format: '' }],
    ['an empty file name', { file_name: '' }],
    ['a file name over 255 characters', { file_name: `${'a'.repeat(252)}.ofx` }],
  ])('refuses %s', (_, fields) => {
    const db = setup();

    expect(() => insertImport(db, fields)).toThrow();
  });
});

describe('imported transactions', () => {
  it('point to their import and keep the bank’s id', () => {
    const db = setup();
    insertImport(db);

    insertTransaction(db, { import_id: 'import-1', external_id: 'FITID-1' });
    insertTransaction(db);

    expect(
      db.prepare('SELECT import_id, external_id FROM "transaction" ORDER BY import_id').all(),
    ).toEqual([
      { import_id: null, external_id: null },
      { import_id: 'import-1', external_id: 'FITID-1' },
    ]);
  });

  it('refuses an import that does not exist', () => {
    const db = setup();

    expect(() => insertTransaction(db, { import_id: 'nowhere' })).toThrow(/FOREIGN KEY/);
  });

  it('refuses the same bank id twice in one account, but not in another', () => {
    const db = setup();
    insertTransaction(db, { external_id: 'FITID-1' });

    expect(() => insertTransaction(db, { external_id: 'FITID-1' })).toThrow(/UNIQUE/);
    expect(() =>
      insertTransaction(db, { account_id: 'cartao', external_id: 'FITID-1' }),
    ).not.toThrow();
  });

  it.each([
    ['empty', ''],
    ['over 255 characters', 'x'.repeat(256)],
  ])('refuses a bank id that is %s', (_, externalId) => {
    const db = setup();

    expect(() => insertTransaction(db, { external_id: externalId })).toThrow(/CHECK/);
  });
});
