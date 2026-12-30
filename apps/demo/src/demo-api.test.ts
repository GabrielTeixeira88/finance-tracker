import {
  addMonths,
  listMonths,
  Money,
  monthDays,
  monthOf,
  type Transaction,
} from '@finance-tracker/core';
import { type Api, createApi as createClient } from '@finance-tracker/web/api-client';
import { describe, expect, it } from 'vitest';
import { startDemoApi } from './demo-api.ts';
import { DEMO_MONTHS } from './seed.ts';

const TODAY = '2026-12-09';
const MONTHS = listMonths('2026-07', '2026-12');

async function openDemo(today = TODAY) {
  return createClient(await startDemoApi(today));
}

async function allTransactions(api: Api): Promise<Transaction[]> {
  const items: Transaction[] = [];
  let cursor: string | undefined;
  do {
    const page = await api.transactions.list({ limit: 200, ...(cursor ? { cursor } : {}) });
    items.push(...page.items);
    cursor = page.nextCursor ?? undefined;
  } while (cursor);
  return items;
}

/** What a transaction says, without the ids and times that differ between runs. */
const summary = (transaction: Transaction) =>
  `${transaction.date} ${transaction.kind} ${transaction.amount.amount} ${transaction.description}`;

const total = (transactions: Transaction[]) =>
  Money.sum(
    transactions.map((transaction) => Money.fromJSON(transaction.amount)),
    'BRL',
  );

describe('the online demo', () => {
  it(`has ${DEMO_MONTHS} months of history, up to today and not after it`, async () => {
    const transactions = await allTransactions(await openDemo());

    expect(MONTHS).toHaveLength(DEMO_MONTHS);
    expect(new Set(transactions.map((transaction) => monthOf(transaction.date)))).toEqual(
      new Set(MONTHS),
    );
    expect(transactions.every((transaction) => transaction.date <= TODAY)).toBe(true);
    expect(transactions.every((transaction) => transaction.amount.currency === 'BRL')).toBe(true);
  });

  it('makes the same transactions on every visit, and keeps past days as time goes on', async () => {
    const first = (await allTransactions(await openDemo())).map(summary).sort();
    const again = (await allTransactions(await openDemo())).map(summary).sort();
    const later = (await allTransactions(await openDemo('2026-12-20'))).map(summary).sort();

    expect(again).toEqual(first);
    // Later in the month, the days already shown stay as they were, and more days are added.
    expect(later.filter((line) => line.slice(0, 10) <= TODAY)).toEqual(first);
    expect(later.length).toBeGreaterThan(first.length);
  });

  it('counts transfers as neither income nor expenses', async () => {
    const api = await openDemo();
    const transactions = await allTransactions(api);
    const cashFlow = await api.reports.cashFlow({ from: MONTHS[0] ?? '', to: TODAY.slice(0, 7) });

    expect(transactions.filter((transaction) => transaction.kind === 'transfer')).not.toEqual([]);
    for (const { month, totals } of cashFlow) {
      const inMonth = transactions.filter((transaction) => monthOf(transaction.date) === month);
      const ofKind = (kind: Transaction['kind']) =>
        total(inMonth.filter((transaction) => transaction.kind === kind));
      expect(totals).toEqual([
        {
          currency: 'BRL',
          income: ofKind('income').toJSON(),
          expenses: ofKind('expense').toJSON(),
        },
      ]);
    }
  });

  it('never takes the bank accounts or the wallet below zero', async () => {
    const api = await openDemo();
    const accounts = await api.accounts.list();
    const days = [...new Set((await allTransactions(api)).map((transaction) => transaction.date))];
    const cashAccounts = accounts.filter(
      ({ type }) => type !== 'credit_card' && type !== 'investment',
    );

    expect(cashAccounts).toHaveLength(3);
    for (const date of days) {
      for (const { accountId, balance } of await api.balances.list({ date })) {
        if (cashAccounts.some((account) => account.id === accountId)) {
          expect(Money.fromJSON(balance).isNegative(), `${accountId} on ${date}`).toBe(false);
        }
      }
    }
  });

  it('pays each month’s credit card bill in full early the next month', async () => {
    const api = await openDemo();
    const card = (await api.accounts.list()).find((account) => account.type === 'credit_card');
    const transactions = await allTransactions(api);

    for (const month of MONTHS.slice(0, -1)) {
      const { to } = monthDays(month);
      const [balance] = (await api.balances.list({ date: to })).filter(
        (entry) => entry.accountId === card?.id,
      );
      const spent = total(
        transactions.filter(
          (transaction) =>
            transaction.accountId === card?.id &&
            transaction.kind === 'expense' &&
            monthOf(transaction.date) === month,
        ),
      );
      // What is owed at the end of a month is that month's spending, the last bill paid.
      expect(balance?.balance).toEqual(spent.toJSON());
    }
  });

  it('has paid every closed card bill, and installments in the next ones', async () => {
    const api = await openDemo();
    const [card, ...others] = await api.cards.list({ date: TODAY });

    expect(others).toEqual([]);
    expect(card?.openMonth).toBe(addMonths(monthOf(TODAY), 1));
    expect(card?.bills.map(({ status }) => status)).toEqual([
      ...MONTHS.slice(0, -1).map(() => 'paid'),
      'open',
      ...Array.from({ length: 5 }, () => 'future'),
    ]);
    expect(card?.installments.map(({ name, number, count }) => [name, number, count])).toEqual([
      ['Loja de móveis', 5, 10],
      ['Loja de esportes', 2, 3],
    ]);
  });

  it('has a target for every expense category, in every month', async () => {
    const api = await openDemo();

    for (const month of MONTHS) {
      const { categories } = await api.budgets.get(month);
      expect(categories).toHaveLength(9);
      expect(categories.every(({ target }) => target !== null)).toBe(true);
    }
    const { totals } = await api.budgets.get('2026-12');
    expect(totals.target).toEqual({ amount: '5485.00', currency: 'BRL' });
  });

  it('leaves only presents without a category, once its rules were applied', async () => {
    const api = await openDemo();
    const uncategorized = (await allTransactions(api)).filter(
      ({ kind, categoryId }) => (kind === 'income' || kind === 'expense') && categoryId === null,
    );

    expect(new Set(uncategorized.map(({ description }) => description))).toEqual(
      new Set(['Presente de aniversário']),
    );
    const rules = await api.categoryRules.list();
    expect(rules).toHaveLength(4);
    expect(rules.every(({ appliedCount }) => appliedCount > 0)).toBe(true);
  });

  it('has investments, with a price for each one and cash at the broker', async () => {
    const api = await openDemo();
    const { positions, closed, cash, totals } = await api.portfolio.get({ date: TODAY });
    expect(positions).toHaveLength(12);
    expect(positions.every(({ priceDate }) => priceDate === TODAY)).toBe(true);
    expect(closed).toMatchObject([{ result: { amount: '124.00' } }]);
    expect(cash.every(({ balance }) => !Money.fromJSON(balance).isNegative())).toBe(true);
    expect(totals).toHaveLength(1);
  });

  it('has paid every fixed bill of the past months', async () => {
    const api = await openDemo();

    for (const month of MONTHS.slice(0, -1)) {
      const bills = await api.fixedBills.list(month);
      expect(bills).toHaveLength(7);
      expect(bills.every(({ payment }) => payment !== null)).toBe(true);
    }
  });
});
