import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it, onTestFinished } from 'vitest';
import { makeTempDir } from '../test-support.ts';
import { DATABASE_FILE, openAppDatabase } from './setup.ts';

function open(dataDir: string, migrationsDir?: string) {
  const result = openAppDatabase(dataDir, migrationsDir);
  onTestFinished(() => result.db.close());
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
});
