import { describe, expect, it, onTestFinished } from 'vitest';
import { openWasmDatabase } from './sqlite.ts';

async function open() {
  const db = await openWasmDatabase();
  onTestFinished(() => {
    if (db.isOpen) db.close();
  });
  db.exec(`
    CREATE TABLE account (id TEXT PRIMARY KEY, name TEXT NOT NULL UNIQUE) STRICT;
    CREATE TABLE entry (
      account_id TEXT NOT NULL REFERENCES account (id),
      micros INTEGER NOT NULL,
      note TEXT
    ) STRICT;
  `);
  return db;
}

describe('WasmDatabase', () => {
  it('reads integers as bigint, keeping amounts beyond a double exact', async () => {
    const db = await open();
    db.prepare("INSERT INTO account VALUES ('a', 'Nubank')").run();
    // 9007199254740993 is 2^53 + 1, which a JavaScript number cannot hold.
    db.prepare("INSERT INTO entry VALUES ('a', ?, 'x')").run(9_007_199_254_740_993n);

    expect(db.prepare('SELECT micros, note, 1.5 AS ratio, NULL AS empty FROM entry').get()).toEqual(
      { micros: 9_007_199_254_740_993n, note: 'x', ratio: 1.5, empty: null },
    );
  });

  it('binds positional and bare named parameters', async () => {
    const db = await open();
    db.prepare('INSERT INTO account VALUES (?, ?)').run('a', 'Nubank');
    db.prepare('INSERT INTO account VALUES (?, ?)').run('b', 'Carteira');

    expect(db.prepare('SELECT name FROM account WHERE id = :id').all({ id: 'b' })).toEqual([
      { name: 'Carteira' },
    ]);
    expect(db.prepare('SELECT name FROM account WHERE id = $id').get({ id: 'a' })).toEqual({
      name: 'Nubank',
    });
    expect(() => db.prepare('SELECT :id').get({ other: 'a' })).toThrow('Unknown named parameter');
  });

  it('adds functions that queries can call', async () => {
    const db = await open();
    db.function('shout', { deterministic: true }, (text) => String(text).toUpperCase());

    expect(db.prepare("SELECT shout('pão') AS text").get()).toEqual({ text: 'PÃO' });
  });

  it('answers no row, and how many rows a write changed', async () => {
    const db = await open();
    db.prepare("INSERT INTO account VALUES ('a', 'Nubank')").run();

    expect(db.prepare("SELECT * FROM account WHERE id = 'z'").get()).toBeUndefined();
    expect(db.prepare("UPDATE account SET name = 'Nu' WHERE id = 'a'").run().changes).toBe(1);
  });

  it('gives unique and foreign key failures the extended codes node:sqlite gives', async () => {
    const db = await open();
    db.prepare("INSERT INTO account VALUES ('a', 'Nubank')").run();

    expect(() => db.prepare("INSERT INTO account VALUES ('b', 'Nubank')").run()).toThrow(
      expect.objectContaining({ errcode: 2067 }),
    );
    expect(() => db.prepare("INSERT INTO entry VALUES ('nobody', 1, NULL)").run()).toThrow(
      expect.objectContaining({ errcode: 787 }),
    );
  });

  it('says whether a transaction is open', async () => {
    const db = await open();

    db.exec('BEGIN IMMEDIATE');
    expect(db.isTransaction).toBe(true);
    db.exec('ROLLBACK');
    expect(db.isTransaction).toBe(false);
    db.close();
    expect(db.isOpen).toBe(false);
    expect(db.isTransaction).toBe(false);
  });
});
