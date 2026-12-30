import {
  type AccountType,
  addMonths,
  type BillPaymentMethod,
  type CategoryKind,
  type CreateAccountInput,
  listMonths,
  Money,
  monthDays,
  monthOf,
  type RuleMatch,
} from '@finance-tracker/core';
import type { Api } from '@finance-tracker/web/api-client';
import { seedInvestments } from './seed-investments.ts';

/** How many months of history the demo has, the current one included. */
export const DEMO_MONTHS = 6;

const MICROS_PER_CENT = 10_000n;

/** A small, fast generator of repeatable "random" numbers (Mulberry32). */
function randomFrom(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let value = Math.imul(state ^ (state >>> 15), 1 | state);
    value = (value + Math.imul(value ^ (value >>> 7), 61 | value)) ^ value;
    return ((value ^ (value >>> 14)) >>> 0) / 4_294_967_296;
  };
}

const brl = (amount: string) => Money.parse(amount, 'BRL');

/** Draws an amount from `min` to `max` in whole cents. Only the count of cents is a number. */
function between(random: () => number, min: string, max: string): Money {
  const from = brl(min);
  const cents = (brl(max).micros - from.micros) / MICROS_PER_CENT;
  const step = BigInt(Math.floor(random() * Number(cents + 1n)));
  return from.plus(Money.fromMicros(step * MICROS_PER_CENT, 'BRL'));
}

/** The expense categories and what the household plans to spend in each one, every month. */
const BUDGET: { name: string; target: string; rollover?: boolean }[] = [
  { name: 'Moradia', target: '2450.00' },
  { name: 'Mercado', target: '1450.00' },
  { name: 'Restaurantes', target: '350.00' },
  { name: 'Transporte', target: '120.00', rollover: true },
  { name: 'Contas da casa', target: '320.00' },
  { name: 'Saúde', target: '180.00', rollover: true },
  { name: 'Lazer', target: '100.00' },
  { name: 'Assinaturas', target: '65.00' },
  { name: 'Compras', target: '450.00' },
];

/** The bills the household expects every month, described as in the transactions below. */
const FIXED_BILLS: {
  description: string;
  amount: string;
  day: number;
  category: string;
  account: keyof DemoAccounts;
  paymentMethod: BillPaymentMethod;
}[] = [
  ['Academia', '99.90', 6, 'Saúde', 'checking', 'pix'] as const,
  ['Aluguel', '1950.00', 8, 'Moradia', 'checking', 'boleto'] as const,
  ['Condomínio', '480.00', 10, 'Moradia', 'checking', 'boleto'] as const,
  ['Conta de luz', '195.00', 12, 'Contas da casa', 'checking', 'direct_debit'] as const,
  ['Internet', '119.90', 14, 'Contas da casa', 'checking', 'direct_debit'] as const,
  ['Streaming de filmes', '39.90', 15, 'Assinaturas', 'card', 'card'] as const,
  ['Streaming de música', '21.90', 20, 'Assinaturas', 'card', 'card'] as const,
].map(([description, amount, day, category, account, paymentMethod]) => ({
  description,
  amount,
  day,
  category,
  account,
  paymentMethod,
}));

/** The rules that categorize some of the transactions below, by their description. */
const RULES: { match: RuleMatch; text: string; category: string }[] = [
  { match: 'contains', text: 'supermercado', category: 'Mercado' },
  { match: 'contains', text: 'padaria', category: 'Mercado' },
  { match: 'contains', text: 'corrida de app', category: 'Transporte' },
  { match: 'starts_with', text: 'streaming', category: 'Assinaturas' },
];

/** Purchases paid in parts with the card. `start` is the month of the first, of the demo's. */
const INSTALLMENTS = [
  { store: 'Loja de móveis', count: 10, start: 1, amount: '129.90' },
  { store: 'Loja de esportes', count: 3, start: 4, amount: '96.50' },
];

interface DemoAccounts {
  checking: string;
  savings: string;
  card: string;
  cash: string;
}

