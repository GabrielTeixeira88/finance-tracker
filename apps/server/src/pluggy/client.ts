import { z } from 'zod';

/**
 * The only module that talks to Pluggy (https://pluggy.ai). It answers in the shapes below, so
 * the rest of the app never depends on Pluggy's own. Messages and errors never include what
 * Pluggy sent back, the credentials or the addresses called, so they can be logged safely.
 */

const BASE_URL = 'https://api.pluggy.ai';
/** Pluggy's API keys last 2 hours. One is replaced a little before, so none expires mid-call. */
const API_KEY_LIFETIME_MS = 110 * 60 * 1000;
const TIMEOUT_MS = 30_000;
/** Guards against a cursor that never ends: 200 pages of 500 is far beyond 12 months. */
const MAX_PAGES = 200;

export interface PluggyCredentials {
  clientId: string;
  clientSecret: string;
}

/** A connection to one institution, which Pluggy calls an item. */
export interface PluggyItem {
  id: string;
  /** The institution's name, such as "MeuPluggy" or "Nubank". */
  connectorName: string;
  /** Pluggy's status: UPDATED, UPDATING, OUTDATED, LOGIN_ERROR or WAITING_USER_INPUT. */
  status: string;
  /** Why the last update failed, such as USER_AUTHORIZATION_EXPIRED, when it did. */
  errorCode: string | null;
  lastUpdatedAt: string | null;
  /** When the person's authorization ends and has to be given again, if Pluggy says. */
  consentExpiresAt: string | null;
}

export interface PluggyAccount {
  id: string;
  itemId: string;
  /** Pluggy's BANK accounts and CREDIT cards report amounts with opposite signs. */
  kind: 'bank' | 'credit_card';
  name: string;
  number: string | null;
  /** As Pluggy wrote it, such as "BRL". */
  currency: string;
}

export interface PluggyTransaction {
  /** Kept by Pluggy across syncs, also when a pending transaction is posted. */
  id: string;
  /** Pluggy's ISO 8601 timestamp, in UTC. */
  date: string;
  description: string;
  /**
   * The amount's exact digits, such as "-45.90", as Pluggy signed it for the account's kind. It
   * is in `currency`, so a purchase abroad is not in the account's.
   */
  amount: string;
  /** As Pluggy wrote it, such as "USD", or null when it doesn't say: then it is the account's. */
  currency: string | null;
  /** For one in another currency, what it is in the account's, once Pluggy knows. */
  amountInAccountCurrency: string | null;
  /** Not settled yet: it may still change, such as a purchase on an open card bill. */
  pending: boolean;
  /** Pluggy knows it as a credit card's bill being paid. */
  billPayment: boolean;
}

export type PluggyErrorCode =
  /** The client id or secret is wrong, expired or disabled. */
  | 'pluggy_unauthorized'
  | 'pluggy_not_found'
  | 'pluggy_rate_limited'
  /** Pluggy could not be reached, took too long or failed on its side. */
  | 'pluggy_unavailable'
  /** Pluggy answered something this module does not understand. */
  | 'pluggy_unexpected_response';

export class PluggyError extends Error {
  override name = 'PluggyError';
  readonly code: PluggyErrorCode;

  constructor(code: PluggyErrorCode, message: string) {
    super(message);
    this.code = code;
  }
}

/** Sends one request. The global `fetch` by default; tests pass a fake. */
export type Fetch = (url: string, init: RequestInit) => Promise<Response>;

interface ClientOptions {
  fetch?: Fetch;
  /** The current time in milliseconds, to know when the API key expires. */
  now?: () => number;
  baseUrl?: string;
}

