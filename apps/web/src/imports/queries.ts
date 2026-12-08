import type { ImportFileInput } from '@finance-tracker/core';
import { useMutation } from '@tanstack/react-query';
import { useApi } from '../api/api-context.tsx';

/**
 * What importing a file into an account would do, row by row. It saves nothing; it is a
 * mutation only because each call sends a whole file.
 */
export function usePreviewImport() {
  const api = useApi();
  return useMutation({ mutationFn: (input: ImportFileInput) => api.imports.preview(input) });
}
