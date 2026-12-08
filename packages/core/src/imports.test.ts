import { describe, expect, it } from 'vitest';
import { importFileInput, MAX_IMPORT_FILE_BYTES } from './imports.ts';

const valid = { accountId: 'a1', fileName: ' extrato.ofx ', content: '<OFX>' };

describe('importFileInput', () => {
  it('accepts a file for an account, trimming its name', () => {
    expect(importFileInput.parse(valid)).toEqual({ ...valid, fileName: 'extrato.ofx' });
  });

  it.each([
    ['an empty file', { content: '' }],
    ['a file over 2 MB', { content: 'x'.repeat(MAX_IMPORT_FILE_BYTES + 1) }],
    ['a blank file name', { fileName: '  ' }],
    ['a file name over 255 characters', { fileName: `${'a'.repeat(252)}.ofx` }],
    ['no account', { accountId: '' }],
    ['an unknown field', { format: 'ofx' }],
  ])('refuses %s', (_, change) => {
    expect(importFileInput.safeParse({ ...valid, ...change }).success).toBe(false);
  });
});
