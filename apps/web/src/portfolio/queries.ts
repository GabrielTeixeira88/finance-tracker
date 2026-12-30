import type {
  Activity,
  Asset,
  CreateActivityInput,
  CreateAssetInput,
  MoneyJSON,
} from '@finance-tracker/core';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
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

/** Every activity, newest first. */
export function useActivities() {
  const api = useApi();
  return useQuery({
    queryKey: [...TRANSACTIONS_KEY, 'activities'],
    queryFn: () => api.activities.list(),
  });
}

interface ActivityToSave {
  input: CreateActivityInput;
  /** An asset to create first, which the activity is then about. */
  newAsset: CreateAssetInput | null;
}

/**
 * Adds an activity, or saves changes to `activity` when one is given. When the asset is new and
 * the activity is refused, `onAsset` says which asset there is now, so trying again uses it.
 */
export function useSaveActivity(activity?: Activity, onAsset?: (asset: Asset) => void) {
  const api = useApi();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ input, newAsset }: ActivityToSave) => {
      let { assetId } = input;
      if (newAsset) {
        const asset = await api.assets.create(newAsset);
        await queryClient.invalidateQueries({ queryKey: ASSETS_KEY });
        onAsset?.(asset);
        assetId = asset.id;
      }
      const fields = { ...input, assetId: assetId ?? null };
      return activity ? api.activities.update(activity.id, fields) : api.activities.create(fields);
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: TRANSACTIONS_KEY }),
  });
}

export function useDeleteActivity() {
  const api = useApi();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.activities.delete(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: TRANSACTIONS_KEY }),
  });
}

/** Saves what one of an asset was worth on a day. */
export function useSavePrice(assetId: string) {
  const api = useApi();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ date, price }: { date: string; price: MoneyJSON }) =>
      api.assets.savePrice(assetId, date, { price }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: TRANSACTIONS_KEY }),
  });
}
