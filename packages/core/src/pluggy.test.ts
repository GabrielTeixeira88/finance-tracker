import { describe, expect, it } from 'vitest';
import { createSyncInput, MAX_SYNC_DAYS, syncPreviewInput } from './pluggy.ts';

const range = { accountId: 'a1', from: '2026-11-01', to: '2026-11-30' };

describe('syncPreviewInput', () => {
  it('takes an account and the days to sync', () => {
    expect(syncPreviewInput.parse(range)).toEqual(range);
    expect(syncPreviewInput.parse({ ...range, to: range.from })).toEqual({
      ...range,
      to: range.from,
    });
  });

  it(`takes at most ${MAX_SYNC_DAYS} days`, () => {
    // 2028 is a leap year: 2028-01-01 to 2028-12-31 is 366 days.
    const year = { ...range, from: '2028-01-01', to: '2028-12-31' };
    expect(syncPreviewInput.safeParse(year).success).toBe(true);

    const result = syncPreviewInput.safeParse({ ...year, to: '2029-01-01' });
    expect(result.error?.issues.map((issue) => issue.path)).toEqual([['to']]);
  });

  it.each([
    ['days in the wrong order', { from: '2026-11-30', to: '2026-11-01' }],
    ['a day that does not exist', { to: '2026-11-31' }],
    ['no account', { accountId: '' }],
    ['an unknown field', { rows: [] }],
  ])('refuses %s', (_, change) => {
    expect(syncPreviewInput.safeParse({ ...range, ...change }).success).toBe(false);
  });
});

describe('createSyncInput', () => {
  it("takes the chosen rows by Pluggy's id, each as itself or as a transfer", () => {
    const rows = [{ externalId: 'tx-1' }, { externalId: 'tx-2', transferAccountId: 'a2' }];

    expect(createSyncInput.parse({ ...range, rows })).toEqual({ ...range, rows });
  });

  it.each([
    ['no rows', []],
    ['a row twice', [{ externalId: 'tx-1' }, { externalId: 'tx-1' }]],
    ['an empty id', [{ externalId: '' }]],
    ['an id over 255 characters', [{ externalId: 'x'.repeat(256) }]],
    ['a row by index', [{ index: 0 }]],
  ])('refuses %s', (_, rows) => {
    expect(createSyncInput.safeParse({ ...range, rows }).success).toBe(false);
  });

  it('checks the days as a preview does', () => {
    const rows = [{ externalId: 'tx-1' }];

    expect(createSyncInput.safeParse({ ...range, from: '2026-12-01', rows }).success).toBe(false);
  });
});
