import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { DatabaseSync } from 'node:sqlite';
import { describe, expect, it } from 'vitest';
import { makeTempDir, openTestDatabase } from '../test-support.ts';
import { type Migration, migrate, parseMigrations, schemaVersion } from './migrate.ts';
import { loadMigrations } from './migration-files.ts';

const createNotes: Migration = {
  version: 1,
  name: 'create_notes',
  sql: 'CREATE TABLE note (text TEXT NOT NULL) STRICT;',
};
const createTags: Migration = {
  version: 2,
  name: 'create_tags',
  sql: 'CREATE TABLE tag (name TEXT NOT NULL) STRICT;',
};

function tables(db: DatabaseSync) {
  return db
    .prepare("SELECT name FROM sqlite_schema WHERE type = 'table' ORDER BY name")
    .all()
    .map((row) => row.name);
}

function migrationsFolder(files: Record<string, string>) {
  const dir = makeTempDir();
  for (const [name, sql] of Object.entries(files)) {
    writeFileSync(join(dir, name), sql);
  }
  return dir;
}

describe('loadMigrations', () => {
  it('reads .sql files in number order and ignores other files', () => {
    const dir = migrationsFolder({
      '0002_create_tags.sql': createTags.sql,
      '0001_create_notes.sql': createNotes.sql,
      'README.md': '# notes',
    });

    expect(loadMigrations(dir)).toEqual([createNotes, createTags]);
  });

  it.each(['1_create_notes.sql', '0001-create-notes.sql', '0001_CreateNotes.sql'])(
    'rejects the file name %s',
    (name) => {
      expect(() => loadMigrations(migrationsFolder({ [name]: '' }))).toThrow(
        'Migration file names look like',
      );
    },
  );

  it('rejects gaps in the numbering', () => {
    const dir = migrationsFolder({ '0001_a.sql': '', '0003_c.sql': '' });

    expect(() => loadMigrations(dir)).toThrow('0003_c.sql should be 2');
  });

  it('rejects two migrations with the same number', () => {
    const dir = migrationsFolder({ '0001_a.sql': '', '0001_b.sql': '' });

    expect(() => loadMigrations(dir)).toThrow('0001_b.sql should be 2');
  });
});

describe('parseMigrations', () => {
  it('orders files given without a folder, as the online demo gives them', () => {
    const files = [
      { fileName: '0002_create_tags.sql', sql: createTags.sql },
      { fileName: '0001_create_notes.sql', sql: createNotes.sql },
    ];

    expect(parseMigrations(files)).toEqual([createNotes, createTags]);
  });
});

describe('migrate', () => {
  it('applies every migration to a new database', () => {
    const { db } = openTestDatabase();

    expect(migrate(db, [createNotes, createTags])).toEqual({ from: 0, to: 2 });
    expect(tables(db)).toEqual(['note', 'tag']);
    expect(schemaVersion(db)).toBe(2);
  });

  it('does nothing when the database is up to date', () => {
    const { db } = openTestDatabase();
    migrate(db, [createNotes, createTags]);

    expect(migrate(db, [createNotes, createTags])).toEqual({ from: 2, to: 2 });
  });

  it('applies only the new migrations and keeps existing data', () => {
    const { db } = openTestDatabase();
    migrate(db, [createNotes]);
    db.prepare('INSERT INTO note VALUES (?)').run('kept');

    expect(migrate(db, [createNotes, createTags])).toEqual({ from: 1, to: 2 });
    expect(db.prepare('SELECT text FROM note').all()).toEqual([{ text: 'kept' }]);
  });

  it('leaves the database unchanged when a migration fails', () => {
    const { db } = openTestDatabase();
    migrate(db, [createNotes]);
    const broken: Migration = {
      version: 2,
      name: 'broken',
      sql: 'CREATE TABLE tag (name TEXT) STRICT; INSERT INTO missing VALUES (1);',
    };

    expect(() => migrate(db, [createNotes, broken])).toThrow('no such table: missing');
    expect(tables(db)).toEqual(['note']);
    expect(schemaVersion(db)).toBe(1);
  });

  it('refuses a database created by a newer version of the app', () => {
    const { db } = openTestDatabase();
    db.exec('PRAGMA user_version = 5');

    expect(() => migrate(db, [createNotes, createTags])).toThrow(
      'The database is at schema version 5, but this version of the app only knows up to 2',
    );
    expect(tables(db)).toEqual([]);
  });
});
