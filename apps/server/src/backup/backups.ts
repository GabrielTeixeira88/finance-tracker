import {
  closeSync,
  existsSync,
  fsyncSync,
  mkdirSync,
  openSync,
  readdirSync,
  renameSync,
  rmSync,
  statSync,
} from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { schemaVersion } from '../db/migrate.ts';

/** The folder, inside the data folder, that holds the backups. */
export const BACKUPS_FOLDER = 'backups';

/**
 * Why a backup was made: once a day, before the app updates the database's schema, or because
 * the person asked for one.
 */
export type BackupKind = 'daily' | 'update' | 'manual';

export interface Backup {
  /** The file's name in the backups folder. */
  fileName: string;
  kind: BackupKind;
  /** When it was made, as an ISO timestamp. */
  createdAt: string;
  /** Its size in bytes. */
  size: number;
}

/** finance-tracker-2026-12-09T15-30-05-123Z-daily.db: the time in UTC, then the kind. */
const FILE_NAME =
  /^finance-tracker-(\d{4}-\d{2}-\d{2})T(\d{2})-(\d{2})-(\d{2})-(\d{3})Z-(daily|update|manual)\.db$/;

function fileName(at: Date, kind: BackupKind): string {
  return `finance-tracker-${at.toISOString().replaceAll(/[:.]/g, '-')}-${kind}.db`;
}

function parseFileName(name: string): { createdAt: string; kind: BackupKind } | null {
  const match = FILE_NAME.exec(name);
  if (!match) return null;
  const [, day, hours, minutes, seconds, millis, kind] = match;
  return {
    createdAt: `${day}T${hours}:${minutes}:${seconds}.${millis}Z`,
    kind: kind as BackupKind,
  };
}

/** The backups in the data folder, newest first. Other files in the folder are left out. */
export function listBackups(dataDir: string): Backup[] {
  const dir = join(dataDir, BACKUPS_FOLDER);
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .flatMap((name) => {
      const parsed = parseFileName(name);
      return parsed ? [{ fileName: name, ...parsed, size: statSync(join(dir, name)).size }] : [];
    })
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

/**
 * Copies the database into the backups folder as it is now, and returns the copy.
 *
 * SQLite writes the copy (`VACUUM INTO`) from one consistent read, so changes made meanwhile are
 * either all in it or all left out. The copy is written under a temporary name, flushed to disk
 * and checked before it gets its real name, so a file with a backup's name is always complete.
 */
export function createBackup(
  db: DatabaseSync,
  dataDir: string,
  kind: BackupKind,
  now = new Date(),
): Backup {
  const dir = join(dataDir, BACKUPS_FOLDER);
  mkdirSync(dir, { recursive: true });
  const name = fileName(now, kind);
  const file = join(dir, name);
  if (existsSync(file)) throw new Error(`A backup named ${name} already exists`);

  const partial = `${file}.partial`;
  try {
    db.prepare('VACUUM INTO ?').run(partial);
    flush(partial);
    checkCopy(partial, schemaVersion(db));
    renameSync(partial, file);
  } catch (error) {
    rmSync(partial, { force: true });
    throw error;
  }
  return { fileName: name, kind, createdAt: now.toISOString(), size: statSync(file).size };
}

/** Waits until the file's contents are on the disk, not only in the system's cache. */
function flush(file: string) {
  const fd = openSync(file, 'r+');
  try {
    fsyncSync(fd);
  } finally {
    closeSync(fd);
  }
}

/** Opens the copy read-only and fails unless SQLite finds it sound and at the same version. */
function checkCopy(file: string, version: number) {
  const copy = new DatabaseSync(file, { readOnly: true, readBigInts: true });
  try {
    const rows = copy.prepare('PRAGMA quick_check').all();
    if (rows.length !== 1 || rows[0]?.quick_check !== 'ok') {
      throw new Error('The backup copy failed its integrity check');
    }
    if (schemaVersion(copy) !== version) {
      throw new Error('The backup copy is not at the database schema version');
    }
  } finally {
    copy.close();
  }
}
