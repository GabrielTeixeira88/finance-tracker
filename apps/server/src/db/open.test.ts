import { existsSync } from 'node:fs';
import type { DatabaseSync } from 'node:sqlite';
import { describe, expect, it } from 'vitest';
import { openTestDatabase } from '../test-support.ts';

function pragma(db: DatabaseSync, name: string) {
  return db.prepare(`PRAGMA ${name}`).get();
}

describe('openDatabase', () => {
  it('creates the database file', () => {
    const { file } = openTestDatabase();

    expect(existsSync(file)).toBe(true);
  });

  it('turns on WAL, full syncing, foreign keys and a lock wait', () => {
    const { db } = openTestDatabase();

    expect(pragma(db, 'journal_mode')).toEqual({ journal_mode: 'wal' });
    expect(pragma(db, 'synchronous')).toEqual({ synchronous: 2n });
    expect(pragma(db, 'foreign_keys')).toEqual({ foreign_keys: 1n });
    expect(pragma(db, 'busy_timeout')).toEqual({ timeout: 5000n });
  });

  it('reads integers as bigint so large amounts stay exact', () => {
    const { db } = openTestDatabase();

    expect(db.prepare('SELECT 9223372036854775807 AS micros').get()).toEqual({
      micros: 9_223_372_036_854_775_807n,
    });
  });

  it('enforces foreign keys', () => {
    const { db } = openTestDatabase();
    db.exec(`
      CREATE TABLE parent (id TEXT PRIMARY KEY) STRICT;
      CREATE TABLE child (parent_id TEXT NOT NULL REFERENCES parent (id)) STRICT;
    `);

    expect(() => db.prepare('INSERT INTO child VALUES (?)').run('missing')).toThrow(
      'FOREIGN KEY constraint failed',
    );
  });

  it('lets STRICT tables refuse fractional money', () => {
    const { db } = openTestDatabase();
    db.exec('CREATE TABLE entry (micros INTEGER NOT NULL) STRICT');

    expect(() => db.prepare('INSERT INTO entry VALUES (?)').run(1.5)).toThrow(
      'cannot store REAL value in INTEGER column',
    );
  });
});
