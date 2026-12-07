import { describe, expect, it } from 'vitest';
import { openTestDatabase } from '../test-support.ts';
import { guardUnique } from './errors.ts';

function setup() {
  const { db } = openTestDatabase();
  db.exec('CREATE TABLE tag (name TEXT NOT NULL UNIQUE) STRICT');
  const insert = (name: string | null) => db.prepare('INSERT INTO tag VALUES (?)').run(name);
  const conflict = () => new Error('That tag already exists');
  return { insert, conflict };
}

describe('guardUnique', () => {
  it('returns the result of a successful write', () => {
    const { insert, conflict } = setup();

    expect(guardUnique(() => insert('food').changes, conflict)).toBe(1n);
  });

  it('replaces a unique-constraint failure with the given error', () => {
    const { insert, conflict } = setup();
    insert('food');

    expect(() => guardUnique(() => insert('food'), conflict)).toThrow('That tag already exists');
  });

  it('lets other failures through unchanged', () => {
    const { insert, conflict } = setup();

    expect(() => guardUnique(() => insert(null), conflict)).toThrow('NOT NULL constraint failed');
  });
});
