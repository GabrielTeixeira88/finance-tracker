import { join } from 'node:path';
import type { DatabaseSync } from 'node:sqlite';
import type { BackupList } from '@finance-tracker/core';
import { Hono } from 'hono';
import { AppError } from '../errors.ts';
import { BACKUPS_FOLDER, createBackup, listBackups } from './backups.ts';

/** The data folder, or a 503 when this server keeps no data folder, such as the online demo. */
function requireDataDir(dataDir: string | null): string {
  if (dataDir === null) {
    throw new AppError(503, 'backups_unavailable', 'This server keeps no backups');
  }
  return dataDir;
}

/** Lists the backups and makes one on request. */
export function backupRoutes(db: DatabaseSync, dataDir: string | null) {
  return new Hono()
    .get('/', (c) => {
      const dir = requireDataDir(dataDir);
      const list: BackupList = { folder: join(dir, BACKUPS_FOLDER), backups: listBackups(dir) };
      return c.json(list);
    })
    .post('/', (c) => {
      const dir = requireDataDir(dataDir);
      try {
        return c.json(createBackup(db, dir, 'manual'), 201);
      } catch (error) {
        // Such as a full disk. The log has the details, which name no financial data.
        console.error(error);
        throw new AppError(500, 'backup_failed', 'The backup could not be made');
      }
    });
}
