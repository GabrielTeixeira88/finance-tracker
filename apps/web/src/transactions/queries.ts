import type {
  CreateTransactionInput,
  ListTransactionsQuery,
  Transaction,
} from '@finance-tracker/core';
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

/** Adds a transaction, or saves changes to `transaction` when one is given. */
export function useSaveTransaction(transaction?: Transaction) {
  const api = useApi();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ kind, ...fields }: CreateTransactionInput) => {
      if (!transaction) return api.transactions.create({ kind, ...fields });
      // An opening balance keeps its kind, which the API does not accept as a change.
      const changes = kind === 'opening_balance' ? fields : { kind, ...fields };
      return api.transactions.update(transaction.id, changes);
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: TRANSACTIONS_KEY }),
  });
}
