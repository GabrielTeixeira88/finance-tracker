import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useApi } from '../api/api-context.tsx';

const BACKUPS_KEY = ['backups'] as const;

/** The backups folder and its backups, newest first. */
export function useBackups() {
  const api = useApi();
  return useQuery({ queryKey: BACKUPS_KEY, queryFn: () => api.backups.list() });
}

/** Makes a backup now, then lists the backups again. */
export function useCreateBackup() {
  const api = useApi();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => api.backups.create(),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: BACKUPS_KEY }),
  });
}
