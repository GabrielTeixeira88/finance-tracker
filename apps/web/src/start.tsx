import { type ReactNode, StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { createBrowserRouter } from 'react-router';
import { RouterProvider } from 'react-router/dom';
import { ApiProvider, createQueryClient } from './api/api-context.tsx';
import { createApi, type Send } from './api/client.ts';
import { initI18n } from './i18n/index.ts';
import { routes } from './routes.tsx';

export interface StartOptions {
  /** Sends the API's requests. The browser's `fetch` to this server by default. */
  send?: Send;
  /** The path the app lives under, such as "/finance-tracker" for the online demo. */
  basename?: string;
  /** Shown above every page, such as the online demo's notice. */
  notice?: ReactNode;
}

/** Renders the whole app into `element`. The online demo starts it too, with its own options. */
export async function startApp(
  element: HTMLElement,
  { send, basename, notice }: StartOptions = {},
) {
  await initI18n();
  const router = createBrowserRouter(routes, { basename });

  createRoot(element).render(
    <StrictMode>
      <ApiProvider api={createApi(send)} queryClient={createQueryClient()}>
        {notice}
        <RouterProvider router={router} />
      </ApiProvider>
    </StrictMode>,
  );
}
