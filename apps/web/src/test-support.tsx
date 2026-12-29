import { openTestApp, type PluggyClient } from '@finance-tracker/server/test-support';
import { QueryClient } from '@tanstack/react-query';
import { render } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter } from 'react-router';
import { RouterProvider } from 'react-router/dom';
import { onTestFinished } from 'vitest';
import { ApiProvider } from './api/api-context.tsx';
import { type Api, createApi, type Send } from './api/client.ts';
import { routes } from './routes.tsx';

interface RenderAppOptions {
  /** Replaces the real API, for example to simulate a server that cannot be reached. */
  send?: Send;
  /** Adds data through the API before the first screen loads. */
  seed?: (api: Api) => Promise<unknown>;
  /** Turns Pluggy sync on, answered by this fake. */
  pluggy?: PluggyClient;
}

/**
 * Renders the whole app at `path`, with in-memory history and the real API on an empty
 * in-memory database. The returned `api` reads what the screens saved.
 */
export async function renderApp(path = '/', { send, seed, pluggy }: RenderAppOptions = {}) {
  const server = openTestApp({ pluggy });
  const api = createApi(send ?? ((url, init) => Promise.resolve(server.request(url, init))));
  await seed?.(api);
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  onTestFinished(() => queryClient.clear());
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  const user = userEvent.setup();

  const { unmount } = render(
    <ApiProvider api={api} queryClient={queryClient}>
      <RouterProvider router={router} />
    </ApiProvider>,
  );
  return { api, router, user, unmount };
}
