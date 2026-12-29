import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { renderApp } from '../test-support.tsx';

describe('PreferencesPage', () => {
  it('switches the app to English and remembers the choice', async () => {
    const { user } = await renderApp('/settings');

    await user.selectOptions(screen.getByRole('combobox', { name: 'Idioma' }), 'English');

    expect(await screen.findByRole('heading', { level: 1, name: 'Preferences' })).toBeDefined();
    expect(screen.getByRole('link', { name: 'Dashboard' })).toBeDefined();
    expect(screen.getByRole('combobox', { name: 'Language' })).toBeDefined();
    expect(document.documentElement.lang).toBe('en');
    expect(localStorage.getItem('finance-tracker:language')).toBe('en');
  });

  it('chooses the theme, in step with the button in the menu', async () => {
    const { user } = await renderApp('/settings');
    const theme = screen.getByRole<HTMLSelectElement>('combobox', { name: 'Tema' });
    expect(theme.value).toBe('system');

    await user.click(screen.getByRole('button', { name: 'Mudar para o modo escuro' }));
    expect(theme.value).toBe('dark');

    await user.selectOptions(theme, 'Igual ao computador');
    expect(document.documentElement.dataset.theme).toBeUndefined();
    expect(screen.getByRole('button', { name: 'Mudar para o modo escuro' })).toBeDefined();
  });
});
