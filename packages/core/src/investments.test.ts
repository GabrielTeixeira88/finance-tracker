import { describe, expect, it } from 'vitest';
import { createActivityInput, createAssetInput } from './investments.ts';

const brl = (amount: string) => ({ amount, currency: 'BRL' });
const buy = {
  accountId: 'broker',
  assetId: 'xsan3',
  type: 'buy',
  date: '2026-12-07',
  quantity: '100',
  amount: brl('5175.00'),
  fees: brl('4.90'),
};
const paths = (changes: object) =>
  createActivityInput
    .safeParse({ ...buy, ...changes })
    .error?.issues.map(({ path }) => path.join('.'));

describe('createActivityInput', () => {
  it('reads exact values', () => {
    const { quantity, amount, fees } = createActivityInput.parse(buy);
    expect(quantity).toBe(10_000_000_000n);
    expect(amount.toDecimalString()).toBe('5175.00');
    expect(fees?.toDecimalString()).toBe('4.90');
  });

  it('needs an asset and a quantity to trade', () => {
    expect(paths({ assetId: null })).toEqual(['assetId']);
    expect(paths({ quantity: null })).toEqual(['quantity']);
    expect(paths({ amount: brl('0') })).toEqual(['amount']);
    expect(paths({ amount: brl('1.005') })).toEqual(['amount']);
    expect(paths({ fees: brl('-1') })).toEqual(['fees']);
  });

  it('takes income without a quantity, and a fee without an asset', () => {
    const income = { type: 'dividend', quantity: null, fees: null };
    expect(paths(income)).toBeUndefined();
    expect(paths({ ...income, quantity: '1' })).toEqual(['quantity']);
    expect(paths({ ...income, fees: brl('1') })).toEqual(['fees']);
    expect(paths({ ...income, assetId: null })).toEqual(['assetId']);
    expect(paths({ ...income, type: 'fee', assetId: null })).toBeUndefined();
  });

  it('refuses a price that could not be stored', () => {
    expect(paths({ quantity: '0.00000001', amount: brl('80.00') })).toBeUndefined();
    expect(paths({ quantity: '0.00000001', amount: brl('90.00') })).toEqual(['quantity']);
  });

  it('takes an opening position that cost nothing', () => {
    expect(paths({ type: 'opening', amount: brl('0'), fees: null })).toBeUndefined();
  });
});

describe('createAssetInput', () => {
  it('keeps codes in capitals', () => {
    const asset = { code: ' xsan3 ', name: 'Saneamento Serra', class: 'stock' };
    expect(createAssetInput.parse(asset).code).toBe('XSAN3');
  });
});
