import { describe, expect, it } from 'vitest';
import { createImportInput, importFileInput, MAX_IMPORT_FILE_BYTES } from './imports.ts';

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

describe('createImportInput', () => {
  it('takes the chosen rows, each as itself or as a transfer', () => {
    const input = { ...valid, rows: [{ index: 0 }, { index: 2, transferAccountId: 'a2' }] };

    expect(createImportInput.parse(input).rows).toEqual(input.rows);
  });

  it.each([
    ['no rows', []],
    ['a row twice', [{ index: 1 }, { index: 1 }]],
    ['a negative index', [{ index: -1 }]],
    ['a fractional index', [{ index: 1.5 }]],
    ['an empty transfer account', [{ index: 0, transferAccountId: '' }]],
    ['an unknown field', [{ index: 0, categoryId: 'c1' }]],
  ])('refuses %s', (_, rows) => {
    expect(createImportInput.safeParse({ ...valid, rows }).success).toBe(false);
  });
});
