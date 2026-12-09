import { readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { describe, expect, it, onTestFinished, vi } from 'vitest';
import { schemaVersion } from '../db/migrate.ts';
import { makeTempDir, openMigratedTestDatabase } from '../test-support.ts';
import {
  BACKUPS_FOLDER,
  backUpIfDue,
  createBackup,
  keepDailyBackups,
  listBackups,
  pruneDailyBackups,
} from './backups.ts';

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

describe('pruneDailyBackups', () => {
  it('keeps the newest daily backups and every other kind', () => {
    const { db, dataDir } = setUp();
    for (let day = 0; day < 4; day++) createBackup(db, dataDir, 'daily', hoursLater(24 * day));
    createBackup(db, dataDir, 'manual', hoursLater(-48));
    createBackup(db, dataDir, 'update', hoursLater(-24));

    const deleted = pruneDailyBackups(dataDir, 2);

    expect(deleted).toEqual([
      'finance-tracker-2026-12-10T15-00-00-000Z-daily.db',
      'finance-tracker-2026-12-09T15-00-00-000Z-daily.db',
    ]);
    expect(listBackups(dataDir).map(({ kind, createdAt }) => [kind, createdAt])).toEqual([
      ['daily', '2026-12-12T15:00:00.000Z'],
      ['daily', '2026-12-11T15:00:00.000Z'],
      ['update', '2026-12-08T15:00:00.000Z'],
      ['manual', '2026-12-07T15:00:00.000Z'],
    ]);
  });
});

describe('backUpIfDue', () => {
  it('makes the first backup', () => {
    const { db, dataDir } = setUp();

    expect(backUpIfDue(db, dataDir, NOON)?.kind).toBe('daily');
  });

  it('waits a day after any backup', () => {
    const { db, dataDir } = setUp();
    createBackup(db, dataDir, 'manual', NOON);

    expect(backUpIfDue(db, dataDir, hoursLater(23))).toBeNull();
    expect(backUpIfDue(db, dataDir, hoursLater(24))?.createdAt).toBe('2026-12-10T15:00:00.000Z');
  });

  it('deletes the daily backups beyond those kept', () => {
    const { db, dataDir } = setUp();
    for (let day = 0; day < 31; day++) backUpIfDue(db, dataDir, hoursLater(24 * day));

    const kept = listBackups(dataDir);

    expect(kept).toHaveLength(30);
    expect(kept.at(-1)?.createdAt).toBe('2026-12-10T15:00:00.000Z');
  });
});

describe('keepDailyBackups', () => {
  /** Runs the daily backups with the clock at NOON, as `log` sees them. */
  function start(db: DatabaseSync, dataDir: string) {
    vi.useFakeTimers({ now: NOON });
    onTestFinished(() => {
      vi.useRealTimers();
    });
    const log = { log: vi.fn(), error: vi.fn() };
    onTestFinished(keepDailyBackups(db, dataDir, log));
    return log;
  }

  it('backs up at once, then again a day later while the server runs', () => {
    const { db, dataDir } = setUp();
    const log = start(db, dataDir);
    expect(log.log).toHaveBeenCalledWith(
      'Backup: finance-tracker-2026-12-09T15-00-00-000Z-daily.db',
    );

    vi.advanceTimersByTime(23 * 60 * 60 * 1000);
    expect(listBackups(dataDir)).toHaveLength(1);

    vi.advanceTimersByTime(60 * 60 * 1000);
    expect(listBackups(dataDir).map((backup) => backup.createdAt)).toEqual([
      '2026-12-10T15:00:00.000Z',
      '2026-12-09T15:00:00.000Z',
    ]);
  });

  it('logs a failed backup and keeps going', () => {
    const { db, dataDir } = setUp();
    db.close();

    const log = start(db, dataDir);

    expect(log.error).toHaveBeenCalledWith('Backup failed: database is not open');
    expect(log.log).not.toHaveBeenCalled();
  });
});
