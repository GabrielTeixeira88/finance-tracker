import { describe, expect, it } from 'vitest';
import { idGenerator, newId } from './ids.ts';

const UUID_V7 = /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

/** A generator whose "random" ids come from a list. */
const fromList = (...ids: string[]) => idGenerator(() => ids.shift() ?? '');

describe('newId', () => {
  it('makes unique UUIDv7 ids that sort in the order they were made', () => {
    // Thousands of ids share each millisecond here, which is when Node's own order breaks.
    const ids = Array.from({ length: 5000 }, () => newId());

    expect(ids.every((id) => UUID_V7.test(id))).toBe(true);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids.toSorted()).toEqual(ids);
  });
});

describe('idGenerator', () => {
  it('keeps an id that already sorts last', () => {
    const next = fromList(
      '01a251a9-63e8-73a5-a975-ff78f4b7ffe9',
      '01a251a9-63e9-7000-8000-000000000000',
    );

    expect([next(), next()]).toEqual([
      '01a251a9-63e8-73a5-a975-ff78f4b7ffe9',
      '01a251a9-63e9-7000-8000-000000000000',
    ]);
  });

  it('continues from the previous id when a new one would sort before it', () => {
    const next = fromList(
      '01a251a9-63e8-7b68-94ef-7dd4e7b7067f',
      '01a251a9-63e8-73a5-a975-ff78f4b7ffe9',
      '01a251a9-63e8-7b68-94ef-ffffffffffff',
      '01a251a9-63e8-7000-8000-000000000000',
    );

    expect([next(), next(), next(), next()]).toEqual([
      '01a251a9-63e8-7b68-94ef-7dd4e7b7067f',
      '01a251a9-63e8-7b68-94ef-7dd4e7b70680',
      '01a251a9-63e8-7b68-94ef-ffffffffffff',
      '01a251a9-63e8-7b68-94f0-000000000000',
    ]);
  });

  it('refuses to change the version or variant bits', () => {
    const next = fromList(
      '01a251a9-63e8-7b68-bfff-ffffffffffff',
      '01a251a9-63e8-7000-8000-000000000000',
    );
    next();

    expect(next).toThrow('Ran out of ids');
  });
});
