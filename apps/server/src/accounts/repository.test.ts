import { describe, expect, it } from 'vitest';
import { openMigratedTestDatabase } from '../test-support.ts';
import { createAccount, updateAccount } from './repository.ts';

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
