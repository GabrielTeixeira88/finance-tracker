import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { createBrowserRouter } from 'react-router';
import { RouterProvider } from 'react-router/dom';
import { ApiProvider, createQueryClient } from './api/api-context.tsx';
import { createApi } from './api/client.ts';
import { initI18n } from './i18n/index.ts';
import { routes } from './routes.tsx';
import './styles.css';

const root = document.getElementById('root');
if (!root) throw new Error('Missing #root element in index.html');

await initI18n();

const router = createBrowserRouter(routes);

createRoot(root).render(
  <StrictMode>
    <ApiProvider api={createApi()} queryClient={createQueryClient()}>
      <RouterProvider router={router} />
    </ApiProvider>
  </StrictMode>,
);
