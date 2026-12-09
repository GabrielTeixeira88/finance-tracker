/**
 * Why a backup was made: once a day, before the app updated the database's schema, or because
 * the person asked for one.
 */
export const BACKUP_KINDS = ['daily', 'update', 'manual'] as const;
export type BackupKind = (typeof BACKUP_KINDS)[number];

/** A complete copy of the database, kept in the backups folder. */
export interface Backup {
  /** The file's name in the backups folder. */
  fileName: string;
  kind: BackupKind;
  /** When it was made, as an ISO timestamp. */
  createdAt: string;
  /** Its size in bytes. */
  size: number;
}

/** The backups, newest first, and the folder on the server's computer that holds them. */
export interface BackupList {
  folder: string;
  backups: Backup[];
}
