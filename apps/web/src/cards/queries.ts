import { useQuery } from '@tanstack/react-query';
import { useApi } from '../api/api-context.tsx';
import { TRANSACTIONS_KEY } from '../transactions/queries.ts';

/** The bills on `date` of every active card with its days. They come from the transactions. */
export function useCardStatements(date: string) {
  const api = useApi();
  return useQuery({
    queryKey: [...TRANSACTIONS_KEY, 'cards', date],
    queryFn: () => api.cards.list({ date }),
  });
}
