import { describe, expect, it } from 'vitest';
import { cashFlowQuery, MAX_CASH_FLOW_MONTHS, spendingQuery } from './reports.ts';

describe('cashFlowQuery', () => {
  const paths = (query: unknown) => {
    const result = cashFlowQuery.safeParse(query);
    return result.success ? [] : result.error.issues.map((issue) => issue.path.join('.'));
  };

  it('reads a range of months', () => {
    expect(cashFlowQuery.parse({ from: '2026-07', to: '2026-12' })).toEqual({
      from: '2026-07',
      to: '2026-12',
    });
    expect(paths({ from: '2026-12', to: '2026-12' })).toEqual([]);
  });

  it('needs both ends, in order', () => {
    expect(paths({ from: '2026-12' })).toEqual(['to']);
    expect(paths({ from: '2026-12', to: '2026-11' })).toEqual(['to']);
    expect(paths({ from: '2026-1', to: '2026-12' })).toEqual(['from']);
  });

  it(`covers at most ${MAX_CASH_FLOW_MONTHS} months`, () => {
    expect(paths({ from: '2017-01', to: '2026-12' })).toEqual([]);
    expect(paths({ from: '2016-12', to: '2026-12' })).toEqual(['to']);
  });
});

describe('spendingQuery', () => {
  const paths = (query: unknown) => {
    const result = spendingQuery.safeParse(query);
    return result.success ? [] : result.error.issues.map((issue) => issue.path.join('.'));
  };

  it('reads a period of days, either end optional', () => {
    expect(spendingQuery.parse({ from: '2026-12-01', to: '2026-12-31' })).toEqual({
      from: '2026-12-01',
      to: '2026-12-31',
    });
    expect(paths({})).toEqual([]);
    expect(paths({ to: '2026-12-31' })).toEqual([]);
  });

  it('refuses a period that ends before it starts, and unknown fields', () => {
    expect(paths({ from: '2026-12-31', to: '2026-12-01' })).toEqual(['to']);
    expect(paths({ month: '2026-12' })).toEqual(['']);
  });
});
