import { describe, expect, it } from 'vitest';
import { formatFileSize } from './format-size.ts';

// Intl separates the number from its unit with a no-break space.
const plain = (text: string) => text.replaceAll(String.fromCharCode(0xa0), ' ');

describe('formatFileSize', () => {
  it.each([
    [90_112, '88 kB'],
    [100, '1 kB'],
    [1_572_864, '1,5 MB'],
    [10 * 1024 * 1024, '10 MB'],
  ])('formats %i bytes as %s in Portuguese', (bytes, expected) => {
    expect(plain(formatFileSize(bytes, 'pt-BR'))).toBe(expected);
  });

  it('uses the language’s decimal mark', () => {
    expect(plain(formatFileSize(1_572_864, 'en'))).toBe('1.5 MB');
  });
});
