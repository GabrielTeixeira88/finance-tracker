import { startApp } from '@finance-tracker/web/start';
import { startDemoApi } from './demo-api.ts';
import { DemoNotice } from './demo-notice.tsx';
import './styles.css';

const root = document.getElementById('root');
if (!root) throw new Error('Missing #root element in index.html');

/** The calendar day it is where the visitor is, such as "2026-12-09". */
function localToday(): string {
  const now = new Date();
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

try {
  const send = await startDemoApi(localToday());
  // Vite's base path, such as "/finance-tracker/", without its last slash.
  const basename = import.meta.env.BASE_URL.replace(/\/$/, '') || undefined;
  await startApp(root, { send, basename, notice: <DemoNotice /> });
} catch (error) {
  console.error(error);
  root.textContent = 'Não foi possível abrir a demonstração. / The demo could not start.';
}
