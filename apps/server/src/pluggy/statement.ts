import {
  CURRENCIES,
  type Currency,
  isCurrency,
  isoDate,
  MICROS_PER_UNIT,
  Money,
  MoneyError,
} from '@finance-tracker/core';
import {
  cleanDescription,
  MAX_EXTERNAL_ID_LENGTH,
  type Statement,
  StatementError,
  type StatementRow,
} from '../imports/statement.ts';
import type { PluggyAccount, PluggyTransaction } from './client.ts';

/** A plain date, which Pluggy writes as midnight UTC. */
const MIDNIGHT_UTC = /^(\d{4}-\d{2}-\d{2})T00:00:00(?:\.0+)?Z$/;
const TIMESTAMP = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/;

// en-CA writes dates as YYYY-MM-DD.
const SAO_PAULO_DAY = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'America/Sao_Paulo',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

/**
 * The calendar day of a Pluggy timestamp: its own date when it is midnight UTC, which is how
 * Pluggy writes a plain date, and otherwise the day it was in São Paulo. Null when unreadable.
 */
export function transactionDay(timestamp: string): string | null {
  const plain = MIDNIGHT_UTC.exec(timestamp)?.[1];
  if (plain) return isoDate.safeParse(plain).success ? plain : null;
  const time = TIMESTAMP.test(timestamp) ? Date.parse(timestamp) : Number.NaN;
  return Number.isNaN(time) ? null : SAO_PAULO_DAY.format(time);
}

/** A row synced from Pluggy, which may still be pending. */
export interface SyncedRow extends StatementRow {
  externalId: string;
  pending: boolean;
  billPayment: boolean;
}

export interface SyncedStatement extends Statement {
  rows: SyncedRow[];
  /** Left out because they are in another currency and Pluggy has no amount in the account's. */
  unconverted: number;
}

/**
 * A converted amount, rounded to what the currency uses: a bill charges whole cents, while the
 * conversion can come with more digits. Halves round away from zero, as banks do.
 */
function parseConverted(amount: string, currency: Currency): Money {
  const [, sign, whole = '', fraction = ''] = /^(-?)(\d+)(?:\.(\d+))?$/.exec(amount) ?? [];
  if (whole === '') throw new MoneyError('Amount must be a decimal string');
  const { decimals } = CURRENCIES[currency];
  // One digit more than the currency has decides the rounding.
  const digits = BigInt(whole + fraction.slice(0, decimals + 1).padEnd(decimals + 1, '0'));
  const micros = ((digits + 5n) / 10n) * (MICROS_PER_UNIT / 10n ** BigInt(decimals));
  return Money.fromMicros(sign === '-' ? -micros : micros, currency);
}

/**
 * Turns an account's Pluggy transactions into statement rows, oldest first, signed like the
 * app's: card charges, which Pluggy sends as positive, become negative. Zero amounts are left
 * out and counted, as for files. A purchase in another currency has its amount in the account's;
 * while Pluggy doesn't have that, it is left out and counted too, since its amount is unknown.
 */
export function pluggyStatement(
  account: PluggyAccount,
  transactions: PluggyTransaction[],
): SyncedStatement {
  const currency = account.currency;
  if (!isCurrency(currency)) {
    throw new StatementError('unsupported_currency', 'The account is not in a supported currency');
  }
  const rows: SyncedRow[] = [];
  // Rows are chosen by their id, so each must name one transaction.
  const ids = new Set<string>();
  let skipped = 0;
  let unconverted = 0;
  transactions.forEach((transaction, position) => {
    const row = position + 1;
    const date = transactionDay(transaction.date);
    if (!date) throw new StatementError('invalid_row', `Transaction ${row} has no valid date`, row);
    const foreign = transaction.currency !== null && transaction.currency !== currency;
    const exact = foreign ? transaction.amountInAccountCurrency : transaction.amount;
    let amount: Money | null = null;
    try {
      if (exact !== null) {
        amount = foreign ? parseConverted(exact, currency) : Money.parse(exact, currency);
      }
    } catch {
      throw new StatementError('invalid_row', `Transaction ${row} has an invalid amount`, row);
    }
    if (amount && !amount.fitsCurrencyDecimals()) {
      throw new StatementError('invalid_row', `Transaction ${row} has too many decimals`, row);
    }
    if (transaction.id.length > MAX_EXTERNAL_ID_LENGTH) {
      throw new StatementError('invalid_row', `Transaction ${row} has too long an id`, row);
    }
    if (ids.has(transaction.id)) {
      throw new StatementError('invalid_row', `Transaction ${row} repeats an earlier id`, row);
    }
    ids.add(transaction.id);
    if (!amount) {
      unconverted += 1;
      return;
    }
    if (amount.isZero()) {
      skipped += 1;
      return;
    }
    rows.push({
      date,
      amount: account.kind === 'credit_card' ? amount.negate() : amount,
      description: cleanDescription(transaction.description),
      externalId: transaction.id,
      pending: transaction.pending,
      billPayment: transaction.billPayment,
    });
  });
  // Oldest first, keeping Pluggy's order within a day.
  rows.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  return { currency, rows, skipped, unconverted };
}
