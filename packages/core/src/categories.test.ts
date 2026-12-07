import { describe, expect, it } from 'vitest';
import { createCategoryInput, updateCategoryInput } from './categories.ts';

describe('createCategoryInput', () => {
  it('accepts a valid category and trims its name', () => {
    expect(createCategoryInput.parse({ name: ' Mercado ', kind: 'expense' })).toEqual({
      name: 'Mercado',
      kind: 'expense',
    });
  });

  it.each([
    ['an empty name', { name: ' ', kind: 'expense' }],
    ['a name over 60 characters', { name: 'x'.repeat(61), kind: 'expense' }],
    ['an unknown kind', { name: 'Mercado', kind: 'transfer' }],
    ['a missing kind', { name: 'Mercado' }],
    ['unknown fields', { name: 'Mercado', kind: 'expense', color: 'red' }],
  ])('rejects %s', (_, input) => {
    expect(createCategoryInput.safeParse(input).success).toBe(false);
  });
});

describe('updateCategoryInput', () => {
  it('accepts a new name or archived flag', () => {
    expect(updateCategoryInput.parse({ name: 'Supermercado' })).toEqual({ name: 'Supermercado' });
    expect(updateCategoryInput.parse({ archived: true })).toEqual({ archived: true });
  });

  it('rejects an empty change', () => {
    expect(updateCategoryInput.safeParse({}).success).toBe(false);
  });

  it('does not allow changing the kind', () => {
    expect(updateCategoryInput.safeParse({ kind: 'income' }).success).toBe(false);
  });
});
