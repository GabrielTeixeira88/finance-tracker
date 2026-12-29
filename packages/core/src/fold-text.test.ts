import { describe, expect, it } from 'vitest';
import { foldText } from './fold-text.ts';

describe('foldText', () => {
  it('leaves out accents and case', () => {
    expect(foldText('Padaria PÃO de Açúcar')).toBe('padaria pao de acucar');
  });

  it('reads an accent written apart from its letter the same way', () => {
    expect(foldText('Pa\u0303o')).toBe(foldText('Pão'));
  });

  it('keeps everything else', () => {
    expect(foldText('99*Uber - 50%_off')).toBe('99*uber - 50%_off');
  });
});
