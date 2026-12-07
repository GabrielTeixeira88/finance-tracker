import { openTestApp } from '@finance-tracker/server/test-support';
import { describe, expect, it } from 'vitest';
import { ApiError, createApi, NetworkError } from './client.ts';

function realApi() {
  const app = openTestApp();
  return createApi((path, init) => Promise.resolve(app.request(path, init)));
}

describe('createApi', () => {
  it('creates, lists and updates accounts on the real API', async () => {
    const api = realApi();

    const created = await api.accounts.create({ name: ' Nubank ', type: 'checking' });
    await api.accounts.create({ name: 'Carteira', type: 'cash' });
    const archived = await api.accounts.update(created.id, { archived: true });

    expect(created).toMatchObject({ name: 'Nubank', type: 'checking', currency: 'BRL' });
    expect(archived.archived).toBe(true);
    expect((await api.accounts.list()).map((a) => a.name)).toEqual(['Carteira']);
    expect((await api.accounts.list({ includeArchived: true })).map((a) => a.name)).toEqual([
      'Carteira',
      'Nubank',
    ]);
    expect(await api.accounts.get(created.id)).toEqual(archived);
  });

  it('turns error answers into an ApiError with their code', async () => {
    const api = realApi();
    await api.accounts.create({ name: 'Nubank', type: 'checking' });

    const error = await api.accounts.create({ name: 'nubank', type: 'checking' }).catch((e) => e);

    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ status: 409, code: 'account_name_taken' });
  });

  it('keeps the list of invalid fields', async () => {
    const api = realApi();

    const error = await api.accounts.create({ name: '', type: 'checking' }).catch((e) => e);

    expect(error).toMatchObject({ status: 400, code: 'invalid_input' });
    expect(error.issues.map((issue: { path: string }) => issue.path)).toEqual(['name']);
  });

  it('reports a NetworkError when the server cannot be reached', async () => {
    const api = createApi(() => Promise.reject(new TypeError('Failed to fetch')));

    await expect(api.accounts.list()).rejects.toBeInstanceOf(NetworkError);
  });

  it('reports an unexpected answer that is not the usual error shape', async () => {
    const api = createApi(() => Promise.resolve(new Response('Bad gateway', { status: 502 })));

    await expect(api.accounts.list()).rejects.toMatchObject({
      status: 502,
      code: 'unexpected_response',
    });
  });
});
