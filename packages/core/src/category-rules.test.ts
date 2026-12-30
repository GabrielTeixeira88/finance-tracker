import { describe, expect, it } from 'vitest';
import {
  compareRules,
  createCategoryRuleInput,
  type RuleConditions,
  ruleMatches,
  updateCategoryRuleInput,
} from './category-rules.ts';

const rule = (text: string, fields: Partial<RuleConditions> = {}): RuleConditions => ({
  match: 'contains',
  text,
  accountId: null,
  minAmount: null,
  maxAmount: null,
  ...fields,
});
const bought = (description: string, fields: object = {}) => ({
  description,
  accountId: 'nubank',
  amountMicros: -42_500_000n,
  ...fields,
});

describe('ruleMatches', () => {
  it('ignores case, accents and repeated spaces', () => {
    expect(ruleMatches(rule('pão de  açúcar'), bought('COMPRA PAO DE ACUCAR 123'))).toBe(true);
    expect(ruleMatches(rule('PAO DE ACUCAR'), bought('Pão   de Açúcar'))).toBe(true);
    expect(ruleMatches(rule('padaria'), bought('Mercado'))).toBe(false);
  });

  it('tells containing from starting with', () => {
    const posto = rule('posto', { match: 'starts_with' });
    expect(ruleMatches(posto, bought('Posto Avenida'))).toBe(true);
    expect(ruleMatches(posto, bought('Imposto de renda'))).toBe(false);
    expect(ruleMatches(rule('posto'), bought('Imposto de renda'))).toBe(true);
  });

  it('can look at one account and at amounts of some size, whatever their sign', () => {
    expect(ruleMatches(rule('uber', { accountId: 'card' }), bought('Uber'))).toBe(false);
    const between = rule('uber', { minAmount: 42_500_000n, maxAmount: 50_000_000n });
    expect(ruleMatches(between, bought('Uber'))).toBe(true);
    expect(ruleMatches(between, bought('Uber', { amountMicros: 50_000_000n }))).toBe(true);
    expect(ruleMatches(between, bought('Uber', { amountMicros: -42_490_000n }))).toBe(false);
    expect(ruleMatches(between, bought('Uber', { amountMicros: -50_010_000n }))).toBe(false);
  });
});

describe('compareRules', () => {
  it('puts the longest text first, then one account’s, then the oldest', () => {
    const rules = [
      { id: '4', ...rule('uber') },
      { id: '3', ...rule('uber', { accountId: 'card' }) },
      { id: '2', ...rule('uber eats') },
      { id: '1', ...rule('uber') },
    ];
    expect(rules.toSorted(compareRules).map(({ id }) => id)).toEqual(['2', '3', '1', '4']);
  });
});

describe('category rule inputs', () => {
  const uber = { match: 'contains' as const, text: ' Uber ', categoryId: 'transporte' };
  const paths = (changes: object) =>
    createCategoryRuleInput
      .safeParse({ ...uber, ...changes })
      .error?.issues.map((issue) => issue.path.join('.'));

  it('fills in what was left out', () => {
    expect(createCategoryRuleInput.parse({ ...uber, minAmount: '10.50' })).toEqual({
      match: 'contains',
      text: 'Uber',
      accountId: null,
      minAmount: 10_500_000n,
      maxAmount: null,
      categoryId: 'transporte',
      active: true,
      applyToExisting: false,
    });
  });

  it('refuses text that matches everything and amounts out of order', () => {
    expect(paths({ text: '  ' })).toContain('text');
    expect(paths({ text: '\u0301' })).toEqual(['text']);
    expect(paths({ minAmount: '10', maxAmount: '9.99' })).toEqual(['maxAmount']);
    expect(paths({ minAmount: '-1' })).toEqual(['minAmount']);
    expect(updateCategoryRuleInput.safeParse({}).success).toBe(false);
  });
});
