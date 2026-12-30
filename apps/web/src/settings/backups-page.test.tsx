import { openTestApp } from '@finance-tracker/server/test-support';
import { screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { Send } from '../api/client.ts';
import { renderApp } from '../test-support.tsx';
import { RESTORE_GUIDE_URL } from './backups-page.tsx';

const HOUR = 60 * 60 * 1000;

/** The real API, except that the backups endpoint answers `error` to `method`. */
function failingBackups(method: string, status: number, code: string): Send {
  const server = openTestApp();
  return (path, init) =>
    Promise.resolve(
      path === '/api/backups' && init.method === method
        ? Response.json({ error: { code, message: code } }, { status })
        : server.request(path, init),
    );
}

describe('BackupsPage', () => {
  it('shows the backups folder and makes a backup on request', async () => {
    const { api, user } = await renderApp('/settings/backups');

    expect(await screen.findByText('Nenhuma cópia ainda.')).toBeDefined();
    expect(screen.getByText(/backups$/).tagName).toBe('CODE');

    await user.click(screen.getByRole('button', { name: 'Fazer uma cópia agora' }));

    expect(await screen.findByText(/^Cópia feita em .*\.$/)).toBeDefined();
    const recent = within(screen.getByRole('region', { name: 'Cópias mais recentes' }));
    expect((await recent.findByRole('listitem')).textContent).toMatch(/Feita por você\d+ kB$/);
    expect((await api.backups.list()).backups.map((backup) => backup.kind)).toEqual(['manual']);
  });

  it('lists the newest five, and says how many more the folder has', async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-09T15:00:00Z') });
    await renderApp('/settings/backups', {
      seed: async (api) => {
        for (let hour = 0; hour < 7; hour++) {
          vi.setSystemTime(new Date('2026-12-09T15:00:00Z').getTime() + hour * HOUR);
          await api.backups.create();
        }
      },
    });
    vi.useRealTimers();

    expect(await screen.findByText('E mais 2 cópias na pasta.')).toBeDefined();
    const recent = screen.getByRole('region', { name: 'Cópias mais recentes' });
    expect(within(recent).getAllByRole('listitem')).toHaveLength(5);
  });

  it('links to the guide on restoring a backup', async () => {
    await renderApp('/settings/backups');

    const link = await screen.findByRole('link', { name: 'Como restaurar uma cópia' });

    expect(link.getAttribute('href')).toBe(RESTORE_GUIDE_URL);
  });

  it('says when a backup could not be made', async () => {
    const { user } = await renderApp('/settings/backups', {
      send: failingBackups('POST', 500, 'backup_failed'),
    });

    await user.click(await screen.findByRole('button', { name: 'Fazer uma cópia agora' }));

    expect(
      await screen.findByText(
        'Não foi possível fazer a cópia. O terminal onde o app roda mostra o motivo.',
      ),
    ).toBeDefined();
  });

  it('says when the server keeps no backups', async () => {
    await renderApp('/settings/backups', {
      send: failingBackups('GET', 503, 'backups_unavailable'),
    });

    expect(await screen.findByText('Este servidor não guarda cópias de segurança.')).toBeDefined();
    expect(screen.queryByRole('button', { name: 'Fazer uma cópia agora' })).toBeNull();
  });
});
