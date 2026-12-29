import type { DailyCashFlowQuery, SpendingQuery } from '@finance-tracker/core';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useApi } from '../api/api-context.tsx';
import { TRANSACTIONS_KEY } from '../transactions/queries.ts';

// Reports are sums of transactions, so they are kept under the transactions key, like
// balances: adding, changing or deleting a transaction refreshes them too.
const REPORTS_KEY = [...TRANSACTIONS_KEY, 'reports'] as const;

/** Income and expenses day by day. While a new period loads, the last one stays on screen. */
export function useDailyCashFlow(query: DailyCashFlowQuery) {
  const api = useApi();
  return useQuery({
    queryKey: [...REPORTS_KEY, 'daily-cash-flow', query],
    queryFn: () => api.reports.dailyCashFlow(query),
    placeholderData: keepPreviousData,
  });
}

/** What was spent in each category, most first. */
export function useSpending(query: SpendingQuery) {
  const api = useApi();
  return useQuery({
    queryKey: [...REPORTS_KEY, 'spending', query],
    queryFn: () => api.reports.spending(query),
  });
}
