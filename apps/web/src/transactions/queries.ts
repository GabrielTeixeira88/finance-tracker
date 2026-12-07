import type { CreateTransactionInput, ListTransactionsQuery } from '@finance-tracker/core';
import { useInfiniteQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useApi } from '../api/api-context.tsx';

export const TRANSACTIONS_KEY = ['transactions'] as const;

/** Transactions newest first, a page at a time. `fetchNextPage` loads the next one. */
export function useTransactions(filters: Omit<ListTransactionsQuery, 'cursor'> = {}) {
  const api = useApi();
  return useInfiniteQuery({
    queryKey: [...TRANSACTIONS_KEY, filters],
    queryFn: ({ pageParam }) => api.transactions.list({ ...filters, cursor: pageParam }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (page) => page.nextCursor ?? undefined,
  });
}

export function useCreateTransaction() {
  const api = useApi();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateTransactionInput) => api.transactions.create(input),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: TRANSACTIONS_KEY }),
  });
}
