import type { Account, CreateAccountInput } from '@finance-tracker/core';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useApi } from '../api/api-context.tsx';
import { TRANSACTIONS_KEY } from '../transactions/queries.ts';

const ACCOUNTS_KEY = ['accounts'] as const;

/** Every account, archived ones included (the API lists them last). */
export function useAccounts() {
  const api = useApi();
  return useQuery({
    queryKey: ACCOUNTS_KEY,
    queryFn: () => api.accounts.list({ includeArchived: true }),
  });
}

function useRefreshAccounts() {
  const queryClient = useQueryClient();
  return () => queryClient.invalidateQueries({ queryKey: ACCOUNTS_KEY });
}

/**
 * Creates an account, or updates `account` when one is given. Only a new account takes an
 * opening balance; an existing one's is edited as a transaction.
 */
export function useSaveAccount(account?: Account) {
  const api = useApi();
  const queryClient = useQueryClient();
  const refresh = useRefreshAccounts();
  return useMutation({
    mutationFn: ({ openingBalance, ...values }: CreateAccountInput) =>
      account
        ? api.accounts.update(account.id, {
            name: values.name,
            type: values.type,
            card: values.card,
          })
        : api.accounts.create({ ...values, openingBalance }),
    onSuccess: () =>
      // A new account brings its balance, even a zero one, and maybe an opening balance.
      Promise.all([refresh(), queryClient.invalidateQueries({ queryKey: TRANSACTIONS_KEY })]),
  });
}

export function useSetAccountArchived() {
  const api = useApi();
  const queryClient = useQueryClient();
  const refresh = useRefreshAccounts();
  return useMutation({
    mutationFn: ({ id, archived }: { id: string; archived: boolean }) =>
      api.accounts.update(id, { archived }),
    // Only active cards have bills.
    onSuccess: () =>
      Promise.all([refresh(), queryClient.invalidateQueries({ queryKey: TRANSACTIONS_KEY })]),
  });
}
