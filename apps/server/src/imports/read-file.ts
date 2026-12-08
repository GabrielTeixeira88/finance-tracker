import type { ImportFormat } from '@finance-tracker/core';
import { parseOfx } from './ofx.ts';
import { type Statement, StatementError } from './statement.ts';

export interface BankFile {
  format: ImportFormat;
  statement: Statement;
}

/** Reads a bank file in whichever supported format its contents show. */
export function readBankFile(content: string): BankFile {
  if (/<OFX>/i.test(content)) return { format: 'ofx', statement: parseOfx(content) };
  throw new StatementError('unknown_format', 'The file is not in a format the import reads');
}
