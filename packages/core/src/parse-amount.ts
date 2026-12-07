import { CURRENCIES, type Currency, Money, MoneyError } from './money.ts';

const symbols = new Map<Currency, string>();

/** The short symbol shown before amounts, such as "R$". */
function currencySymbol(currency: Currency): string {
  let symbol = symbols.get(currency);
  if (symbol === undefined) {
    const parts = new Intl.NumberFormat('en', {
      style: 'currency',
      currency,
      currencyDisplay: 'narrowSymbol',
    }).formatToParts(0);
    symbol = parts.find((part) => part.type === 'currency')?.value ?? currency;
    symbols.set(currency, symbol);
  }
  return symbol;
}

/**
 * Reads an amount the way people type it, in Brazilian or English style: "1.234,56",
 * "1,234.56", "1234,5", "R$ 42" or "-R$ 0,50". Returns null when the text is not clearly one
 * amount, so the form can ask again instead of guessing.
 *
 * The last "," or "." is the decimal separator when it has at most the currency's decimal
 * places after it. Any other separators must split the whole part into groups of three, so
 * "1.234" is one thousand two hundred thirty-four in both styles (BRL has only 2 decimals).
 */
export function parseAmount(text: string, currency: Currency): Money | null {
  const compact = text.replace(/\s/g, '').replace(currencySymbol(currency), '');
  const match = /^(-?)([\d.,]+)$/.exec(compact);
  if (!match) return null;
  const [, sign = '', number = ''] = match;

  let whole = number;
  let fraction = '';
  const last = Math.max(number.lastIndexOf(','), number.lastIndexOf('.'));
  const afterLast = number.slice(last + 1);
  if (last >= 0 && afterLast.length >= 1 && afterLast.length <= CURRENCIES[currency].decimals) {
    whole = number.slice(0, last);
    fraction = afterLast;
  }

  if (/[.,]/.test(whole)) {
    // Thousands groups: one kind of separator, different from the decimal one, and no
    // leading zero, so "0,123" is refused rather than read as 123.
    const grouped = /^[1-9]\d{0,2}(?:([.,])\d{3})(?:\1\d{3})*$/.exec(whole);
    if (!grouped || (fraction && grouped[1] === number[last])) return null;
    whole = whole.replace(/[.,]/g, '');
  }

  try {
    return Money.parse(`${sign}${whole || '0'}${fraction ? `.${fraction}` : ''}`, currency);
  } catch (error) {
    // Too large to store.
    if (error instanceof MoneyError) return null;
    throw error;
  }
}
