import type { Account, AccountType } from '@finance-tracker/core';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useApi } from '../api/api-context.tsx';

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

/** Creates an account, or updates `account` when one is given. */
export function useSaveAccount(account?: Account) {
  const api = useApi();
  const refresh = useRefreshAccounts();
  return useMutation({
    mutationFn: (values: { name: string; type: AccountType }) =>
      account ? api.accounts.update(account.id, values) : api.accounts.create(values),
    onSuccess: refresh,
  });
}

export function useSetAccountArchived() {
  const api = useApi();
  const refresh = useRefreshAccounts();
  return useMutation({
    mutationFn: ({ id, archived }: { id: string; archived: boolean }) =>
      api.accounts.update(id, { archived }),
    onSuccess: refresh,
  });
}
