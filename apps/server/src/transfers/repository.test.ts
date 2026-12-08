import { Money } from '@finance-tracker/core';
import { describe, expect, it } from 'vitest';
import { createAccount } from '../accounts/repository.ts';
import { openMigratedTestDatabase } from '../test-support.ts';
import { insertTransferLeg, updateTransferLeg } from '../transactions/repository.ts';
import { createTransfer, getTransfer, updateTransfer } from './repository.ts';

const created = new Date('2026-12-01T10:00:00.000Z');
const edited = new Date('2026-12-02T15:30:00.000Z');

function setup() {
  const { db } = openMigratedTestDatabase();
  const account = (name: string) =>
    createAccount(db, { name, type: 'checking', currency: 'BRL' }).id;
  const transfer = {
    fromAccountId: account('Nubank'),
    toAccountId: account('Carteira'),
    date: '2026-12-07',
    amount: Money.parse('200', 'BRL'),
    description: 'Saque',
  };
  return { db, transfer };
}

describe('transfers repository', () => {
  it('records when a transfer was created and last changed', () => {
    const { db, transfer } = setup();

    const { id } = createTransfer(db, transfer, created);
    const changed = updateTransfer(db, id, { description: 'Saque 24h' }, edited);

    expect(changed).toMatchObject({
      createdAt: '2026-12-01T10:00:00.000Z',
      updatedAt: '2026-12-02T15:30:00.000Z',
    });
  });

  it('writes legs only inside a database transaction, so both are saved or neither', () => {
    const { db, transfer } = setup();
    const { id } = createTransfer(db, transfer);
    const leg = {
      accountId: transfer.toAccountId,
      date: '2026-12-07',
      amount: Money.parse('1', 'BRL'),
      description: '',
    };

    expect(() => insertTransferLeg(db, 'other', leg)).toThrow('inside a database transaction');
    expect(() => updateTransferLeg(db, id, leg)).toThrow('inside a database transaction');
  });

  it('reports a transfer that lost a leg instead of showing half of it', () => {
    const { db, transfer } = setup();
    const { id } = createTransfer(db, transfer);
    db.prepare('DELETE FROM "transaction" WHERE transfer_id = ? AND amount_micros > 0').run(id);

    expect(() => getTransfer(db, id)).toThrow(`Transfer ${id} does not have two legs`);
  });
});
