import { describe, expect, it } from 'vitest';
import { decodeFile } from './decode-file.ts';

describe('decodeFile', () => {
  it('reads UTF-8', () => {
    expect(decodeFile(new TextEncoder().encode('Pão de açúcar'))).toBe('Pão de açúcar');
  });

  it('drops a byte order mark', () => {
    const bytes = new Uint8Array([0xef, 0xbb, 0xbf, ...new TextEncoder().encode('<OFX>')]);

    expect(decodeFile(bytes)).toBe('<OFX>');
  });

  it('reads Windows-1252 when the file is not valid UTF-8', () => {
    // "Pão" and "€" in Windows-1252: a single byte each for ã and €.
    const bytes = new Uint8Array([0x50, 0xe3, 0x6f, 0x20, 0x80]);

    expect(decodeFile(bytes)).toBe('Pão €');
  });

  it('reads an ArrayBuffer, as a File gives', () => {
    expect(decodeFile(new TextEncoder().encode('Café').buffer)).toBe('Café');
  });
});
