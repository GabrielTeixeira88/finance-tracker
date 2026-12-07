import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { formatMoney } from './format.ts';
import { MAX_MICROS, Money } from './money.ts';

// Each property runs against many random amounts, including edge cases fast-check picks.
const anyMicros = fc.bigInt({ min: -MAX_MICROS, max: MAX_MICROS });
// Half the range, so adding two of these can never leave the supported range.
const halfMicros = fc.bigInt({ min: -MAX_MICROS / 2n, max: MAX_MICROS / 2n });
// Small enough that a total of 20 of them stays within the supported range.
const MAX_LIST = 20;
const listMicros = fc.bigInt({
  min: -MAX_MICROS / BigInt(MAX_LIST),
  max: MAX_MICROS / BigInt(MAX_LIST),
});
const brl = (micros: bigint) => Money.fromMicros(micros, 'BRL');

describe('Money properties', () => {
  it('reads back every amount it prints', () => {
    fc.assert(
      fc.property(anyMicros, (micros) => {
        const money = brl(micros);
        expect(Money.parse(money.toDecimalString(), 'BRL')).toEqual(money);
        expect(Money.fromJSON(money.toJSON())).toEqual(money);
      }),
    );
  });

  it('undoes an addition with a subtraction', () => {
    fc.assert(
      fc.property(halfMicros, halfMicros, (a, b) => {
        expect(brl(a).plus(brl(b)).minus(brl(b))).toEqual(brl(a));
      }),
    );
  });

  it('gives the same total in any order', () => {
    fc.assert(
      fc.property(fc.array(listMicros.map(brl), { maxLength: MAX_LIST }), (amounts) => {
        const forward = Money.sum(amounts, 'BRL');
        const backward = Money.sum([...amounts].reverse(), 'BRL');
        expect(forward).toEqual(backward);
      }),
    );
  });

  it('compares consistently in both directions', () => {
    fc.assert(
      fc.property(anyMicros, anyMicros, (a, b) => {
        expect(brl(a).compare(brl(b))).toBe(-brl(b).compare(brl(a)) || 0);
        expect(brl(a).compare(brl(b)) === 0).toBe(brl(a).equals(brl(b)));
      }),
    );
  });

  it('always formats as valid Brazilian currency', () => {
    fc.assert(
      fc.property(anyMicros, (micros) => {
        expect(formatMoney(brl(micros), 'pt-BR')).toMatch(/^-?R\$ \d{1,3}(\.\d{3})*,\d{2}$/);
      }),
    );
  });
});
