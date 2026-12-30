import type {
  Account,
  AccountBalance,
  Activity,
  Asset,
  AssetPrice,
  AssetPriceInput,
  Backup,
  BackupList,
  BalancesQuery,
  CardStatement,
  CashFlowMonth,
  CashFlowQuery,
  CategorizeTransactionsInput,
  Category,
  CategoryChanges,
  CategoryKind,
  CategoryRule,
  CategorySpending,
  CreateAccountInput,
  CreateActivityInput,
  CreateAssetInput,
  CreateCategoryInput,
  CreateCategoryRuleInput,
  CreateConnectionInput,
  CreateFixedBillInput,
  CreateImportInput,
  CreateInstallmentsInput,
  CreateSyncInput,
  CreateTransactionInput,
  CreateTransferInput,
  DailyCashFlow,
  DailyCashFlowQuery,
  DeleteTransactionsInput,
  FixedBill,
  FixedBillInMonth,
  Import,
  ImportFileInput,
  ImportPreview,
  LinkAccountInput,
  ListTransactionsQuery,
  MonthBudget,
  PluggyConnection,
  PluggyConnectionDetails,
  PluggyStatus,
  Portfolio,
  RuleMatches,
  RuleMatchesQuery,
  SelectionResult,
  SpendingQuery,
  SummarizeTransactionsQuery,
  SyncPreviewInput,
  Transaction,
  TransactionPage,
  TransactionSummary,
  Transfer,
  UpdateAccountInput,
  UpdateActivityInput,
  UpdateAssetInput,
  UpdateBudgetInput,
  UpdateCategoryRuleInput,
  UpdateFixedBillInput,
  UpdateTransactionInput,
  UpdateTransferInput,
} from '@finance-tracker/core';

export interface ApiIssue {
  path: string;
  message: string;
}

/** An error answer from the API. `code` never changes, so the app can translate it. */
export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly issues: ApiIssue[];

  constructor(status: number, code: string, message: string, issues: ApiIssue[] = []) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.issues = issues;
  }
}

/** The server could not be reached at all, for example because it is not running. */
export class NetworkError extends Error {
  constructor(options?: ErrorOptions) {
    super('Could not reach the server', options);
    this.name = 'NetworkError';
  }
}

/** Sends one request. The browser's `fetch` by default; tests pass the real API in memory. */
export type Send = (path: string, init: RequestInit) => Promise<Response>;

const browserFetch: Send = (path, init) => fetch(path, init);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

/** Adds the query string for the parameters that are set. */
function withQuery(
  path: string,
  params: Record<string, string | number | boolean | undefined>,
): string {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== false) query.set(key, String(value));
  }
  return query.size > 0 ? `${path}?${query}` : path;
}

function toApiError(status: number, body: unknown): ApiError {
  const error = isRecord(body) ? body.error : undefined;
  if (isRecord(error) && typeof error.code === 'string' && typeof error.message === 'string') {
    const issues = Array.isArray(error.issues) ? (error.issues as ApiIssue[]) : [];
    return new ApiError(status, error.code, error.message, issues);
  }
  return new ApiError(status, 'unexpected_response', `Unexpected ${status} answer`);
}

