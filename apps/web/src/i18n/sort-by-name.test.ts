import { describe, expect, it } from 'vitest';
import { sortByName } from './sort-by-name.ts';

const names = (items: { name: string }[]) => items.map((item) => item.name);

describe('sortByName', () => {
  it('puts accented letters next to their plain letter', () => {
    const sorted = sortByName([{ name: 'Carteira' }, { name: 'Cartão Nubank' }], 'pt-BR');

    expect(names(sorted)).toEqual(['Cartão Nubank', 'Carteira']);
  });

  it('ignores letter case and sorts numbers by value', () => {
    const items = [{ name: 'conta 10' }, { name: 'Conta 2' }, { name: 'banco' }];

    expect(names(sortByName(items, 'pt-BR'))).toEqual(['banco', 'Conta 2', 'conta 10']);
  });

  it('leaves the original list untouched', () => {
    const items = [{ name: 'b' }, { name: 'a' }];

    sortByName(items, 'en');

    expect(names(items)).toEqual(['b', 'a']);
  });
});
