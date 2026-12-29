import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { renderApp } from '../test-support.tsx';

function mainMenu() {
  return within(screen.getByRole('navigation', { name: 'Menu principal' }));
}

describe('AppLayout', () => {
  it('opens on the overview, in Brazilian Portuguese', async () => {
    await renderApp();

    expect(screen.getByRole('heading', { level: 1, name: 'Painel' })).toBeDefined();
    expect(document.title).toBe('Painel · Finance Tracker');
    expect(document.documentElement.lang).toBe('pt-BR');
  });

  it('moves between pages from the menu and marks the current one', async () => {
    const { router, user } = await renderApp();

    await user.click(mainMenu().getByRole('link', { name: 'Configurações' }));

    expect(router.state.location.pathname).toBe('/settings');
    expect(screen.getByRole('heading', { level: 1, name: 'Preferências' })).toBeDefined();
    expect(document.title).toBe('Preferências · Finance Tracker');
    expect(mainMenu().getByRole('link', { current: 'page', name: 'Configurações' })).toBeDefined();
  });

  it('keeps old links to the pages that moved into the settings working', async () => {
    for (const page of ['accounts', 'categories', 'connections']) {
      const { router, unmount } = await renderApp(`/${page}`);
      expect(router.state.location.pathname).toBe(`/settings/${page}`);
      unmount();
    }
  });

  it('folds the menu to icons on request, and remembers the choice', async () => {
    const first = await renderApp();

    await first.user.click(mainMenu().getByRole('button', { name: 'Recolher menu' }));
    // Icons only: each page's name is still the link's name, kept for screen readers.
    expect(mainMenu().getByRole('link', { name: 'Movimentações' })).toBeDefined();
    first.unmount();

    const second = await renderApp();
    await second.user.click(mainMenu().getByRole('button', { name: 'Expandir menu' }));
    second.unmount();

    await renderApp();
    expect(mainMenu().getByRole('button', { name: 'Recolher menu' })).toBeDefined();
  });

  it('switches between light and dark mode', async () => {
    const { user } = await renderApp();

    await user.click(mainMenu().getByRole('button', { name: 'Mudar para o modo escuro' }));
    expect(document.documentElement.dataset.theme).toBe('dark');

    await user.click(mainMenu().getByRole('button', { name: 'Mudar para o modo claro' }));
    expect(document.documentElement.dataset.theme).toBe('light');
  });

  it('opens and closes the phone menu', async () => {
    const { user } = await renderApp();
    const button = screen.getByRole('button', { name: 'Menu' });
    expect(button.getAttribute('aria-expanded')).toBe('false');

    await user.click(button);
    expect(button.getAttribute('aria-expanded')).toBe('true');

    await user.click(mainMenu().getByRole('link', { name: 'Configurações' }));
    expect(button.getAttribute('aria-expanded')).toBe('false');
  });

  it('shows a not-found page for unknown addresses', async () => {
    const { router, user } = await renderApp('/nothing-here');

    expect(screen.getByRole('heading', { level: 1, name: 'Página não encontrada' })).toBeDefined();

    await user.click(screen.getByRole('link', { name: 'Voltar para o Painel' }));
    expect(router.state.location.pathname).toBe('/');
  });
});
