import { screen, within } from '@testing-library/react';
import { describe, expect, it, onTestFinished } from 'vitest';
import { renderApp } from '../test-support.tsx';

function mainMenu() {
  return within(screen.getByRole('navigation', { name: 'Menu principal' }));
}

describe('AppLayout', () => {
  it('opens on the overview, in Brazilian Portuguese', async () => {
    await renderApp();

    expect(screen.getByRole('heading', { level: 1, name: 'Visão geral' })).toBeDefined();
    expect(document.title).toBe('Visão geral · Finance Tracker');
    expect(document.documentElement.lang).toBe('pt-BR');
  });

  it('moves between pages from the menu and marks the current one', async () => {
    const { router, user } = await renderApp();

    await user.click(mainMenu().getByRole('link', { name: 'Configurações' }));

    expect(router.state.location.pathname).toBe('/settings');
    expect(screen.getByRole('heading', { level: 1, name: 'Configurações' })).toBeDefined();
    expect(document.title).toBe('Configurações · Finance Tracker');
    expect(mainMenu().getByRole('link', { current: 'page', name: 'Configurações' })).toBeDefined();
  });

  it('shows icons only in the menu until names are asked for, and remembers the choice', async () => {
    onTestFinished(() => localStorage.clear());
    const first = await renderApp();
    const toggle = mainMenu().getByRole('button', { name: 'Mostrar nomes' });
    expect(toggle.getAttribute('aria-pressed')).toBe('false');
    // Icons only: each page's name is still the link's name, kept for screen readers.
    expect(mainMenu().getByRole('link', { name: 'Transações' })).toBeDefined();

    await first.user.click(toggle);
    expect(toggle.getAttribute('aria-pressed')).toBe('true');
    first.unmount();

    await renderApp();
    expect(
      mainMenu().getByRole('button', { name: 'Mostrar nomes' }).getAttribute('aria-pressed'),
    ).toBe('true');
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

    await user.click(screen.getByRole('link', { name: 'Voltar para a visão geral' }));
    expect(router.state.location.pathname).toBe('/');
  });
});
