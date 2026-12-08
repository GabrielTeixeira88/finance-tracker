import { isCurrency, isoDate, Money } from '@finance-tracker/core';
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
}

export interface SyncedStatement extends Statement {
  rows: SyncedRow[];
}

/**
 * Turns an account's Pluggy transactions into statement rows, oldest first, signed like the
 * app's: card charges, which Pluggy sends as positive, become negative. Zero amounts are left
 * out and counted, as for files.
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
  transactions.forEach((transaction, position) => {
    const row = position + 1;
    const date = transactionDay(transaction.date);
    if (!date) throw new StatementError('invalid_row', `Transaction ${row} has no valid date`, row);
    let amount: Money;
    try {
      amount = Money.parse(transaction.amount, currency);
    } catch {
      throw new StatementError('invalid_row', `Transaction ${row} has an invalid amount`, row);
    }
    if (!amount.fitsCurrencyDecimals()) {
      throw new StatementError('invalid_row', `Transaction ${row} has too many decimals`, row);
    }
    if (transaction.id.length > MAX_EXTERNAL_ID_LENGTH) {
      throw new StatementError('invalid_row', `Transaction ${row} has too long an id`, row);
    }
    if (ids.has(transaction.id)) {
      throw new StatementError('invalid_row', `Transaction ${row} repeats an earlier id`, row);
    }
    ids.add(transaction.id);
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
    });
  });
  // Oldest first, keeping Pluggy's order within a day.
  rows.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  return { currency, rows, skipped };
}
