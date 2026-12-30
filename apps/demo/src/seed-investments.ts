import {
  type ActivityType,
  type AssetClass,
  addMonths,
  Money,
  monthOf,
} from '@finance-tracker/core';
import type { Api } from '@finance-tracker/web/api-client';

const brl = (amount: string) => Money.parse(amount, 'BRL').toJSON();

/** What the household already held when the demo's history starts. Every company is invented. */
const HOLDINGS: {
  code: string;
  name: string;
  class: AssetClass;
  account: string;
  quantity: string;
  cost: string;
  /** What each one is worth today, or null for what was sold since. */
  price: string | null;
}[] = [
  ['XSAN3', 'Saneamento Serra S.A.', 'stock', 'Corretora Alfa', '75', '3881.25', '63.44'] as const,
  ['XBAN4', 'Banco Horizonte S.A.', 'stock', 'Corretora Alfa', '161', '4849.32', '28.64'] as const,
  ['XENR3', 'Energia Aurora S.A.', 'stock', 'Corretora Alfa', '97', '3579.30', '41.27'] as const,
  ['XVAR3', 'Varejo Pátria S.A.', 'stock', 'Corretora Alfa', '40', '418.00', null] as const,
  [
    'XLGL11',
    'FII Galpões do Lago',
    'real_estate_fund',
    'Corretora Alfa',
    '29',
    '2934.80',
    '98.70',
  ] as const,
  [
    'XSHP11',
    'FII Shoppings Centro',
    'real_estate_fund',
    'Corretora Alfa',
    '18',
    '1879.20',
    '112.30',
  ] as const,
  [
    'XIBV11',
    'ETF Índice Amplo Brasil',
    'etf',
    'Corretora Alfa',
    '45',
    '4932.00',
    '121.85',
  ] as const,
  ['XWLD11', 'ETF Ações Globais', 'etf', 'Corretora Alfa', '37', '3330.80', '118.72'] as const,
  [
    'SELIC29',
    'Tesouro Selic 2029',
    'fixed_income',
    'Tesouro Direto',
    '0.34',
    '5134.82',
    '16384.77',
  ] as const,
  [
    'IPCA35',
    'Tesouro IPCA+ 2035',
    'fixed_income',
    'Tesouro Direto',
    '1.2',
    '2700.00',
    '2418.36',
  ] as const,
  [
    'CDB-BF27',
    'CDB Banco Fictício 110% do CDI · 2027',
    'fixed_income',
    'Banco Fictício',
    '5',
    '5000.00',
    '1189.05',
  ] as const,
  [
    'PGBL-H',
    'Previdência Horizonte PGBL Multimercado',
    'pension',
    'Previdência Horizonte',
    '1000',
    '3550.00',
    '4.02',
  ] as const,
  ['BTC', 'Bitcoin', 'crypto', 'Carteira cripto', '0.0042', '2016.00', '612400.00'] as const,
].map(([code, name, assetClass, account, quantity, cost, price]) => ({
  code,
  name,
  class: assetClass,
  account,
  quantity,
  cost,
  price,
}));

/** What happened since. `month` counts from the demo's first one; without it, every month. */
const ACTIVITIES: {
  month?: number;
  day: number;
  code: string;
  type: ActivityType;
  quantity?: string;
  amount: string;
}[] = [
  { day: 14, code: 'XLGL11', type: 'income', amount: '22.62' },
  { day: 14, code: 'XSHP11', type: 'income', amount: '15.48' },
  { month: 1, day: 9, code: 'XVAR3', type: 'sell', quantity: '40', amount: '542.00' },
  { month: 1, day: 10, code: 'XWLD11', type: 'buy', quantity: '5', amount: '550.00' },
  { month: 2, day: 20, code: 'XENR3', type: 'dividend', amount: '50.44' },
  { month: 3, day: 28, code: 'XBAN4', type: 'jcp', amount: '61.18' },
  { month: 4, day: 20, code: 'XSAN3', type: 'dividend', amount: '108.75' },
];

/** Adds invented investments, from the first day of `firstMonth` up to today. */
export async function seedInvestments(
  api: Api,
  { firstMonth, today }: { firstMonth: string; today: string },
): Promise<void> {
  const opening = `${firstMonth}-01`;
  const accounts = new Map<string, string>();
  for (const name of new Set(HOLDINGS.map(({ account }) => account))) {
    const { id } = await api.accounts.create({
      name,
      type: 'investment',
      // Waiting at the broker for the next purchase.
      ...(name === 'Corretora Alfa'
        ? { openingBalance: { date: opening, amount: brl('318.65') } }
        : {}),
    });
    accounts.set(name, id);
  }

  const held = new Map<string, { assetId: string; accountId: string }>();
  for (const { code, name, class: assetClass, account, quantity, cost, price } of HOLDINGS) {
    const { id: assetId } = await api.assets.create({ code, name, class: assetClass });
    const accountId = accounts.get(account) ?? '';
    held.set(code, { assetId, accountId });
    await api.activities.create({
      assetId,
      accountId,
      type: 'opening',
      date: opening,
      quantity,
      amount: brl(cost),
    });
    if (price) await api.assets.savePrice(assetId, today, { price: brl(price) });
  }

  for (let month = 0; addMonths(firstMonth, month) <= monthOf(today); month++) {
    for (const activity of ACTIVITIES) {
      const day = String(activity.day).padStart(2, '0');
      const date = `${addMonths(firstMonth, month)}-${day}`;
      const asset = held.get(activity.code);
      if ((activity.month ?? month) !== month || date > today || !asset) continue;
      await api.activities.create({
        ...asset,
        type: activity.type,
        date,
        quantity: activity.quantity ?? null,
        amount: brl(activity.amount),
      });
    }
  }
}
