import type { UpdateBudgetInput } from '@finance-tracker/core';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useApi } from '../api/api-context.tsx';
import { TRANSACTIONS_KEY } from '../transactions/queries.ts';

// What was spent comes from the transactions, so changing one refreshes the budgets too.
const BUDGETS_KEY = [...TRANSACTIONS_KEY, 'budgets'] as const;

/** A month's targets and spending. While another month loads, the last one stays on screen. */
export function useBudget(month: string) {
  const api = useApi();
  return useQuery({
    queryKey: [...BUDGETS_KEY, month],
    queryFn: () => api.budgets.get(month),
    placeholderData: keepPreviousData,
  });
}

export function useSaveBudget(month: string) {
  const api = useApi();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (changes: UpdateBudgetInput) => api.budgets.update(month, changes),
    // Later months follow this one, and what is carried may change in any of them.
    onSuccess: () => queryClient.invalidateQueries({ queryKey: BUDGETS_KEY }),
  });
}
