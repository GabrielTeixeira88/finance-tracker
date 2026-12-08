import { Money } from '@finance-tracker/core';
import { describe, expect, it } from 'vitest';
import { openMigratedTestDatabase } from '../test-support.ts';
import { insertTransaction, listTransactions } from '../transactions/repository.ts';
import { createAccount, listAccounts, updateAccount } from './repository.ts';

const created = new Date('2026-12-01T10:00:00.000Z');
const edited = new Date('2026-12-02T15:30:00.000Z');

describe('accounts repository', () => {
  it('records when an account was created and last changed', () => {
    const { db } = openMigratedTestDatabase();

    const account = createAccount(
      db,
      { name: 'Nubank', type: 'checking', currency: 'BRL' },
      created,
    );
    const renamed = updateAccount(db, account.id, { name: 'Conta Nubank' }, edited);

    expect(account).toMatchObject({
      createdAt: '2026-12-01T10:00:00.000Z',
      updatedAt: '2026-12-01T10:00:00.000Z',
    });
    expect(renamed).toMatchObject({
      createdAt: '2026-12-01T10:00:00.000Z',
      updatedAt: '2026-12-02T15:30:00.000Z',
    });
  });

  it('gives accounts ids that start with their creation time', () => {
    const { db } = openMigratedTestDatabase();

    const before = Date.now();
    const account = createAccount(db, { name: 'Nubank', type: 'checking', currency: 'BRL' });
    const after = Date.now();

    // A version 7 UUID starts with its creation time in milliseconds, so ids sort by when they
    // were made. Two ids from the same millisecond can come out in either order.
    const hex = account.id.replaceAll('-', '');
    expect(hex[12]).toBe('7');
    const millis = Number.parseInt(hex.slice(0, 12), 16);
    expect(millis).toBeGreaterThanOrEqual(before);
    expect(millis).toBeLessThanOrEqual(after);
  });
});

describe('creating an account with an opening balance', () => {
  const nubank = { name: 'Nubank', type: 'checking', currency: 'BRL' } as const;
  const opening = (date: string, amount: string) => ({
    date,
    amount: Money.parse(amount, 'BRL'),
  });

  it('saves the opening balance as the account’s first transaction', () => {
    const { db } = openMigratedTestDatabase();

    const account = createAccount(
      db,
      { ...nubank, openingBalance: opening('2026-12-01', '-1338.67') },
      created,
    );

    expect(listTransactions(db, { limit: 50 }).items).toEqual([
      expect.objectContaining({
        accountId: account.id,
        kind: 'opening_balance',
        date: '2026-12-01',
        amount: { amount: '-1338.67', currency: 'BRL' },
        categoryId: null,
        description: '',
        createdAt: '2026-12-01T10:00:00.000Z',
      }),
    ]);
  });

  it('saves neither when the opening balance cannot be saved', () => {
    const { db } = openMigratedTestDatabase();

    // A day the table refuses, past the input checks, fails after the account is written.
    expect(() =>
      createAccount(db, { ...nubank, openingBalance: opening('2026-13-45', '100') }),
    ).toThrow();

    expect(listAccounts(db, { includeArchived: true })).toEqual([]);
    expect(listTransactions(db, { limit: 50 }).items).toEqual([]);
  });

  it('saves neither when the name is taken', () => {
    const { db } = openMigratedTestDatabase();
    createAccount(db, nubank);

    expect(() =>
      createAccount(db, { ...nubank, openingBalance: opening('2026-12-01', '100') }),
    ).toThrow('An account with this name already exists');

    expect(listTransactions(db, { limit: 50 }).items).toEqual([]);
  });

  it('only inserts a transaction inside a database transaction', () => {
    const { db } = openMigratedTestDatabase();
    const account = createAccount(db, nubank);

    expect(() =>
      insertTransaction(db, {
        accountId: account.id,
        kind: 'income',
        date: '2026-12-01',
        amount: Money.parse('10', 'BRL'),
        categoryId: null,
        description: '',
      }),
    ).toThrow('insertTransaction must run inside a transaction');
  });
});
