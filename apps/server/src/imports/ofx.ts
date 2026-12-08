import { isCurrency, isoDate, Money, MoneyError } from '@finance-tracker/core';
import {
  cleanDescription,
  MAX_EXTERNAL_ID_LENGTH,
  type Statement,
  StatementError,
  type StatementRow,
} from './statement.ts';

// OFX comes in two forms. Version 1 is SGML: a header of KEY:VALUE lines, then tags where a
// value often has no closing tag ("<TRNAMT>-45.90" up to the next tag). Version 2 is XML, with
// every tag closed. Groups of values, such as a transaction, are closed in both, and a value
// never contains "<", so both are read the same way: a group is the text between its opening
// and closing tags, and a value is the text after its tag, up to the next one.

const STATEMENT = /<(STMTRS|CCSTMTRS)>/gi;
const TRANSACTION = /<STMTTRN>([\s\S]*?)<\/STMTTRN>/gi;

const ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
};

function decodeEntities(text: string): string {
  return text.replace(/&(#x[0-9a-f]+|#[0-9]+|[a-z]+);/gi, (entity, name: string) => {
    if (name.startsWith('#')) {
      const code =
        name[1] === 'x' || name[1] === 'X'
          ? Number.parseInt(name.slice(2), 16)
          : Number(name.slice(1));
      return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : entity;
    }
    return ENTITIES[name.toLowerCase()] ?? entity;
  });
}

/** The value of the first `<name>` in `text`, decoded and trimmed; undefined without one. */
function value(text: string, name: string): string | undefined {
  const match = new RegExp(`<${name}>([^<]*)`, 'i').exec(text);
  return match ? decodeEntities(match[1] ?? '').trim() : undefined;
}

/** A DTPOSTED such as "20261207120000[-3:BRT]" as the day it names: "2026-12-07". */
function readDay(posted: string | undefined, row: number): string {
  const match = /^(\d{4})(\d{2})(\d{2})/.exec(posted ?? '');
  const day = match ? `${match[1]}-${match[2]}-${match[3]}` : '';
  if (!isoDate.safeParse(day).success) {
    throw new StatementError('invalid_row', 'DTPOSTED is not a valid date', row);
  }
  return day;
}

/** A TRNAMT such as "-45.90". Some banks write "-45,90" or "+45.90", which are read too. */
function readAmount(text: string | undefined, currency: Statement['currency'], row: number) {
  let decimal = (text ?? '').replace(/^\+/, '');
  if (/^-?\d+,\d+$/.test(decimal)) decimal = decimal.replace(',', '.');
  let amount: Money;
  try {
    amount = Money.parse(decimal, currency);
  } catch (error) {
    if (!(error instanceof MoneyError)) throw error;
    throw new StatementError('invalid_row', 'TRNAMT is not a decimal amount', row);
  }
  if (!amount.fitsCurrencyDecimals()) {
    throw new StatementError(
      'invalid_row',
      `TRNAMT has more decimal places than ${currency} uses`,
      row,
    );
  }
  return amount;
}

function readExternalId(text: string | undefined, row: number): string | null {
  if (!text) return null;
  if (text.length > MAX_EXTERNAL_ID_LENGTH) {
    throw new StatementError('invalid_row', 'FITID is too long', row);
  }
  return text;
}

/** NAME and MEMO, each said once: banks often repeat one in the other, or leave one out. */
function readDescription(block: string): string {
  const parts = [value(block, 'NAME'), value(block, 'MEMO')]
    .map((part) => cleanDescription(part ?? ''))
    .filter((part, index, all) => part !== '' && all.indexOf(part) === index);
  return cleanDescription(parts.join(' - '));
}

/**
 * Reads the transactions of an OFX file with one bank or credit card statement. Amounts keep
 * the file's sign: on a card statement a purchase is negative, like an expense.
 */
export function parseOfx(text: string): Statement {
  if (!/<OFX>/i.test(text)) {
    throw new StatementError('unknown_format', 'The file is not OFX');
  }
  const statements = [...text.matchAll(STATEMENT)];
  if (statements.length === 0) {
    throw new StatementError('no_statement', 'The file has no bank or credit card statement');
  }
  if (statements.length > 1) {
    throw new StatementError(
      'several_statements',
      'The file has statements for several accounts; export one account at a time',
    );
  }

  const currency = value(text, 'CURDEF')?.toUpperCase();
  if (!isCurrency(currency)) {
    throw new StatementError(
      'unsupported_currency',
      'The statement is not in a supported currency',
    );
  }

  const rows: StatementRow[] = [];
  const seenIds = new Set<string>();
  let skipped = 0;
  for (const [index, match] of [...text.matchAll(TRANSACTION)].entries()) {
    const block = match[1] ?? '';
    const row = index + 1;
    const amount = readAmount(value(block, 'TRNAMT'), currency, row);
    const date = readDay(value(block, 'DTPOSTED'), row);
    const externalId = readExternalId(value(block, 'FITID'), row);
    // Only one transaction of an account can keep an id, so the file must not repeat one.
    if (externalId !== null) {
      if (seenIds.has(externalId)) {
        throw new StatementError('invalid_row', 'FITID repeats an earlier row', row);
      }
      seenIds.add(externalId);
    }
    // A zero amount moves no money, and a transaction cannot be zero.
    if (amount.isZero()) {
      skipped++;
      continue;
    }
    rows.push({ date, amount, description: readDescription(block), externalId });
  }
  return { currency, rows, skipped };
}
