import type { Category, CategoryKind } from '@finance-tracker/core';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useApi } from '../api/api-context.tsx';

const CATEGORIES_KEY = ['categories'] as const;

/** Every category of both kinds, archived ones included. */
export function useCategories() {
  const api = useApi();
  return useQuery({
    queryKey: CATEGORIES_KEY,
    queryFn: () => api.categories.list({ includeArchived: true }),
  });
}

function useRefreshCategories() {
  const queryClient = useQueryClient();
  return () => queryClient.invalidateQueries({ queryKey: CATEGORIES_KEY });
}

/** Renames `category` when one is given; otherwise creates a category of `kind`. */
export function useSaveCategory(kind: CategoryKind, category?: Category) {
  const api = useApi();
  const refresh = useRefreshCategories();
  return useMutation({
    mutationFn: (name: string) =>
      category
        ? api.categories.update(category.id, { name })
        : api.categories.create({ name, kind }),
    onSuccess: refresh,
  });
}

export function useSetCategoryArchived() {
  const api = useApi();
  const refresh = useRefreshCategories();
  return useMutation({
    mutationFn: ({ id, archived }: { id: string; archived: boolean }) =>
      api.categories.update(id, { archived }),
    onSuccess: refresh,
  });
}
