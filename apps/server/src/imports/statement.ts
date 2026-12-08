import type { Currency, Money } from '@finance-tracker/core';

/** One transaction as a bank file lists it, before anything is saved. */
export interface StatementRow {
  /** A calendar day such as "2026-12-07", as the bank wrote it. */
  date: string;
  /** Signed like transactions: money coming in is positive. Never zero. */
  amount: Money;
  /** Trimmed, with runs of spaces made one, and at most 200 characters. */
  description: string;
  /** The bank's own id for the transaction, when the file has one. */
  externalId: string | null;
}

/** What a bank file says happened in one account. */
export interface Statement {
  currency: Currency;
  /** In the order the file lists them. */
  rows: StatementRow[];
  /** Rows left out because their amount is zero, so they moved no money. */
  skipped: number;
}

export type StatementErrorCode =
  | 'unknown_format'
  | 'no_statement'
  | 'several_statements'
  | 'unsupported_currency'
  | 'invalid_row';

/**
 * A file that cannot be read. Its message says what is wrong and where, never what the file
 * contains, so it can be shown or logged without leaking financial data.
 */
export class StatementError extends Error {
  override name = 'StatementError';
  readonly code: StatementErrorCode;
  /** For an invalid row: its position among the file's transactions, from 1. */
  readonly row: number | undefined;

  constructor(code: StatementErrorCode, message: string, row?: number) {
    super(message);
    this.code = code;
    this.row = row;
  }
}

/** The most an external id may have. Longer ones are refused, never cut, since they identify. */
export const MAX_EXTERNAL_ID_LENGTH = 255;

const MAX_DESCRIPTION_LENGTH = 200;

/**
 * Makes bank text fit a transaction's description: trimmed, runs of whitespace made one space,
 * and cut to 200 characters without splitting a character in two.
 */
export function cleanDescription(text: string): string {
  let clean = text.replace(/\s+/g, ' ').trim();
  if (clean.length > MAX_DESCRIPTION_LENGTH) {
    clean = clean.slice(0, MAX_DESCRIPTION_LENGTH);
    // A cut between the two halves of an emoji would leave half of it.
    if (/[\uD800-\uDBFF]$/.test(clean)) clean = clean.slice(0, -1);
    clean = clean.trimEnd();
  }
  return clean;
}
