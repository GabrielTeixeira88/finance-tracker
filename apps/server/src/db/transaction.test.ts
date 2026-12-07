import { DatabaseSync } from 'node:sqlite';
import { describe, expect, it } from 'vitest';
import { openTestDatabase } from '../test-support.ts';
import { transaction } from './transaction.ts';

function setup() {
  const { db, file } = openTestDatabase();
  db.exec('CREATE TABLE entry (note TEXT NOT NULL) STRICT');
  const insert = (note: string) => db.prepare('INSERT INTO entry VALUES (?)').run(note);
  const notes = () =>
    db
      .prepare('SELECT note FROM entry')
      .all()
      .map((row) => row.note);
  return { db, file, insert, notes };
}

describe('transaction', () => {
  it('commits the work and returns its result', () => {
    const { db, insert, notes } = setup();

    const result = transaction(db, () => {
      insert('first');
      insert('second');
      return 'done';
    });

    expect(result).toBe('done');
    expect(notes()).toEqual(['first', 'second']);
    expect(db.isTransaction).toBe(false);
  });

  it('rolls back every change when the work fails', () => {
    const { db, insert, notes } = setup();
    const failure = new Error('second step failed');

    expect(() =>
      transaction(db, () => {
        insert('first');
        throw failure;
      }),
    ).toThrow(failure);
    expect(notes()).toEqual([]);
    expect(db.isTransaction).toBe(false);
  });

  it('refuses to nest', () => {
    const { db, insert, notes } = setup();

    expect(() =>
      transaction(db, () => {
        insert('outer');
        transaction(db, () => insert('inner'));
      }),
    ).toThrow('Transactions cannot be nested');
    expect(notes()).toEqual([]);
  });

  it('refuses async work, which would commit before it finished', () => {
    const { db, insert, notes } = setup();

    expect(() =>
      transaction(db, async () => {
        insert('too early');
      }),
    ).toThrow('Transaction work must be synchronous');
    expect(notes()).toEqual([]);
  });

  it('holds the write lock until it finishes', () => {
    const { db, file } = setup();
    const other = new DatabaseSync(file, { timeout: 0 });

    try {
      transaction(db, () => {
        expect(() => other.exec('BEGIN IMMEDIATE')).toThrow('database is locked');
      });
      expect(() => other.exec('BEGIN IMMEDIATE; COMMIT;')).not.toThrow();
    } finally {
      other.close();
    }
  });
});
