import { z } from 'zod';
import type { MoneyJSON } from './money.ts';

/** The bank file formats the import reads. Each is recognised from the file's contents. */
export const IMPORT_FORMATS = ['ofx'] as const;

/** The largest bank file the import reads: 2 MB. */
export const MAX_IMPORT_FILE_BYTES = 2 * 1024 * 1024;

/** A bank file for one account, as the text the browser read from it. */
export const importFileInput = z.strictObject({
  accountId: z.string().min(1),
  fileName: z.string().trim().min(1).max(255),
  // Each byte of a file becomes at most one character of text, whatever its encoding.
  content: z.string().min(1).max(MAX_IMPORT_FILE_BYTES),
});

/** A row to import, chosen by its index in the preview. */
export const importRowChoice = z.strictObject({
  index: z.number().int().nonnegative(),
  /**
   * Makes the row a transfer with this other account instead of income or an expense, such as
   * a credit card bill paid from a checking account.
   */
  transferAccountId: z.string().min(1).optional(),
});

/** The same file again, with the rows the person chose to import. */
export const createImportInput = importFileInput
  .extend({ rows: z.array(importRowChoice).min(1) })
  .refine((input) => new Set(input.rows.map((row) => row.index)).size === input.rows.length, {
    path: ['rows'],
    message: 'Expected each row at most once',
  });

/**
 * What importing a row would do:
 * - `new`: it is not in the account yet.
 * - `duplicate`: a transaction already has its bank id, so it cannot be imported again.
 * - `changed`: a transaction already has its bank id, but another amount, such as a purchase
 *   imported while it was pending. Importing the row updates that transaction's amount.
 * - `possible_duplicate`: a transaction has the same amount on the same day, or a few days apart
 *   when it came from elsewhere; the person decides.
 */
export const IMPORT_ROW_STATUSES = ['new', 'changed', 'duplicate', 'possible_duplicate'] as const;

/** The transaction of the account that a row matches. */
export interface ImportMatch {
  id: string;
  /** Its day, which can differ from the row's: each source can date it differently. */
  date: string;
  /** Its amount now, which differs from the row's when that one is `changed`. */
  amount: MoneyJSON;
}

export interface ImportPreviewRow {
  /** The row's position among the rows read, from 0. Importing refers to rows by it. */
  index: number;
  /** Such as "2026-12-07". */
  date: string;
  /** Signed: positive came in, negative went out. */
  amount: MoneyJSON;
  description: string;
  /** The bank's own id for it, when the file has one. */
  externalId: string | null;
  /** Still pending at the bank, so its amount may change. Rows from a file never are. */
  pending: boolean;
  /**
   * It looks like a credit card's bill being paid, which is a transfer between two accounts: as
   * income or an expense it would be counted on top of the card's purchases.
   */
  billPayment: boolean;
  status: ImportRowStatus;
  /** The existing transaction it matches, for a duplicate or a possible duplicate. */
  match: ImportMatch | null;
}

export interface ImportPreview {
  format: ImportSource;
  rows: ImportPreviewRow[];
  /** Rows left out because their amount was zero. */
  skipped: number;
  /** Rows left out because they are in another currency and the source didn't convert them. */
  unconverted: number;
}

/** A bank file, or a sync with Pluggy, imported into an account. */
export interface Import {
  id: string;
  accountId: string;
  format: ImportSource;
  /** The file's name, or for a sync, the name of the Pluggy account. */
  fileName: string;
  createdAt: string;
  /** How many rows it imported. A row made a transfer counts once, though it has two legs. */
  rowCount: number;
  /** How many transactions already in the account it gave the bank's new amount. */
  updatedCount: number;
  /** How many of the transactions it created got their category from a rule. */
  categorizedCount: number;
  /** How many of them are income or expenses still without a category. */
  uncategorizedCount: number;
}

export type ImportFormat = (typeof IMPORT_FORMATS)[number];
/** Where an import's rows came from: a bank file's format, or a sync with Pluggy. */
export type ImportSource = ImportFormat | 'pluggy';
export type ImportRowStatus = (typeof IMPORT_ROW_STATUSES)[number];
export type ImportFileInput = z.input<typeof importFileInput>;
export type CreateImportInput = z.input<typeof createImportInput>;
export type NewImport = z.output<typeof createImportInput>;
