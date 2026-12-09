import type { Backup, BackupList } from '@finance-tracker/core';
import { Hono } from 'hono';
import { AppError } from '../errors.ts';

/** Where the backups are kept, and how to list and make them. backups.ts has the real one. */
export interface BackupStore {
  folder: string;
  list: () => Backup[];
  /** Makes a backup marked manual. */
  create: () => Backup;
}

/** The store, or a 503 when this server keeps no backups, such as the online demo. */
function requireStore(store: BackupStore | null): BackupStore {
  if (store === null) {
    throw new AppError(503, 'backups_unavailable', 'This server keeps no backups');
  }
  return store;
}

/** Lists the backups and makes one on request. */
export function backupRoutes(store: BackupStore | null) {
  return new Hono()
    .get('/', (c) => {
      const { folder, list } = requireStore(store);
      const answer: BackupList = { folder, backups: list() };
      return c.json(answer);
    })
    .post('/', (c) => {
      const { create } = requireStore(store);
      try {
        return c.json(create(), 201);
      } catch (error) {
        // Such as a full disk. The log has the details, which name no financial data.
        console.error(error);
        throw new AppError(500, 'backup_failed', 'The backup could not be made');
      }
    });
}
