import { type AccountType, Money } from '@finance-tracker/core';
import { describe, expect, it } from 'vitest';
import { isBillPayment } from './bill-payment.ts';

const isPayment = (
  description: string,
  amount: string,
  accountType: AccountType,
  billPayment?: boolean,
) =>
  isBillPayment(
    {
      date: '2026-11-10',
      amount: Money.parse(amount, 'BRL'),
      description,
      externalId: null,
      ...(billPayment === undefined ? {} : { billPayment }),
    },
    accountType,
  );

describe('isBillPayment', () => {
  it.each(['Pagamento recebido', 'PAGTO. POR DEB EM C/C', 'PGTO FATURA', 'Pagamentos Validos'])(
    'takes "%s" coming into a card as its bill being paid',
    (description) => {
      expect(isPayment(description, '300.00', 'credit_card')).toBe(true);
    },
  );

  it.each([
    ['Estorno de pagamento', '30.00'],
    ['Loja Fictícia', '30.00'],
    ['PAG*LojaFicticia', '30.00'],
    ['Pagamento Loja Fictícia', '-30.00'],
  ])('does not take "%s" of %s on a card as one', (description, amount) => {
    expect(isPayment(description, amount, 'credit_card')).toBe(false);
  });

  it.each(['Pagamento de fatura', 'PAG FATURA CARTAO', 'Fatura paga Visa', 'Fatura do cartão'])(
    'takes "%s" leaving another account as a card bill being paid',
    (description) => {
      expect(isPayment(description, '-300.00', 'checking')).toBe(true);
    },
  );

  it.each([
    ['Pagamento de boleto', '-300.00'],
    ['Compra com cartão de débito', '-30.00'],
    ['Estorno de pagamento de fatura', '-30.00'],
    ['Pagamento de fatura', '300.00'],
  ])('does not take "%s" of %s in another account as one', (description, amount) => {
    expect(isPayment(description, amount, 'checking')).toBe(false);
  });

  it('believes the source, except on money going the other way', () => {
    expect(isPayment('Crédito', '300.00', 'credit_card', true)).toBe(true);
    expect(isPayment('Débito', '-300.00', 'checking', true)).toBe(true);
    expect(isPayment('Crédito', '-300.00', 'credit_card', true)).toBe(false);
  });
});
