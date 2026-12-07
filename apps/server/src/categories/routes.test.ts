import type { Category } from '@finance-tracker/core';
import { describe, expect, it } from 'vitest';
import { createApp } from '../app.ts';
import type { ErrorBody } from '../errors.ts';
import { openMigratedTestDatabase } from '../test-support.ts';

function setup() {
  const { db } = openMigratedTestDatabase();
  const app = createApp({ db });

  async function call<T>(method: string, path: string, body?: unknown) {
    const response = await app.request(`/api/categories${path}`, {
      method,
      headers: { 'content-type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    return { status: response.status, body: (await response.json()) as T };
  }

  async function create(name: string, kind = 'expense') {
    return (await call<Category>('POST', '', { name, kind })).body;
  }

  async function names(query = '') {
    return (await call<Category[]>('GET', query)).body.map((c) => `${c.kind}:${c.name}`);
  }

  return { call, create, names };
}

describe('POST /api/categories', () => {
  it('creates a category', async () => {
    const { call } = setup();

    const { status, body } = await call<Category>('POST', '', {
      name: ' Mercado ',
      kind: 'expense',
    });

    expect(status).toBe(201);
    expect(body).toEqual({
      id: expect.stringMatching(/^[0-9a-f-]{36}$/),
      name: 'Mercado',
      kind: 'expense',
      archived: false,
      createdAt: expect.any(String),
      updatedAt: body.createdAt,
    });
  });

  it('lists the invalid fields', async () => {
    const { call } = setup();

    const { status, body } = await call<ErrorBody>('POST', '', { name: '', kind: 'transfer' });

    expect(status).toBe(400);
    expect(body.error.issues?.map((issue) => issue.path)).toEqual(['name', 'kind']);
  });

  it('refuses a repeated name within the same kind', async () => {
    const { call, create } = setup();
    await create('Outros', 'expense');

    const { status, body } = await call<ErrorBody>('POST', '', { name: 'outros', kind: 'expense' });

    expect(status).toBe(409);
    expect(body.error.code).toBe('category_name_taken');
  });

  it('allows the same name for expenses and income', async () => {
    const { call, create } = setup();
    await create('Outros', 'expense');

    const { status } = await call('POST', '', { name: 'Outros', kind: 'income' });

    expect(status).toBe(201);
  });
});

describe('GET /api/categories', () => {
  it('lists expenses first, then income, each by name', async () => {
    const { create, names } = setup();
    await create('Salário', 'income');
    await create('transporte');
    await create('Mercado');

    expect(await names()).toEqual(['expense:Mercado', 'expense:transporte', 'income:Salário']);
  });

  it('filters by kind', async () => {
    const { create, names } = setup();
    await create('Mercado');
    await create('Salário', 'income');

    expect(await names('?kind=income')).toEqual(['income:Salário']);
  });

  it('rejects an unknown kind', async () => {
    const { call } = setup();

    const { status, body } = await call<ErrorBody>('GET', '?kind=transfer');

    expect(status).toBe(400);
    expect(body.error.issues).toEqual([
      { path: 'kind', message: 'Expected "expense" or "income"' },
    ]);
  });

  it('includes archived categories only when asked', async () => {
    const { call, create, names } = setup();
    const old = await create('Cigarro');
    await create('Mercado');
    await call('PATCH', `/${old.id}`, { archived: true });

    expect(await names()).toEqual(['expense:Mercado']);
    expect(await names('?includeArchived=true')).toEqual(['expense:Mercado', 'expense:Cigarro']);
  });
});

describe('GET /api/categories/:id', () => {
  it('returns one category or 404', async () => {
    const { call, create } = setup();
    const category = await create('Mercado');

    expect(await call<Category>('GET', `/${category.id}`)).toEqual({ status: 200, body: category });
    expect((await call('GET', '/missing')).status).toBe(404);
  });
});

describe('PATCH /api/categories/:id', () => {
  it('renames and archives', async () => {
    const { call, create } = setup();
    const category = await create('Mercado');

    const { body } = await call<Category>('PATCH', `/${category.id}`, {
      name: 'Supermercado',
      archived: true,
    });

    expect(body).toMatchObject({ id: category.id, name: 'Supermercado', archived: true });
  });

  it('refuses to take a name already used in the same kind', async () => {
    const { call, create } = setup();
    await create('Mercado');
    const other = await create('Feira');

    expect((await call('PATCH', `/${other.id}`, { name: 'MERCADO' })).status).toBe(409);
  });

  it('refuses to change the kind', async () => {
    const { call, create } = setup();
    const category = await create('Mercado');

    const { status } = await call('PATCH', `/${category.id}`, { kind: 'income' });

    expect(status).toBe(400);
  });
});
