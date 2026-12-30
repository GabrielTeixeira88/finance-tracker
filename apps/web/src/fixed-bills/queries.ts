import type { CreateFixedBillInput, FixedBill } from '@finance-tracker/core';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useApi } from '../api/api-context.tsx';
import { TRANSACTIONS_KEY } from '../transactions/queries.ts';

// A bill is paid when a transaction says so, so changing one refreshes the bills too.
const FIXED_BILLS_KEY = [...TRANSACTIONS_KEY, 'fixed-bills'] as const;

/** Every fixed bill as it stands in a month. */
export function useFixedBills(month: string) {
  const api = useApi();
  return useQuery({
    queryKey: [...FIXED_BILLS_KEY, month],
    queryFn: () => api.fixedBills.list(month),
    placeholderData: keepPreviousData,
  });
}

function useRefreshFixedBills() {
  const queryClient = useQueryClient();
  return () => queryClient.invalidateQueries({ queryKey: FIXED_BILLS_KEY });
}

/** Changes `bill` when one is given; otherwise creates one. */
export function useSaveFixedBill(bill?: FixedBill) {
  const api = useApi();
  const refresh = useRefreshFixedBills();
  return useMutation({
    mutationFn: (input: CreateFixedBillInput) =>
      bill ? api.fixedBills.update(bill.id, input) : api.fixedBills.create(input),
    onSuccess: refresh,
  });
}

export function useDeleteFixedBill() {
  const api = useApi();
  const refresh = useRefreshFixedBills();
  return useMutation({
    mutationFn: (id: string) => api.fixedBills.delete(id),
    onSuccess: refresh,
  });
}
