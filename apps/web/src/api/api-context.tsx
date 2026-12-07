import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createContext, type ReactNode, use } from 'react';
import type { Api } from './client.ts';

const ApiContext = createContext<Api | null>(null);

export function createQueryClient(): QueryClient {
  // The API runs on this computer, so one retry is enough before showing an error.
  return new QueryClient({ defaultOptions: { queries: { retry: 1 } } });
}

interface ApiProviderProps {
  api: Api;
  queryClient: QueryClient;
  children: ReactNode;
}

/** Gives every screen the API client and the shared cache of server data. */
export function ApiProvider({ api, queryClient, children }: ApiProviderProps) {
  return (
    <QueryClientProvider client={queryClient}>
      <ApiContext value={api}>{children}</ApiContext>
    </QueryClientProvider>
  );
}

export function useApi(): Api {
  const api = use(ApiContext);
  if (!api) throw new Error('useApi() must be used inside <ApiProvider>');
  return api;
}
