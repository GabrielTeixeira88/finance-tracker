import type { AccountType } from '@finance-tracker/core';
import type { StatementRow } from './statement.ts';

/** Upper case without accents, as banks write some descriptions and not others. */
const plain = (text: string) =>
  text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toUpperCase();

/** "Pagamento recebido", "PAGTO. POR DEB EM C/C". */
const PAYMENT = /\b(PAGAMENTOS?|PAGTO|PGTO)\b/;
/** Money back for a purchase, whatever else it says. */
const REVERSAL = /\b(ESTORNO|CANCELAMENTO|DEVOLUCAO|REEMBOLSO)\b/;
/** "Pagamento de fatura", "FATURA PAGA VISA", "PAG FATURA CARTAO". */
const BILL = /\bFATURA\b/;
const PAID_OR_CARD = /\b(PAG[A-Z]*|PGTO|CARTAO)\b/;

/**
 * Whether a row looks like a credit card's bill being paid, seen from either side: money coming
 * into a card as a payment, or leaving another account for a card's bill. It is neither income
 * nor spending, since the card's purchases are the spending, so the person is asked which
 * account is on the other side. `known` says what the source itself calls it.
 */
export function isBillPayment(
  { amount, description, billPayment: known = false }: StatementRow & { billPayment?: boolean },
  accountType: AccountType,
): boolean {
  const text = plain(description);
  if (accountType === 'credit_card') {
    return amount.isPositive() && (known || (PAYMENT.test(text) && !REVERSAL.test(text)));
  }
  if (!amount.isNegative()) return false;
  return known || (BILL.test(text) && PAID_OR_CARD.test(text) && !REVERSAL.test(text));
}
