import type {
  CreateTransactionInput,
  CreateTransferInput,
  ListTransactionsQuery,
  SingleTransaction,
} from '@finance-tracker/core';
import {
  keepPreviousData,
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { useApi } from '../api/api-context.tsx';
import { ApiError } from '../api/client.ts';

export const TRANSACTIONS_KEY = ['transactions'] as const;
const BALANCES_KEY = [...TRANSACTIONS_KEY, 'balances'] as const;

/**
 * Transactions newest first, a page at a time. `fetchNextPage` loads the next one.
 * When the filters change, the previous list stays, as placeholder data, until the new one loads.
 */
export function useTransactions(filters: Omit<ListTransactionsQuery, 'cursor'> = {}) {
  const api = useApi();
  return useInfiniteQuery({
    queryKey: [...TRANSACTIONS_KEY, filters],
    queryFn: ({ pageParam }) => api.transactions.list({ ...filters, cursor: pageParam }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (page) => page.nextCursor ?? undefined,
    placeholderData: keepPreviousData,
  });
}

/**
 * Each account's balance at the end of `date`. A balance is a sum of transactions, so it is kept
 * under the transactions key: adding, changing or deleting a transaction refreshes it too.
 */
export function useBalances(date: string) {
  const api = useApi();
  return useQuery({
    queryKey: [...BALANCES_KEY, date],
    queryFn: () => api.balances.list({ date }),
  });
}

export function useDeleteTransaction() {
  const api = useApi();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      try {
        await api.transactions.delete(id);
      } catch (error) {
        // Already deleted, say in another tab: it is gone, as asked.
        if (!(error instanceof ApiError && error.code === 'not_found')) throw error;
      }
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: TRANSACTIONS_KEY }),
  });
}

/** Adds a transaction, or saves changes to `transaction` when one is given. */
export function useSaveTransaction(transaction?: SingleTransaction) {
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

/** Saves a new transfer, with both of its legs. */
export function useSaveTransfer() {
  const api = useApi();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateTransferInput) => api.transfers.create(input),
    // The legs are transactions, so this refreshes the list and the balances.
    onSuccess: () => queryClient.invalidateQueries({ queryKey: TRANSACTIONS_KEY }),
  });
}
