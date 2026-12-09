import { readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { describe, expect, it, onTestFinished } from 'vitest';
import { schemaVersion } from '../db/migrate.ts';
import { makeTempDir, openMigratedTestDatabase } from '../test-support.ts';
import { BACKUPS_FOLDER, createBackup, listBackups } from './backups.ts';

const NOON = new Date('2026-12-09T15:00:00.000Z');
const hoursLater = (hours: number) => new Date(NOON.getTime() + hours * 60 * 60 * 1000);

/** A database with one account, and an empty data folder for its backups. */
function setUp() {
  const { db } = openMigratedTestDatabase();
  db.prepare(
    "INSERT INTO account (id, name, type, currency, created_at, updated_at) VALUES ('a1', 'Nubank', 'checking', 'BRL', '2026-12-01T00:00:00Z', '2026-12-01T00:00:00Z')",
  ).run();
  return { db, dataDir: makeTempDir() };
}

/** Opens a backup to look inside, closed when the test ends. */
function openBackup(dataDir: string, fileName: string) {
  const copy = new DatabaseSync(join(dataDir, BACKUPS_FOLDER, fileName), { readOnly: true });
  onTestFinished(() => copy.close());
  return copy;
}

const accountNames = (db: DatabaseSync) =>
  db
    .prepare('SELECT name FROM account ORDER BY name')
    .all()
    .map((row) => row.name);

describe('createBackup', () => {
  it('copies the database as it is now into the backups folder', () => {
    const { db, dataDir } = setUp();

    const backup = createBackup(db, dataDir, 'manual', NOON);
    db.prepare(
      "INSERT INTO account (id, name, type, currency, created_at, updated_at) VALUES ('a2', 'Carteira', 'cash', 'BRL', '2026-12-09T16:00:00Z', '2026-12-09T16:00:00Z')",
    ).run();

    expect(backup).toEqual({
      fileName: 'finance-tracker-2026-12-09T15-00-00-000Z-manual.db',
      kind: 'manual',
      createdAt: '2026-12-09T15:00:00.000Z',
      size: expect.any(Number),
    });
    const copy = openBackup(dataDir, backup.fileName);
    expect(accountNames(copy)).toEqual(['Nubank']);
    expect(schemaVersion(copy)).toBe(schemaVersion(db));
    expect(readdirSync(join(dataDir, BACKUPS_FOLDER))).toEqual([backup.fileName]);
  });

  it('never replaces a backup that is already there', () => {
    const { db, dataDir } = setUp();
    createBackup(db, dataDir, 'manual', NOON);

    expect(() => createBackup(db, dataDir, 'manual', NOON)).toThrow('already exists');
    expect(listBackups(dataDir)).toHaveLength(1);
  });

  it('leaves nothing behind when the copy fails', () => {
    const { db, dataDir } = setUp();
    db.close();

    expect(() => createBackup(db, dataDir, 'manual', NOON)).toThrow();
    expect(readdirSync(join(dataDir, BACKUPS_FOLDER))).toEqual([]);
  });
});

describe('listBackups', () => {
  it('lists the backups newest first, leaving out other files', () => {
    const { db, dataDir } = setUp();
    createBackup(db, dataDir, 'daily', NOON);
    createBackup(db, dataDir, 'update', hoursLater(2));
    createBackup(db, dataDir, 'manual', hoursLater(1));
    writeFileSync(join(dataDir, BACKUPS_FOLDER, 'notes.txt'), 'mine');
    writeFileSync(join(dataDir, BACKUPS_FOLDER, 'finance-tracker-copy.db'), '');

    expect(listBackups(dataDir).map(({ kind, createdAt }) => [kind, createdAt])).toEqual([
      ['update', '2026-12-09T17:00:00.000Z'],
      ['manual', '2026-12-09T16:00:00.000Z'],
      ['daily', '2026-12-09T15:00:00.000Z'],
    ]);
  });

  it('has nothing before the first backup', () => {
    expect(listBackups(makeTempDir())).toEqual([]);
  });
});
