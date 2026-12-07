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

  it('gives accounts time-ordered ids', () => {
    const { db } = openMigratedTestDatabase();
    const input = { type: 'checking', currency: 'BRL' } as const;

    const first = createAccount(db, { ...input, name: 'Primeira' });
    const second = createAccount(db, { ...input, name: 'Segunda' });

    expect(first.id < second.id).toBe(true);
  });
});
