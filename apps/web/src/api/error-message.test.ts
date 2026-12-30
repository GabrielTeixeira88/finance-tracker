import i18n from 'i18next';
import { describe, expect, it } from 'vitest';
import { changeLanguage } from '../i18n/index.ts';
import { ptBR } from '../i18n/locales/pt-BR.ts';
import { ApiError, NetworkError } from './client.ts';
import { errorMessage } from './error-message.ts';

const t = i18n.t;

describe('errorMessage', () => {
  it('translates error codes the app knows', () => {
    const error = new ApiError(409, 'account_name_taken', 'Another account has that name');

    expect(errorMessage(error, t)).toBe('Já existe uma conta com esse nome.');
    expect(errorMessage(new ApiError(409, 'category_name_taken', 'Taken'), t)).toBe(
      'Já existe uma categoria desse tipo com esse nome.',
    );
    expect(errorMessage(new ApiError(422, 'account_archived', 'Archived'), t)).toBe(
      'Essa conta está arquivada. Reative-a para lançar nela.',
    );
  });

  it('uses every message written for a code', () => {
    const { network, unexpected, ...byCode } = ptBR.errors;
    for (const [code, message] of Object.entries(byCode)) {
      expect(errorMessage(new ApiError(422, code, 'Refused'), t)).toBe(message);
    }
    expect([network, unexpected]).not.toContain('');
  });

  it('says when the server cannot be reached', () => {
    expect(errorMessage(new NetworkError(), t)).toBe(
      'Não foi possível falar com o servidor. Verifique se ele está rodando.',
    );
  });

  it('falls back to a general message for anything else', () => {
    const general = 'Algo deu errado. Tente de novo.';

    expect(errorMessage(new ApiError(500, 'internal_error', 'Something went wrong'), t)).toBe(
      general,
    );
    expect(errorMessage(new Error('boom'), t)).toBe(general);
    expect(errorMessage('boom', t)).toBe(general);
  });

  it('follows the chosen language', async () => {
    await changeLanguage('en');

    expect(errorMessage(new ApiError(404, 'not_found', 'Account not found'), t)).toBe(
      'We couldn’t find that item.',
    );
  });
});
