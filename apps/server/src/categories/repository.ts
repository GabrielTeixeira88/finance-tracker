import { randomUUIDv7 } from 'node:crypto';
import type { DatabaseSync, SQLInputValue } from 'node:sqlite';
import type { Category, CategoryChanges, CategoryKind, NewCategory } from '@finance-tracker/core';
import { guardUnique } from '../db/errors.ts';
import { AppError, notFound } from '../errors.ts';

interface CategoryRow {
  id: string;
  name: string;
  kind: string;
  archived: bigint;
  created_at: string;
  updated_at: string;
}

const COLUMNS = 'id, name, kind, archived, created_at, updated_at';

function toCategory(row: CategoryRow): Category {
  return {
    id: row.id,
    name: row.name,
    // The table only accepts 'expense' or 'income'.
    kind: row.kind as CategoryKind,
    archived: row.archived === 1n,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

const nameTaken = () =>
  new AppError(409, 'category_name_taken', 'A category of this kind already has this name');

/** Active categories, expenses first, then by name. Archived ones last, when requested. */
export function listCategories(
  db: DatabaseSync,
  { kind, includeArchived = false }: { kind?: CategoryKind; includeArchived?: boolean } = {},
): Category[] {
  const conditions: string[] = [];
  const params: SQLInputValue[] = [];
  if (!includeArchived) conditions.push('archived = 0');
  if (kind) {
    conditions.push('kind = ?');
    params.push(kind);
  }
  const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  const rows = db
    .prepare(
      `SELECT ${COLUMNS} FROM category ${where} ORDER BY archived, kind, name COLLATE NOCASE`,
    )
    .all(...params) as unknown as CategoryRow[];
  return rows.map(toCategory);
}

export function getCategory(db: DatabaseSync, id: string): Category {
  const row = db.prepare(`SELECT ${COLUMNS} FROM category WHERE id = ?`).get(id) as
    | CategoryRow
    | undefined;
  if (!row) throw notFound('Category');
  return toCategory(row);
}

export function createCategory(db: DatabaseSync, input: NewCategory, now = new Date()): Category {
  const id = randomUUIDv7();
  const timestamp = now.toISOString();
  guardUnique(
    () =>
      db
        .prepare(
          `INSERT INTO category (id, name, kind, archived, created_at, updated_at)
           VALUES (?, ?, ?, 0, ?, ?)`,
        )
        .run(id, input.name, input.kind, timestamp, timestamp),
    nameTaken,
  );
  return getCategory(db, id);
}

export function updateCategory(
  db: DatabaseSync,
  id: string,
  changes: CategoryChanges,
  now = new Date(),
): Category {
  const current = getCategory(db, id);
  const name = changes.name ?? current.name;
  const archived = changes.archived ?? current.archived;
  guardUnique(
    () =>
      db
        .prepare('UPDATE category SET name = ?, archived = ?, updated_at = ? WHERE id = ?')
        .run(name, archived ? 1 : 0, now.toISOString(), id),
    nameTaken,
  );
  return getCategory(db, id);
}
