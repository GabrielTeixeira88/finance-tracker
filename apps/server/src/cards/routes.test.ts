import type { Account, CardStatement } from '@finance-tracker/core';
import { describe, expect, it } from 'vitest';
import { createApp } from '../app.ts';
import type { ErrorBody } from '../errors.ts';
import { openMigratedTestDatabase } from '../test-support.ts';

const brl = (amount: string) => ({ amount, currency: 'BRL' });
const TODAY = '2026-12-21';

async function setup() {
  const { db } = openMigratedTestDatabase();
  const app = createApp({ db });

  async function call<T>(method: string, path: string, body?: unknown) {
    const response = await app.request(`/api${path}`, {
      method,
      headers: { 'content-type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    return { status: response.status, body: (await response.json()) as T };
  }
  const nubank = (await call<Account>('POST', '/accounts', { name: 'Nubank', type: 'checking' }))
    .body;
  const TERMS = {
    closingDay: 3,
    dueDay: 12,
    limit: brl('5000'),
    payFromAccountId: nubank.id,
  };
  const createCard = (card: object | null = TERMS, name = 'Cartão') =>
    call<Account>('POST', '/accounts', { name, type: 'credit_card', card });
  const spend = (accountId: string, date: string, amount: string, description = 'Mercado') =>
    call('POST', '/transactions', {
      accountId,
      kind: amount.startsWith('-') ? 'expense' : 'income',
      date,
      amount: brl(amount),
      description,
    });
  const statements = async (date = TODAY) =>
    (await call<CardStatement[]>('GET', `/cards?date=${date}`)).body;

  return { call, createCard, spend, statements, nubank, TERMS };
}

const code = (response: { body: unknown }) => (response.body as ErrorBody).error.code;

describe('a card’s terms', () => {
  it('are saved with the account, and changed or taken away later', async () => {
    const { call, createCard, TERMS } = await setup();
    const { status, body: card } = await createCard();
    expect(status).toBe(201);
    expect(card.card).toEqual({ ...TERMS, limit: brl('5000.00') });

    const patch = (changes: object) => call<Account>('PATCH', `/accounts/${card.id}`, changes);
    expect((await patch({ name: 'Cartão Nubank' })).body.card?.closingDay).toBe(3);
    expect((await patch({ card: { closingDay: 28, dueDay: 5 } })).body.card).toEqual({
      closingDay: 28,
      dueDay: 5,
      limit: null,
      payFromAccountId: null,
    });
    expect((await patch({ card: null })).body.card).toBeNull();
  });

  it('go away when the account is no longer a card', async () => {
    const { call, createCard } = await setup();
    const { body: card } = await createCard();
    const patch = (changes: object) => call<Account>('PATCH', `/accounts/${card.id}`, changes);

    expect((await patch({ type: 'other' })).body.card).toBeNull();
    expect((await patch({ type: 'credit_card' })).body.card).toBeNull();
  });

  it('are refused for other accounts, and with an account that cannot pay', async () => {
    const { call, createCard, nubank, TERMS } = await setup();
    const { body: card } = await createCard();

    expect(code(await call('PATCH', `/accounts/${nubank.id}`, { card: TERMS }))).toBe(
      'not_a_credit_card',
    );
    expect(code(await createCard({ ...TERMS, payFromAccountId: card.id }, 'Outro'))).toBe(
      'card_paid_by_card',
    );
    expect(code(await createCard({ ...TERMS, payFromAccountId: 'nobody' }, 'Outro'))).toBe(
      'unknown_account',
    );
    // Neither attempt left half an account behind.
    expect((await call<Account[]>('GET', '/accounts')).body).toHaveLength(2);
  });
});

describe('GET /api/cards', () => {
  it('works out the bills from the transactions', async () => {
    const { call, createCard, spend, statements, nubank } = await setup();
    const { body: card } = await createCard();
    await spend(card.id, '2026-11-10', '-300');
    await spend(card.id, '2026-11-10', '-20.10');
    await spend(card.id, '2026-12-05', '-80');
    await spend(card.id, '2026-12-06', '30', 'Estorno');
    await call('POST', '/transfers', {
      fromAccountId: nubank.id,
      toAccountId: card.id,
      date: '2026-12-10',
      amount: brl('320.10'),
    });

    const [statement, ...others] = await statements();

    expect(others).toEqual([]);
    expect(statement).toMatchObject({
      accountId: card.id,
      openMonth: '2027-01',
      available: brl('4950.00'),
      installments: [],
    });
    expect(statement?.bills.slice(0, 2)).toEqual([
      {
        month: '2026-12',
        from: '2026-11-03',
        to: '2026-12-02',
        closingDate: '2026-12-03',
        dueDate: '2026-12-12',
        status: 'paid',
        total: brl('320.10'),
        expected: brl('0.00'),
        unpaid: brl('0.00'),
        paidOn: '2026-12-10',
      },
      expect.objectContaining({ month: '2027-01', status: 'open', total: brl('50.00') }),
    ]);
  });

  it('lists purchases in installments and what they add to the next bills', async () => {
    const { createCard, spend, statements } = await setup();
    const { body: card } = await createCard();
    await spend(card.id, '2026-11-04', '-412.50', 'Sofá - Parcela 1/3');
    await spend(card.id, '2026-12-04', '-412.50', 'Sofá - Parcela 2/3');

    const [statement] = await statements();

    expect(statement?.installments).toMatchObject([
      { name: 'Sofá', number: 2, count: 3, remaining: [{ number: 3, month: '2027-02' }] },
    ]);
    expect(statement?.bills.at(-1)).toMatchObject({
      month: '2027-02',
      status: 'future',
      total: brl('0.00'),
      expected: brl('412.50'),
    });
  });

  it('leaves out cards without their days, and archived ones', async () => {
    const { call, createCard, statements } = await setup();
    await createCard(null, 'Sem dias');
    const { body: old } = await createCard(undefined, 'Antigo');
    expect(await statements()).toHaveLength(1);

    await call('PATCH', `/accounts/${old.id}`, { archived: true });
    expect(await statements()).toEqual([]);
  });

  it('needs the day', async () => {
    const { call } = await setup();
    expect(code(await call('GET', '/cards'))).toBe('invalid_input');
  });
});
