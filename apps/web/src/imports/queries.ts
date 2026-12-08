import type { CreateImportInput, ImportFileInput } from '@finance-tracker/core';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useApi } from '../api/api-context.tsx';
import { TRANSACTIONS_KEY } from '../transactions/queries.ts';

/**
 * What importing a file into an account would do, row by row. It saves nothing; it is a
 * mutation only because each call sends a whole file.
 */
export function usePreviewImport() {
  const api = useApi();
  return useMutation({ mutationFn: (input: ImportFileInput) => api.imports.preview(input) });
}

/** Imports the chosen rows of a file, all of them or none. */
export function useCreateImport() {
  const api = useApi();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateImportInput) => api.imports.create(input),
    // New transactions: the list, the balances and the reports all change.
    onSuccess: () => queryClient.invalidateQueries({ queryKey: TRANSACTIONS_KEY }),
  });
}