// Pluggy's answers, checked before use. Fields the app does not need are ignored.
const authAnswer = z.object({ apiKey: z.string().min(1) });
const itemAnswer = z.object({
  id: z.string().min(1),
  connector: z.object({ name: z.string() }),
  status: z.string(),
  error: z.object({ code: z.string().nullish() }).nullish(),
  lastUpdatedAt: z.string().nullish(),
  consentExpiresAt: z.string().nullish(),
});
const accountAnswer = z.object({
  id: z.string().min(1),
  itemId: z.string(),
  type: z.string(),
  name: z.string(),
  marketingName: z.string().nullish(),
  number: z.string().nullish(),
  currencyCode: z.string(),
});
const accountPageAnswer = z.object({
  results: z.array(accountAnswer),
  totalPages: z.number().int().nonnegative(),
});
/** An amount's digits, read from the answer's text: see `parseAnswer`. */
const exactAmount = z.string().regex(/^-?\d+(\.\d+)?$/);
const transactionAnswer = z.object({
  id: z.string().min(1),
  date: z.string().min(1),
  description: z.string().nullish(),
  amount: exactAmount,
  currencyCode: z.string().nullish(),
  amountInAccountCurrency: exactAmount.nullish(),
  status: z.string().nullish(),
  operationType: z.string().nullish(),
});
const transactionPageAnswer = z.object({
  results: z.array(transactionAnswer),
  next: z.string().nullish(),
});

/** Keys whose numbers are money, read from their digits instead of as a binary fraction. */
const MONEY_KEYS = new Set(['amount', 'amountInAccountCurrency']);

/**
 * Parses Pluggy's JSON. Pluggy sends amounts as JSON numbers, which `JSON.parse` would turn into
 * binary fractions; the reviver keeps their digits as written instead.
 */
function parseAnswer(text: string): unknown {
  return JSON.parse(text, (key, value, context?: { source?: string }) =>
    typeof value === 'number' && MONEY_KEYS.has(key) ? context?.source : value,
  );
}

