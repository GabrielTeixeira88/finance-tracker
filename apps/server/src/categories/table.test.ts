import type { DatabaseSync } from 'node:sqlite';
import { describe, expect, it } from 'vitest';
import { openMigratedTestDatabase } from '../test-support.ts';

// These tests check the table's own rules, which protect the data even if the API
// validation were bypassed.

const NOW = '2026-12-07T12:00:00.000Z';

function insert(db: DatabaseSync, fields: Partial<Record<string, string | number>> = {}) {
  const row = { id: crypto.randomUUID(), name: 'Mercado', kind: 'expense', archived: 0, ...fields };
  db.prepare(
    `INSERT INTO category (id, name, kind, archived, created_at, updated_at)
     VALUES (:id, :name, :kind, :archived, :now, :now)`,
  ).run({ ...row, now: NOW });
}

describe('category table', () => {
  it('stores a valid category', () => {
    const { db } = openMigratedTestDatabase();

    insert(db);

    expect(db.prepare('SELECT name, kind FROM category').all()).toEqual([
      { name: 'Mercado', kind: 'expense' },
    ]);
  });

  it.each(['', ' Mercado', 'x'.repeat(61)])('rejects the name "%s"', (name) => {
    const { db } = openMigratedTestDatabase();

    expect(() => insert(db, { name })).toThrow('CHECK constraint failed');
  });

  it.each([
    ['kind', 'transfer'],
    ['archived', 2],
  ])('rejects %s = %s', (field, value) => {
    const { db } = openMigratedTestDatabase();

    expect(() => insert(db, { [field]: value })).toThrow('CHECK constraint failed');
  });

  it('rejects a repeated name within the same kind, ignoring case', () => {
    const { db } = openMigratedTestDatabase();
    insert(db, { name: 'Outros', kind: 'expense' });

    expect(() => insert(db, { name: 'OUTROS', kind: 'expense' })).toThrow(
      'UNIQUE constraint failed',
    );
  });

  it('allows the same name once per kind', () => {
    const { db } = openMigratedTestDatabase();
    insert(db, { name: 'Outros', kind: 'expense' });

    expect(() => insert(db, { name: 'Outros', kind: 'income' })).not.toThrow();
  });
});
