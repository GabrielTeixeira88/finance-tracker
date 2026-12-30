import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useApi } from '../api/api-context.tsx';
import { TRANSACTIONS_KEY } from '../transactions/queries.ts';

const ASSETS_KEY = ['assets'] as const;

/** Every asset, by code. */
export function useAssets() {
  const api = useApi();
  return useQuery({ queryKey: ASSETS_KEY, queryFn: () => api.assets.list() });
}

/**
 * The investments at the end of `date`. Transfers move their cash, so the query is refreshed with
 * the transactions.
 */
export function usePortfolio(date: string) {
  const api = useApi();
  return useQuery({
    queryKey: [...TRANSACTIONS_KEY, 'portfolio', date],
    queryFn: () => api.portfolio.get({ date }),
    placeholderData: keepPreviousData,
  });
}
