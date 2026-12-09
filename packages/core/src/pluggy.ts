import { z } from 'zod';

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

export type CreateConnectionInput = z.input<typeof createConnectionInput>;
export type LinkAccountInput = z.input<typeof linkAccountInput>;