export function createApi(send: Send = browserFetch) {
  async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
    let response: Response;
    try {
      response = await send(`/api${path}`, {
        method,
        headers: body === undefined ? undefined : { 'content-type': 'application/json' },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
    } catch (cause) {
      throw new NetworkError({ cause });
    }
    const data: unknown = await response.json().catch(() => undefined);
    if (!response.ok) throw toApiError(response.status, data);
    return data as T;
  }

  const id = (value: string) => encodeURIComponent(value);

  return {
    accounts: {
      list: ({ includeArchived = false } = {}) =>
        request<Account[]>('GET', withQuery('/accounts', { includeArchived })),
      get: (accountId: string) => request<Account>('GET', `/accounts/${id(accountId)}`),
      create: (input: CreateAccountInput) => request<Account>('POST', '/accounts', input),
      update: (accountId: string, changes: UpdateAccountInput) =>
        request<Account>('PATCH', `/accounts/${id(accountId)}`, changes),
    },
    cards: {
      /** The bills of each active credit card with its days, as they stand on `date`. */
      list: ({ date }: { date: string }) =>
        request<CardStatement[]>('GET', withQuery('/cards', { date })),
    },
    categories: {
      list: ({
        kind,
        includeArchived = false,
      }: {
        kind?: CategoryKind;
        includeArchived?: boolean;
      } = {}) => request<Category[]>('GET', withQuery('/categories', { kind, includeArchived })),
      get: (categoryId: string) => request<Category>('GET', `/categories/${id(categoryId)}`),
      create: (input: CreateCategoryInput) => request<Category>('POST', '/categories', input),
      update: (categoryId: string, changes: CategoryChanges) =>
        request<Category>('PATCH', `/categories/${id(categoryId)}`, changes),
    },
    /** Rules that categorize the transactions arriving without a category. */
    categoryRules: {
      list: () => request<CategoryRule[]>('GET', '/category-rules'),
      create: (input: CreateCategoryRuleInput) =>
        request<CategoryRule>('POST', '/category-rules', input),
      update: (ruleId: string, changes: UpdateCategoryRuleInput) =>
        request<CategoryRule>('PATCH', `/category-rules/${id(ruleId)}`, changes),
      delete: (ruleId: string) => request<undefined>('DELETE', `/category-rules/${id(ruleId)}`),
      /** What a rule would categorize among the transactions without a category. */
      matches: (query: RuleMatchesQuery) =>
        request<RuleMatches>('GET', withQuery('/category-rules/matches', query)),
    },
    transactions: {
      /** One page, newest first. Pass the previous page's `nextCursor` as `cursor` for the next. */
      list: (query: ListTransactionsQuery = {}) =>
        request<TransactionPage>('GET', withQuery('/transactions', query)),
      /** What every transaction that matches adds up to, however many pages it takes to list. */
      summary: (query: SummarizeTransactionsQuery = {}) =>
        request<TransactionSummary>('GET', withQuery('/transactions/summary', query)),
      get: (transactionId: string) =>
        request<Transaction>('GET', `/transactions/${id(transactionId)}`),
      create: (input: CreateTransactionInput) =>
        request<Transaction>('POST', '/transactions', input),
      /** Saves a purchase paid in parts, as one expense each, and answers them in order. */
      createInstallments: (input: CreateInstallmentsInput) =>
        request<Transaction[]>('POST', '/transactions/installments', input),
      update: (transactionId: string, changes: UpdateTransactionInput) =>
        request<Transaction>('PATCH', `/transactions/${id(transactionId)}`, changes),
      delete: (transactionId: string) =>
        request<undefined>('DELETE', `/transactions/${id(transactionId)}`),
      /** Gives several the same category, all of them or none. */
      categorizeMany: (input: CategorizeTransactionsInput) =>
        request<SelectionResult>('POST', '/transactions/categorize', input),
      /** Deletes several, and the whole transfer for a transfer's leg. */
      deleteMany: (input: DeleteTransactionsInput) =>
        request<SelectionResult>('POST', '/transactions/delete', input),
    },
    /** A transfer is saved, changed and deleted with both of its legs at once. */
    transfers: {
      get: (transferId: string) => request<Transfer>('GET', `/transfers/${id(transferId)}`),
      create: (input: CreateTransferInput) => request<Transfer>('POST', '/transfers', input),
      update: (transferId: string, changes: UpdateTransferInput) =>
        request<Transfer>('PATCH', `/transfers/${id(transferId)}`, changes),
      delete: (transferId: string) => request<undefined>('DELETE', `/transfers/${id(transferId)}`),
    },
    balances: {
      /** Every account's balance at the end of `date`, or across all transactions. */
      list: (query: BalancesQuery = {}) =>
        request<AccountBalance[]>('GET', withQuery('/balances', query)),
    },
    /** What people invest in. */
    assets: {
      list: () => request<Asset[]>('GET', '/assets'),
      create: (input: CreateAssetInput) => request<Asset>('POST', '/assets', input),
      update: (assetId: string, changes: UpdateAssetInput) =>
        request<Asset>('PATCH', `/assets/${id(assetId)}`, changes),
      delete: (assetId: string) => request<undefined>('DELETE', `/assets/${id(assetId)}`),
      /** Says what one of it was worth on a day. */
      savePrice: (assetId: string, date: string, input: AssetPriceInput) =>
        request<AssetPrice>('PUT', `/assets/${id(assetId)}/prices/${id(date)}`, input),
    },
    /** What was bought, sold and received in the investment accounts. */
    activities: {
      list: () => request<Activity[]>('GET', '/activities'),
      create: (input: CreateActivityInput) => request<Activity>('POST', '/activities', input),
      update: (activityId: string, changes: UpdateActivityInput) =>
        request<Activity>('PATCH', `/activities/${id(activityId)}`, changes),
      delete: (activityId: string) => request<undefined>('DELETE', `/activities/${id(activityId)}`),
    },
    portfolio: {
      /** The investments at the end of a day. */
      get: (query: { date: string }) => request<Portfolio>('GET', withQuery('/portfolio', query)),
    },
    /** What is planned for each expense category in a month such as "2026-12". */
    budgets: {
      get: (month: string) => request<MonthBudget>('GET', `/budgets/${id(month)}`),
      update: (month: string, changes: UpdateBudgetInput) =>
        request<MonthBudget>('PATCH', `/budgets/${id(month)}`, changes),
    },
    /** Expenses expected every month or year, as they stand in a month such as "2026-12". */
    fixedBills: {
      list: (month: string) =>
        request<FixedBillInMonth[]>('GET', withQuery('/fixed-bills', { month })),
      create: (input: CreateFixedBillInput) => request<FixedBill>('POST', '/fixed-bills', input),
      update: (billId: string, changes: UpdateFixedBillInput) =>
        request<FixedBill>('PATCH', `/fixed-bills/${id(billId)}`, changes),
      delete: (billId: string) => request<undefined>('DELETE', `/fixed-bills/${id(billId)}`),
    },
    /** Figures calculated from the transactions, such as each month's income and expenses. */
    reports: {
      cashFlow: (query: CashFlowQuery) =>
        request<CashFlowMonth[]>('GET', withQuery('/reports/cash-flow', query)),
      dailyCashFlow: (query: DailyCashFlowQuery) =>
        request<DailyCashFlow>('GET', withQuery('/reports/daily-cash-flow', query)),
      spending: (query: SpendingQuery = {}) =>
        request<CategorySpending[]>('GET', withQuery('/reports/spending', query)),
    },
    /**
     * Bank files: a preview of what importing one would do, which saves nothing, then the
     * import of the rows chosen from it, which sends the file again.
     */
    imports: {
      preview: (input: ImportFileInput) =>
        request<ImportPreview>('POST', '/imports/preview', input),
      create: (input: CreateImportInput) => request<Import>('POST', '/imports', input),
    },
    /** Copies of the database kept by the server, which makes one daily and on request. */
    backups: {
      list: () => request<BackupList>('GET', '/backups'),
      create: () => request<Backup>('POST', '/backups'),
    },
    /**
     * Syncing with Pluggy. Only `status` works without the server's Pluggy credentials, along
     * with listing, unlinking and removing connections, which never ask Pluggy.
     */
    pluggy: {
      status: () => request<PluggyStatus>('GET', '/pluggy/status'),
      connections: {
        list: () => request<PluggyConnection[]>('GET', '/pluggy/connections'),
        /** The connection with what Pluggy says of it now, including its accounts. */
        get: (connectionId: string) =>
          request<PluggyConnectionDetails>('GET', `/pluggy/connections/${id(connectionId)}`),
        create: (input: CreateConnectionInput) =>
          request<PluggyConnection>('POST', '/pluggy/connections', input),
        /** Links a Pluggy account to an account, or unlinks it with `accountId: null`. */
        link: (connectionId: string, pluggyAccountId: string, input: LinkAccountInput) =>
          request<PluggyConnection>(
            'PUT',
            `/pluggy/connections/${id(connectionId)}/accounts/${id(pluggyAccountId)}`,
            input,
          ),
        delete: (connectionId: string) =>
          request<undefined>('DELETE', `/pluggy/connections/${id(connectionId)}`),
      },
      /**
       * Like a bank file's import: a preview of a linked account's transactions on some days,
       * which saves nothing, then the import of the rows chosen from it by Pluggy's id.
       */
      sync: {
        preview: (input: SyncPreviewInput) =>
          request<ImportPreview>('POST', '/pluggy/sync/preview', input),
        create: (input: CreateSyncInput) => request<Import>('POST', '/pluggy/sync', input),
      },
    },
  };
}

export type Api = ReturnType<typeof createApi>;
