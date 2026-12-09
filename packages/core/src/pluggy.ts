import { z } from 'zod';
import { isoDate } from './inputs.ts';

/** Whether the server has Pluggy credentials. The browser never sees the credentials. */
export interface PluggyStatus {
  configured: boolean;
}

/** Adds a connection by the item id that Pluggy's dashboard shows for it. */
export const createConnectionInput = z.strictObject({
  itemId: z.string().trim().min(1).max(255),
});

/** Links a Pluggy account to an account of the app, or unlinks it with `null`. */
export const linkAccountInput = z.strictObject({
  accountId: z.string().min(1).nullable(),
});

/** Which account of the app a Pluggy account syncs into. */
export interface PluggyAccountLink {
  pluggyAccountId: string;
  accountId: string;
}

/** A connection to one institution through Pluggy, as the app keeps it. */
export interface PluggyConnection {
  id: string;
  itemId: string;
  /** The institution's name when it was added, such as "MeuPluggy". */
  name: string;
  createdAt: string;
  links: PluggyAccountLink[];
}

/** One of a connection's accounts, as Pluggy lists it now. */
export interface PluggyAccountSummary {
  pluggyAccountId: string;
  name: string;
  number: string | null;
  kind: 'bank' | 'credit_card';
  currency: string;
  /** The account of the app it syncs into, if it is linked. */
  accountId: string | null;
}

/** A connection with what Pluggy says of it now. */
export interface PluggyConnectionDetails extends PluggyConnection {
  /** Pluggy's status: UPDATED, UPDATING, OUTDATED, LOGIN_ERROR or WAITING_USER_INPUT. */
  status: string;
  /** Why Pluggy's last update failed, such as USER_AUTHORIZATION_EXPIRED, when it did. */
  errorCode: string | null;
  lastUpdatedAt: string | null;
  /** When the authorization given to Pluggy ends and has to be renewed, if known. */
  consentExpiresAt: string | null;
  accounts: PluggyAccountSummary[];
}

/** The most days one sync covers: a year, which is about as far back as Pluggy keeps. */
export const MAX_SYNC_DAYS = 366;

const DAY_MS = 86_400_000;

/** Days from `from` to `to`, both included. */
const countDays = (from: string, to: string) => (Date.parse(to) - Date.parse(from)) / DAY_MS + 1;

const syncRange = z.strictObject({
  /** The account to sync into. It must be linked to a Pluggy account. */
  accountId: z.string().min(1),
  from: isoDate,
  to: isoDate,
});

function checkRange<T extends z.ZodType<{ from: string; to: string }>>(schema: T) {
  return schema
    .refine((range) => range.from <= range.to, {
      path: ['to'],
      message: 'Expected a day on or after "from"',
    })
    .refine((range) => countDays(range.from, range.to) <= MAX_SYNC_DAYS, {
      path: ['to'],
      message: `Expected at most ${MAX_SYNC_DAYS} days`,
    });
}

/** The days of a linked account's transactions to sync, both included, by their day in Brazil. */
export const syncPreviewInput = checkRange(syncRange);

/** A transaction to import, chosen by Pluggy's id for it, since its position can change. */
export const syncRowChoice = z.strictObject({
  externalId: z.string().min(1).max(255),
  /** Makes the row a transfer with this other account, as when importing a file. */
  transferAccountId: z.string().min(1).optional(),
});

const eachRowOnce = ({ rows }: { rows: { externalId: string }[] }) =>
  new Set(rows.map((row) => row.externalId)).size === rows.length;

/** The same days again, with the transactions the person chose to import. */
export const createSyncInput = checkRange(
  syncRange.extend({ rows: z.array(syncRowChoice).min(1) }),
).refine(eachRowOnce, { path: ['rows'], message: 'Expected each row at most once' });

export type CreateConnectionInput = z.input<typeof createConnectionInput>;
export type LinkAccountInput = z.input<typeof linkAccountInput>;
export type SyncPreviewInput = z.input<typeof syncPreviewInput>;
export type CreateSyncInput = z.input<typeof createSyncInput>;
export type NewSync = z.output<typeof createSyncInput>;
