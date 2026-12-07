import { Hono } from 'hono';
import { HTTPException } from 'hono/http-exception';
import { describe, expect, it, vi } from 'vitest';
import {
  AppError,
  type ErrorBody,
  handleError,
  handleNotFound,
  parseBody,
  parseQuery,
} from './errors.ts';

/** Accepts `{ name: string }`, like a tiny Zod schema. */
const nameSchema = {
  safeParse(data: unknown) {
    if (typeof data === 'object' && data !== null && 'name' in data) {
      if (typeof data.name === 'string')
        return { success: true as const, data: { name: data.name } };
    }
    return {
      success: false as const,
      error: { issues: [{ path: ['owner', 'name'], message: 'Expected a string' }] },
    };
  },
};

function testApp() {
  const app = new Hono()
    .get('/conflict', () => {
      throw new AppError(409, 'name_taken', 'That name is taken');
    })
    .get('/crash', () => {
      throw new Error('secret internal detail');
    })
    .get('/teapot', () => {
      throw new HTTPException(418, { message: 'Short and stout' });
    })
    .post('/echo', async (c) => c.json(await parseBody(c, nameSchema)))
    .get('/search', (c) => c.json(parseQuery(c, nameSchema)));
  app.onError(handleError);
  app.notFound(handleNotFound);
  return app;
}

function post(body: string) {
  return testApp().request('/echo', { method: 'POST', body });
}

describe('handleError', () => {
  it('reports expected errors with their status and code', async () => {
    const response = await testApp().request('/conflict');

    expect(response.status).toBe(409);
    expect(await response.json()).toEqual({
      error: { code: 'name_taken', message: 'That name is taken' },
    });
  });

  it('hides the details of unexpected errors', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});

    const response = await testApp().request('/crash');

    expect(response.status).toBe(500);
    expect(await response.json()).toEqual({
      error: { code: 'internal_error', message: 'Something went wrong' },
    });
    expect(log).toHaveBeenCalledOnce();
  });

  it('keeps the status of Hono HTTP exceptions', async () => {
    const response = await testApp().request('/teapot');

    expect(response.status).toBe(418);
    expect(await response.json()).toEqual({
      error: { code: 'http_error', message: 'Short and stout' },
    });
  });

  it('answers unknown routes with JSON', async () => {
    const response = await testApp().request('/nowhere');

    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({
      error: { code: 'not_found', message: 'Route not found' },
    });
  });
});

describe('parseBody', () => {
  it('returns the validated body', async () => {
    const response = await post('{"name":"Nubank"}');

    expect(await response.json()).toEqual({ name: 'Nubank' });
  });

  it('rejects malformed JSON', async () => {
    const response = await post('{"name":');

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({
      error: { code: 'invalid_json', message: 'The request body must be valid JSON' },
    });
  });

  it('lists the invalid fields', async () => {
    const response = await post('{"name":42}');

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({
      error: {
        code: 'invalid_input',
        message: 'The request has invalid fields',
        issues: [{ path: 'owner.name', message: 'Expected a string' }],
      },
    });
  });
});

describe('parseQuery', () => {
  it('validates the query string', async () => {
    const valid = await testApp().request('/search?name=Nubank&name=ignored');
    const invalid = await testApp().request('/search');

    expect(await valid.json()).toEqual({ name: 'Nubank' });
    expect(invalid.status).toBe(400);
    expect(((await invalid.json()) as ErrorBody).error.code).toBe('invalid_input');
  });
});
