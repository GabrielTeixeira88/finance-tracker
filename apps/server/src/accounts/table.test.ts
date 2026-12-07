import type { DatabaseSync } from 'node:sqlite';
import { describe, expect, it } from 'vitest';
import { openMigratedTestDatabase } from '../test-support.ts';

// These tests check the table's own rules, which protect the data even if the API
// validation were bypassed.

const NOW = '2026-12-07T12:00:00.000Z';

function insert(db: DatabaseSync, fields: Partial<Record<string, string | number>> = {}) {
  const row = {
    id: crypto.randomUUID(),
    name: 'Nubank',
    type: 'checking',
    currency: 'BRL',
    archived: 0,
    ...fields,
  };
  db.prepare(
    `INSERT INTO account (id, name, type, currency, archived, created_at, updated_at)
     VALUES (:id, :name, :type, :currency, :archived, :now, :now)`,
  ).run({ ...row, now: NOW });
}

describe('account table', () => {
  it('stores a valid account', () => {
    const { db } = openMigratedTestDatabase();

    insert(db);

    expect(db.prepare('SELECT name, archived FROM account').all()).toEqual([
      { name: 'Nubank', archived: 0n },
    ]);
  });

  it.each(['', ' Nubank', 'Nubank ', 'x'.repeat(101)])('rejects the name "%s"', (name) => {
    const { db } = openMigratedTestDatabase();

    expect(() => insert(db, { name })).toThrow('CHECK constraint failed');
  });

  it('rejects a second account with the same name in another case', () => {
    const { db } = openMigratedTestDatabase();
    insert(db, { name: 'Nubank' });

    expect(() => insert(db, { name: 'NUBANK' })).toThrow('UNIQUE constraint failed');
  });

  it.each([
    ['currency', 'brl'],
    ['currency', 'REAL'],
    ['archived', 2],
    ['type', ''],
  ])('rejects %s = %s', (field, value) => {
    const { db } = openMigratedTestDatabase();

    expect(() => insert(db, { [field]: value })).toThrow('CHECK constraint failed');
  });
});