/** Fills an empty app, through its API, with invented accounts, categories and transactions. */
export async function seedDemo(api: Api, today: string): Promise<void> {
  const firstMonth = addMonths(monthOf(today), -(DEMO_MONTHS - 1));
  const opening = `${firstMonth}-01`;

  const account = async (
    name: string,
    type: AccountType,
    { balance, card }: { balance?: string; card?: CreateAccountInput['card'] } = {},
  ) =>
    (
      await api.accounts.create({
        name,
        type,
        ...(card ? { card } : {}),
        ...(balance ? { openingBalance: { date: opening, amount: brl(balance).toJSON() } } : {}),
      })
    ).id;
  const checking = await account('Conta Nubank', 'checking', { balance: '4250.00' });
  const accounts: DemoAccounts = {
    checking,
    savings: await account('Poupança', 'savings', { balance: '12000.00' }),
    // Each bill has the purchases of a whole month, and is paid on the 7th of the next.
    card: await account('Cartão Nubank', 'credit_card', {
      card: {
        closingDay: 1,
        dueDay: 7,
        limit: brl('8000.00').toJSON(),
        payFromAccountId: checking,
      },
    }),
    cash: await account('Carteira', 'cash', { balance: '150.00' }),
  };

  const categories = new Map<string, string>();
  const category = async (name: string, kind: CategoryKind) => {
    categories.set(name, (await api.categories.create({ name, kind })).id);
  };
  for (const name of ['Salário', 'Freelas', 'Rendimentos']) await category(name, 'income');
  for (const { name } of BUDGET) await category(name, 'expense');
  await api.budgets.update(firstMonth, {
    scope: 'onward',
    categories: BUDGET.map(({ name, target, rollover = false }) => ({
      categoryId: categories.get(name) ?? '',
      target: brl(target).toJSON(),
      rollover,
    })),
  });

  for (const { description, amount, day, category, account, paymentMethod } of FIXED_BILLS) {
    await api.fixedBills.create({
      description,
      amount: brl(amount).toJSON(),
      day,
      categoryId: categories.get(category) ?? null,
      accountId: accounts[account],
      paymentMethod,
    });
  }

  let cardSpentLastMonth = Money.zero('BRL');
  for (const [index, month] of listMonths(firstMonth, monthOf(today)).entries()) {
    const plan = [
      ...monthPlan(randomFrom(2026 + index), month, accounts, cardSpentLastMonth),
      ...installments(index, month, accounts.card),
    ];
    cardSpentLastMonth = Money.sum(
      plan.filter((item) => item.accountId === accounts.card).map((item) => item.amount),
      'BRL',
    );
    for (const item of plan.toSorted((a, b) => a.date.localeCompare(b.date))) {
      if (item.date > today) continue;
      if (item.kind === 'transfer') {
        await api.transfers.create({
          fromAccountId: item.accountId,
          toAccountId: item.toAccountId,
          date: item.date,
          amount: item.amount.toJSON(),
          description: item.description,
        });
      } else {
        // Those a rule is for arrive without a category, as from a bank.
        const byRule = RULES.some(({ text }) => item.description.toLowerCase().includes(text));
        const categoryId = item.category && !byRule ? categories.get(item.category) : undefined;
        await api.transactions.create({
          accountId: item.accountId,
          kind: item.kind,
          date: item.date,
          amount: (item.kind === 'expense' ? item.amount.negate() : item.amount).toJSON(),
          description: item.description,
          ...(categoryId ? { categoryId } : {}),
        });
      }
    }
  }

  for (const { match, text, category } of RULES) {
    await api.categoryRules.create({
      match,
      text,
      categoryId: categories.get(category) ?? '',
      applyToExisting: true,
    });
  }

  await seedInvestments(api, { firstMonth, today });
}

type PlanItem =
  | {
      kind: 'income' | 'expense';
      date: string;
      accountId: string;
      amount: Money;
      category: string | null;
      description: string;
    }
  | {
      kind: 'transfer';
      date: string;
      accountId: string;
      toAccountId: string;
      amount: Money;
      description: string;
    };

/** The part of each purchase in installments that is charged in the demo's month `index`. */
function installments(index: number, month: string, accountId: string): PlanItem[] {
  return INSTALLMENTS.flatMap(({ store, count, start, amount }) => {
    const number = index - start + 1;
    if (number < 1 || number > count) return [];
    return {
      kind: 'expense',
      date: `${month}-02`,
      accountId,
      category: 'Compras',
      description: `${store} - Parcela ${number}/${count}`,
      amount: brl(amount),
    };
  });
}

