import { describe, expect, it } from 'vitest';
import { Money } from './money.ts';
import { createTransferInput, transferRuleIssues, updateTransferInput } from './transfers.ts';

const brl = (amount: string) => ({ amount, currency: 'BRL' });

const transfer = {
  fromAccountId: 'nubank',
  toAccountId: 'carteira',
  date: '2026-12-07',
  amount: brl('200.00'),
  description: '  Saque  ',
};

function paths(input: unknown) {
  const result = createTransferInput.safeParse(input);
  return result.success ? [] : result.error.issues.map((issue) => issue.path.join('.'));
}

describe('createTransferInput', () => {
  it('reads a valid transfer, with the amount as exact Money', () => {
    const parsed = createTransferInput.parse(transfer);

    expect(parsed).toMatchObject({ fromAccountId: 'nubank', description: 'Saque' });
    expect(parsed.amount.micros).toBe(200_000_000n);
  });

  it('fills in an empty description', () => {
    const { description, ...minimal } = transfer;

    expect(createTransferInput.parse(minimal).description).toBe('');
  });

  it('needs a positive amount', () => {
    expect(paths({ ...transfer, amount: brl('-200.00') })).toEqual(['amount']);
    expect(paths({ ...transfer, amount: brl('0') })).toEqual(['amount']);
  });

  it('needs two different accounts', () => {
    expect(paths({ ...transfer, toAccountId: 'nubank' })).toEqual(['toAccountId']);
  });

  it('refuses unknown fields, such as a category', () => {
    expect(paths({ ...transfer, categoryId: 'mercado' })).toEqual(['']);
  });
});

describe('updateTransferInput', () => {
  it('accepts any single change, but not an empty one', () => {
    expect(updateTransferInput.safeParse({ date: '2026-12-08' }).success).toBe(true);
    expect(updateTransferInput.safeParse({}).success).toBe(false);
  });
});

describe('transferRuleIssues', () => {
  it('reports every broken rule at once', () => {
    const issues = transferRuleIssues({
      fromAccountId: 'nubank',
      toAccountId: 'nubank',
      amount: Money.parse('-1.001', 'BRL'),
    });

    expect(issues.map((issue) => issue.path[0])).toEqual(['toAccountId', 'amount', 'amount']);
  });
});