export function createPluggyClient(
  credentials: PluggyCredentials,
  { fetch: send = globalThis.fetch, now = Date.now, baseUrl = BASE_URL }: ClientOptions = {},
) {
  let apiKey: { value: string; expiresAt: number } | null = null;

  /** Calls Pluggy and answers its JSON. `what` names the call in error messages. */
  async function request(
    what: string,
    method: 'GET' | 'POST',
    path: string,
    { key, body }: { key?: string; body?: unknown } = {},
  ): Promise<unknown> {
    let response: Response;
    try {
      response = await send(`${baseUrl}${path}`, {
        method,
        headers: {
          accept: 'application/json',
          ...(body === undefined ? {} : { 'content-type': 'application/json' }),
          ...(key === undefined ? {} : { 'x-api-key': key }),
        },
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
    } catch {
      throw new PluggyError('pluggy_unavailable', `Could not reach Pluggy for ${what}`);
    }
    if (!response.ok) {
      // The body is left unread: it could echo what was sent.
      await response.body?.cancel();
      throw statusError(response.status, what);
    }
    try {
      return parseAnswer(await response.text());
    } catch {
      throw new PluggyError('pluggy_unexpected_response', `Pluggy sent unreadable ${what}`);
    }
  }

  async function currentKey(): Promise<string> {
    if (apiKey && now() < apiKey.expiresAt) return apiKey.value;
    apiKey = null;
    const answer = await request('authentication', 'POST', '/auth', { body: credentials });
    const { apiKey: value } = check(authAnswer, answer, 'authentication');
    apiKey = { value, expiresAt: now() + API_KEY_LIFETIME_MS };
    return value;
  }

  /** A GET with the API key. A key refused early is replaced once. */
  async function get(what: string, path: string): Promise<unknown> {
    try {
      return await request(what, 'GET', path, { key: await currentKey() });
    } catch (error) {
      if (!(error instanceof PluggyError && error.code === 'pluggy_unauthorized' && apiKey)) {
        throw error;
      }
      apiKey = null;
      return request(what, 'GET', path, { key: await currentKey() });
    }
  }

  return {
    async getItem(itemId: string): Promise<PluggyItem> {
      const item = check(
        itemAnswer,
        await get('the connection', `/items/${id(itemId)}`),
        'the connection',
      );
      return {
        id: item.id,
        connectorName: item.connector.name,
        status: item.status,
        errorCode: item.error?.code ?? null,
        lastUpdatedAt: item.lastUpdatedAt ?? null,
        consentExpiresAt: item.consentExpiresAt ?? null,
      };
    },

    async listAccounts(itemId: string): Promise<PluggyAccount[]> {
      const accounts: PluggyAccount[] = [];
      for (let page = 1; page <= MAX_PAGES; page++) {
        const query = new URLSearchParams({ itemId, pageSize: '500', page: String(page) });
        const answer = check(
          accountPageAnswer,
          await get('accounts', `/accounts?${query}`),
          'accounts',
        );
        for (const account of answer.results) {
          accounts.push({
            id: account.id,
            itemId: account.itemId,
            kind: account.type === 'CREDIT' ? 'credit_card' : 'bank',
            name: account.marketingName || account.name,
            number: account.number ?? null,
            currency: account.currencyCode,
          });
        }
        if (page >= answer.totalPages) return accounts;
      }
      throw new PluggyError('pluggy_unexpected_response', 'Pluggy sent too many pages of accounts');
    },

    /** The account's transactions dated from `from` to `to`, both calendar days, inclusive. */
    async listTransactions(
      accountId: string,
      { from, to }: { from: string; to: string },
    ): Promise<PluggyTransaction[]> {
      const transactions: PluggyTransaction[] = [];
      let after: string | null = null;
      for (let page = 1; page <= MAX_PAGES; page++) {
        const query = new URLSearchParams({ accountId, dateFrom: from, dateTo: to });
        if (after) query.set('after', after);
        const answer = check(
          transactionPageAnswer,
          await get('transactions', `/v2/transactions?${query}`),
          'transactions',
        );
        for (const transaction of answer.results) {
          transactions.push({
            id: transaction.id,
            date: transaction.date,
            description: transaction.description ?? '',
            amount: transaction.amount,
            currency: transaction.currencyCode ?? null,
            amountInAccountCurrency: transaction.amountInAccountCurrency ?? null,
            pending: transaction.status === 'PENDING',
            billPayment: transaction.operationType === 'PAGAMENTO_FATURA',
          });
        }
        // The next page is given as a query string; only its cursor is sent back.
        after = answer.next ? new URLSearchParams(answer.next).get('after') : null;
        if (!after) return transactions;
      }
      throw new PluggyError(
        'pluggy_unexpected_response',
        'Pluggy sent too many pages of transactions',
      );
    },
  };
}

export type PluggyClient = ReturnType<typeof createPluggyClient>;

const id = (value: string) => encodeURIComponent(value);

function check<T>(schema: z.ZodType<T>, answer: unknown, what: string): T {
  const result = schema.safeParse(answer);
  if (!result.success) {
    // Zod's issues can quote values, so only the field paths are kept.
    const paths = [...new Set(result.error.issues.map((issue) => issue.path.join('.')))];
    throw new PluggyError(
      'pluggy_unexpected_response',
      `Pluggy sent ${what} in an unexpected shape (${paths.slice(0, 5).join(', ')})`,
    );
  }
  return result.data;
}

function statusError(status: number, what: string): PluggyError {
  if (status === 401 || status === 403) {
    return new PluggyError('pluggy_unauthorized', `Pluggy refused the credentials for ${what}`);
  }
  if (status === 404) return new PluggyError('pluggy_not_found', `Pluggy found no ${what}`);
  if (status === 429) {
    return new PluggyError('pluggy_rate_limited', `Pluggy asked to wait before more ${what}`);
  }
  if (status >= 500) {
    return new PluggyError(
      'pluggy_unavailable',
      `Pluggy failed on its side for ${what} (${status})`,
    );
  }
  return new PluggyError('pluggy_unexpected_response', `Pluggy answered ${status} for ${what}`);
}