/** One month of a fictional household's money, every amount positive. */
function monthPlan(
  random: () => number,
  month: string,
  { checking, savings, card, cash }: DemoAccounts,
  cardBill: Money,
): PlanItem[] {
  const lastDay = Number(monthDays(month).to.slice(8));
  const on = (day: number) => `${month}-${String(Math.min(day, lastDay)).padStart(2, '0')}`;
  const items: PlanItem[] = [];
  const spend = (
    day: number,
    accountId: string,
    category: string | null,
    description: string,
    amount: Money,
  ) => items.push({ kind: 'expense', date: on(day), accountId, category, description, amount });
  const earn = (
    day: number,
    accountId: string,
    category: string,
    description: string,
    amount: Money,
  ) => items.push({ kind: 'income', date: on(day), accountId, category, description, amount });
  const move = (day: number, from: string, to: string, description: string, amount: Money) =>
    items.push({
      kind: 'transfer',
      date: on(day),
      accountId: from,
      toAccountId: to,
      description,
      amount,
    });
  // Every draw happens whether or not its day has come, so a month's amounts never change.
  const sometimes = (chance: number) => random() < chance;

  earn(5, checking, 'Salário', 'Salário — Empresa Fictícia Ltda.', brl('6800.00'));
  move(2, checking, cash, 'Saque', brl('200.00'));
  move(6, checking, savings, 'Reserva de emergência', brl('1500.00'));
  if (cardBill.isPositive()) move(7, checking, card, 'Pagamento da fatura', cardBill);

  spend(8, checking, 'Moradia', 'Aluguel', brl('1950.00'));
  spend(10, checking, 'Moradia', 'Condomínio', brl('480.00'));
  spend(12, checking, 'Contas da casa', 'Conta de luz', between(random, '150.00', '240.00'));
  spend(14, checking, 'Contas da casa', 'Internet', brl('119.90'));
  spend(6, checking, 'Saúde', 'Academia', brl('99.90'));

  for (const day of [3, 10, 17, 24]) {
    spend(day, card, 'Mercado', 'Supermercado Bom Preço', between(random, '180.00', '420.00'));
  }
  const places = [
    'Restaurante Sabor da Vila',
    'Pizzaria Forno Velho',
    'Café da Esquina',
    'Lanchonete Central',
  ];
  for (const [index, day] of [4, 11, 19, 26].entries()) {
    spend(
      day,
      card,
      'Restaurantes',
      places[index] ?? 'Restaurante',
      between(random, '35.00', '140.00'),
    );
  }
  for (const day of [9, 16, 23]) {
    spend(day, card, 'Transporte', 'Corrida de app', between(random, '18.00', '45.00'));
  }
  spend(15, card, 'Assinaturas', 'Streaming de filmes', brl('39.90'));
  spend(20, card, 'Assinaturas', 'Streaming de música', brl('21.90'));
  const shopping = between(random, '60.00', '380.00');
  if (sometimes(0.5)) spend(13, card, 'Compras', 'Loja de departamentos', shopping);
  const pharmacy = between(random, '30.00', '120.00');
  if (sometimes(0.6)) spend(18, card, 'Saúde', 'Farmácia', pharmacy);
  const fun = between(random, '40.00', '150.00');
  const outing = random() < 0.5 ? 'Cinema' : 'Livraria';
  if (sometimes(0.7)) spend(25, card, 'Lazer', outing, fun);
  const gift = between(random, '50.00', '200.00');
  if (sometimes(0.4)) spend(22, card, null, 'Presente de aniversário', gift);

  for (const day of [3, 13, 22]) {
    spend(day, cash, 'Mercado', 'Padaria', between(random, '15.00', '40.00'));
  }
  spend(27, cash, 'Mercado', 'Feira', between(random, '40.00', '90.00'));

  const freelance = between(random, '900.00', '1800.00');
  if (sometimes(0.5)) earn(21, checking, 'Freelas', 'Projeto freelance', freelance);
  earn(28, savings, 'Rendimentos', 'Rendimento da poupança', between(random, '55.00', '80.00'));
  return items;
}
