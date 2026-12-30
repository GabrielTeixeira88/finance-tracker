import type {
  CategorizeTransactionsInput,
  CreateInstallmentsInput,
  CreateTransactionInput,
  CreateTransferInput,
  ListTransactionsQuery,
  SingleTransaction,
  SummarizeTransactionsQuery,
  Transfer,
} from '@finance-tracker/core';
import {
  keepPreviousData,
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { useApi } from '../api/api-context.tsx';

export const TRANSACTIONS_KEY = ['transactions'] as const;
const BALANCES_KEY = [...TRANSACTIONS_KEY, 'balances'] as const;
// Outside the transactions key, so deleting a transfer doesn't refetch the one just deleted.
const TRANSFERS_KEY = ['transfers'] as const;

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
 * What every transaction the filters match adds up to, however many pages they take. The
 * previous filters' summary stays, as placeholder data, until the new one loads.
 */
export function useTransactionSummary(filters: SummarizeTransactionsQuery) {
  const api = useApi();
  return useQuery({
    queryKey: [...TRANSACTIONS_KEY, 'summary', filters],
    queryFn: () => api.transactions.summary(filters),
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

/**
 * Deletes transactions by id, and the whole transfer for a leg's. One that is already gone, say
 * deleted in another tab, is as asked.
 */
export function useDeleteTransactions() {
  const api = useApi();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (ids: string[]) => api.transactions.deleteMany({ ids }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: TRANSACTIONS_KEY }),
  });
}

/** Gives several transactions the same category, or takes theirs away with null. */
export function useCategorizeTransactions() {
  const api = useApi();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: CategorizeTransactionsInput) => api.transactions.categorizeMany(input),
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

/** Adds a purchase paid in parts. */
export function useAddInstallments() {
  const api = useApi();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateInstallmentsInput) => api.transactions.createInstallments(input),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: TRANSACTIONS_KEY }),
  });
}

/** Changes only the category of a transaction, or takes it away with null. */
export function useSetCategory() {
  const api = useApi();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, categoryId }: { id: string; categoryId: string | null }) =>
      api.transactions.update(id, { categoryId }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: TRANSACTIONS_KEY }),
  });
}

/** A transfer, to edit it as a whole. Nothing is fetched while `id` is empty. */
export function useTransfer(id: string) {
  const api = useApi();
  return useQuery({
    queryKey: [...TRANSFERS_KEY, id],
    queryFn: () => api.transfers.get(id),
    enabled: id !== '',
  });
}

/** Saves a new transfer, or changes to `transfer` when one is given, with both of its legs. */
export function useSaveTransfer(transfer?: Transfer) {
  const api = useApi();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateTransferInput) =>
      transfer ? api.transfers.update(transfer.id, input) : api.transfers.create(input),
    onSuccess: (saved) => {
      queryClient.setQueryData([...TRANSFERS_KEY, saved.id], saved);
      // The legs are transactions, so this refreshes the list and the balances.
      return queryClient.invalidateQueries({ queryKey: TRANSACTIONS_KEY });
    },
  });
}
