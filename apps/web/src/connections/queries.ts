import type {
  CreateConnectionInput,
  PluggyConnection,
  PluggyConnectionDetails,
} from '@finance-tracker/core';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useApi } from '../api/api-context.tsx';

const PLUGGY_KEY = ['pluggy'] as const;
const CONNECTIONS_KEY = [...PLUGGY_KEY, 'connections'] as const;
const detailsKey = (connectionId: string) => [...CONNECTIONS_KEY, connectionId] as const;

/** Whether the server has Pluggy credentials, so sync is on. */
export function usePluggyStatus() {
  const api = useApi();
  return useQuery({ queryKey: [...PLUGGY_KEY, 'status'], queryFn: () => api.pluggy.status() });
}

/** The connections the app keeps, with their links. It never asks Pluggy. */
export function useConnections() {
  const api = useApi();
  return useQuery({ queryKey: CONNECTIONS_KEY, queryFn: () => api.pluggy.connections.list() });
}

/** A connection with what Pluggy says of it now, which the server asks Pluggy for. */
export function useConnectionDetails(connectionId: string) {
  const api = useApi();
  return useQuery({
    queryKey: detailsKey(connectionId),
    queryFn: () => api.pluggy.connections.get(connectionId),
  });
}

/** Refreshes the list of connections, but not their details, which would ask Pluggy again. */
function useRefreshConnections() {
  const queryClient = useQueryClient();
  return () => queryClient.invalidateQueries({ queryKey: CONNECTIONS_KEY, exact: true });
}

export function useCreateConnection() {
  const api = useApi();
  const refresh = useRefreshConnections();
  return useMutation({
    mutationFn: (input: CreateConnectionInput) => api.pluggy.connections.create(input),
    onSuccess: refresh,
  });
}

/** The details with the links the connection has now. */
function withLinks(
  details: PluggyConnectionDetails,
  { links }: PluggyConnection,
): PluggyConnectionDetails {
  const linked = new Map(links.map((link) => [link.pluggyAccountId, link.accountId]));
  return {
    ...details,
    links,
    accounts: details.accounts.map((account) => ({
      ...account,
      accountId: linked.get(account.pluggyAccountId) ?? null,
    })),
  };
}

/** Links one of the connection's Pluggy accounts to an account, or unlinks it with `null`. */
export function useLinkAccount(connectionId: string) {
  const api = useApi();
  const queryClient = useQueryClient();
  const refresh = useRefreshConnections();
  return useMutation({
    mutationFn: ({
      pluggyAccountId,
      accountId,
    }: {
      pluggyAccountId: string;
      accountId: string | null;
    }) => api.pluggy.connections.link(connectionId, pluggyAccountId, { accountId }),
    onSuccess: (connection) => {
      // The answer has the new links, so the details are updated without asking Pluggy again.
      queryClient.setQueryData<PluggyConnectionDetails>(
        detailsKey(connectionId),
        (details) => details && withLinks(details, connection),
      );
      return refresh();
    },
  });
}

export function useDeleteConnection() {
  const api = useApi();
  const queryClient = useQueryClient();
  const refresh = useRefreshConnections();
  return useMutation({
    mutationFn: (connectionId: string) => api.pluggy.connections.delete(connectionId),
    onSuccess: (_, connectionId) => {
      queryClient.removeQueries({ queryKey: detailsKey(connectionId) });
      return refresh();
    },
  });
}
