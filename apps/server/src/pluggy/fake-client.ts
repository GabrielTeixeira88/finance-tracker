import {
  type PluggyAccount,
  type PluggyClient,
  PluggyError,
  type PluggyErrorCode,
  type PluggyItem,
  type PluggyTransaction,
} from './client.ts';

export interface FakePluggyData {
  items?: PluggyItem[];
  accounts?: PluggyAccount[];
  /** Each account's transactions, by Pluggy account id. */
  transactions?: Record<string, PluggyTransaction[]>;
}

/**
 * A Pluggy client that answers from memory, for tests. Change `data` to change what it answers,
 * and set `failure` to make every call fail as Pluggy can. `calls` counts the calls made.
 */
export function fakePluggyClient(initial: FakePluggyData = {}) {
  const fake = {
    data: {
      items: initial.items ?? [],
      accounts: initial.accounts ?? [],
      transactions: initial.transactions ?? {},
    },
    failure: null as PluggyErrorCode | null,
    calls: 0,
  };

  function answer() {
    fake.calls += 1;
    if (fake.failure) throw new PluggyError(fake.failure, `Fake failure: ${fake.failure}`);
  }

  function item(itemId: string): PluggyItem {
    const found = fake.data.items.find((candidate) => candidate.id === itemId);
    if (!found) throw new PluggyError('pluggy_not_found', 'Pluggy found no connection');
    return found;
  }

  const client: PluggyClient = {
    async getItem(itemId) {
      answer();
      return item(itemId);
    },
    async listAccounts(itemId) {
      answer();
      item(itemId);
      return fake.data.accounts.filter((account) => account.itemId === itemId);
    },
    async listTransactions(accountId, { from, to }) {
      answer();
      // Like Pluggy, by the date part of the timestamp.
      return (fake.data.transactions[accountId] ?? []).filter((transaction) => {
        const day = transaction.date.slice(0, 10);
        return day >= from && day <= to;
      });
    },
  };
  return { client, fake };
}

/** An item as Pluggy reports one that is up to date. */
export function fakeItem(fields: Partial<PluggyItem> & { id: string }): PluggyItem {
  return {
    connectorName: 'MeuPluggy',
    status: 'UPDATED',
    errorCode: null,
    lastUpdatedAt: '2026-12-08T06:00:00.000Z',
    consentExpiresAt: null,
    ...fields,
  };
}

/** A settled transaction in the account's own currency. */
export function fakeTransaction(
  fields: Partial<PluggyTransaction> & Pick<PluggyTransaction, 'id' | 'date' | 'amount'>,
): PluggyTransaction {
  return {
    description: 'Compra',
    currency: 'BRL',
    amountInAccountCurrency: null,
    pending: false,
    billPayment: false,
    ...fields,
  };
}

export function fakeAccount(
  fields: Partial<PluggyAccount> & { id: string; itemId: string },
): PluggyAccount {
  return { kind: 'bank', name: 'Conta Fictícia', number: null, currency: 'BRL', ...fields };
}
