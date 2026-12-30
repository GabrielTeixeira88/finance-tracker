import { describe, expect, it } from 'vitest';
import { billDueDate, createFixedBillInput, updateFixedBillInput } from './fixed-bills.ts';

const rent = {
  description: ' Aluguel ',
  amount: { amount: '1950.00', currency: 'BRL' as const },
  day: 8,
  accountId: 'nubank',
  paymentMethod: 'boleto' as const,
};
const paths = (changes: object) =>
  createFixedBillInput
    .safeParse({ ...rent, ...changes })
    .error?.issues.map((issue) => issue.path.join('.'));

describe('billDueDate', () => {
  it('falls on the same day every month, or on the last one of a shorter month', () => {
    const bill = { day: 31, yearlyMonth: null };
    expect(billDueDate(bill, '2026-12')).toBe('2026-12-31');
    expect(billDueDate(bill, '2026-11')).toBe('2026-11-30');
    expect(billDueDate(bill, '2028-02')).toBe('2028-02-29');
    expect(billDueDate({ day: 5, yearlyMonth: null }, '2026-12')).toBe('2026-12-05');
  });

  it('falls in one month only for a yearly bill', () => {
    const bill = { day: 10, yearlyMonth: 3 };
    expect(billDueDate(bill, '2027-03')).toBe('2027-03-10');
    expect(billDueDate(bill, '2027-04')).toBeNull();
  });
});

describe('fixed bill inputs', () => {
  it('trims the description and is monthly, without a category, unless told otherwise', () => {
    expect(createFixedBillInput.parse(rent)).toMatchObject({
      description: 'Aluguel',
      yearlyMonth: null,
      categoryId: null,
    });
  });

  it('refuses empty descriptions, amounts that are not positive and impossible days', () => {
    expect(paths({ description: '  ' })).toEqual(['description']);
    expect(paths({ amount: { amount: '0', currency: 'BRL' } })).toEqual(['amount.amount']);
    expect(paths({ amount: { amount: '-1', currency: 'BRL' } })).toEqual(['amount.amount']);
    expect(paths({ amount: { amount: '1.005', currency: 'BRL' } })).toEqual(['amount.amount']);
    expect(paths({ day: 0 })).toEqual(['day']);
    expect(paths({ day: 32 })).toEqual(['day']);
    expect(paths({ day: 1.5 })).toEqual(['day']);
    expect(paths({ yearlyMonth: 13 })).toEqual(['yearlyMonth']);
    expect(paths({ paymentMethod: 'cheque' })).toEqual(['paymentMethod']);
  });

  it('refuses a change of nothing', () => {
    expect(updateFixedBillInput.safeParse({}).success).toBe(false);
    expect(updateFixedBillInput.parse({ categoryId: null })).toEqual({ categoryId: null });
  });
});
