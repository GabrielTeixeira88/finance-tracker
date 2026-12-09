import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { describe, expect, it, onTestFinished } from 'vitest';
import { BACKUPS_FOLDER, listBackups } from '../backup/backups.ts';
import { makeTempDir } from '../test-support.ts';
import { DATABASE_FILE, openAppDatabase } from './setup.ts';

function open(dataDir: string, migrationsDir?: string, now?: Date) {
  const result = openAppDatabase(dataDir, migrationsDir, now);
  onTestFinished(() => {
    if (result.db.isOpen) result.db.close();
  });
  return result;
}

describe('openAppDatabase', () => {
  it('creates the data folder and the database file', () => {
    const dataDir = join(makeTempDir(), 'nested', 'finance-tracker');

    open(dataDir);

    expect(existsSync(join(dataDir, DATABASE_FILE))).toBe(true);
  });

  it('runs the app migrations without errors', () => {
    const { schemaVersion } = open(makeTempDir());

    expect(schemaVersion).toBeGreaterThanOrEqual(0);
  });

  it('brings the schema up to date', () => {
    const migrationsDir = makeTempDir();
    writeFileSync(
      join(migrationsDir, '0001_create_notes.sql'),
      'CREATE TABLE note (t TEXT) STRICT;',
    );

    const { db, schemaVersion } = open(makeTempDir(), migrationsDir);

    expect(schemaVersion).toBe(1);
    expect(db.prepare('SELECT count(*) AS count FROM note').get()).toEqual({ count: 0n });
  });

  it('closes the database when a migration fails', () => {
    const dataDir = makeTempDir();
    const migrationsDir = join(makeTempDir(), 'migrations');
    mkdirSync(migrationsDir);
    writeFileSync(join(migrationsDir, '0001_broken.sql'), 'NOT SQL;');

    expect(() => openAppDatabase(dataDir, migrationsDir)).toThrow('syntax error');
    // The temp folder cleanup would fail on Windows if the file were still open.
  });

  it('backs up an existing database before bringing its schema up to date', () => {
    const dataDir = makeTempDir();
    const migrationsDir = makeTempDir();
    writeFileSync(
      join(migrationsDir, '0001_create_notes.sql'),
      'CREATE TABLE note (t TEXT) STRICT;',
    );
    open(dataDir, migrationsDir).db.close();
    writeFileSync(join(migrationsDir, '0002_add_note_day.sql'), 'ALTER TABLE note ADD day TEXT;');

    const { backup, schemaVersion } = open(
      dataDir,
      migrationsDir,
      new Date('2026-12-09T15:00:00Z'),
    );

    expect(schemaVersion).toBe(2);
    expect(backup).toMatchObject({ kind: 'update', createdAt: '2026-12-09T15:00:00.000Z' });
    expect(listBackups(dataDir).map((item) => item.fileName)).toEqual([backup?.fileName]);
    const copy = new DatabaseSync(join(dataDir, BACKUPS_FOLDER, backup?.fileName ?? ''));
    expect(copy.prepare('PRAGMA user_version').get()).toEqual({ user_version: 1 });
    copy.close();
  });

  it('makes no backup of a new database or of one already up to date', () => {
    const dataDir = makeTempDir();

    expect(open(dataDir).backup).toBeNull();
    expect(open(dataDir).backup).toBeNull();
    expect(listBackups(dataDir)).toEqual([]);
  });
});
