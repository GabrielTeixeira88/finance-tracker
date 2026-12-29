import type { BalanceHistoryQuery, CashFlowQuery, SpendingQuery } from '@finance-tracker/core';
import { useQuery } from '@tanstack/react-query';
import { useApi } from '../api/api-context.tsx';
import { TRANSACTIONS_KEY } from '../transactions/queries.ts';

// Reports are sums of transactions, so they are kept under the transactions key, like
// balances: adding, changing or deleting a transaction refreshes them too.
const REPORTS_KEY = [...TRANSACTIONS_KEY, 'reports'] as const;

/** Each month's income and expenses, oldest first. */
export function useCashFlow(query: CashFlowQuery) {
  const api = useApi();
  return useQuery({
    queryKey: [...REPORTS_KEY, 'cash-flow', query],
    queryFn: () => api.reports.cashFlow(query),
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

/** What all accounts held together at the end of each day, per currency. */
export function useBalanceHistory(query: BalanceHistoryQuery) {
  const api = useApi();
  return useQuery({
    queryKey: [...REPORTS_KEY, 'balance-history', query],
    queryFn: () => api.reports.balanceHistory(query),
    // Keeps the last chart on screen while another period loads, so the page does not jump.
    placeholderData: (previous) => previous,
  });
}
