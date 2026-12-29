import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { renderApp } from '../test-support.tsx';

describe('SettingsPage', () => {
  it('switches the app to English and remembers the choice', async () => {
    const { user } = await renderApp('/settings');

    await user.selectOptions(screen.getByRole('combobox', { name: 'Idioma' }), 'English');

    expect(await screen.findByRole('heading', { level: 1, name: 'Settings' })).toBeDefined();
    expect(screen.getByRole('link', { name: 'Dashboard' })).toBeDefined();
    expect(screen.getByRole('combobox', { name: 'Language' })).toBeDefined();
    expect(document.documentElement.lang).toBe('en');
    expect(localStorage.getItem('finance-tracker:language')).toBe('en');
  });
});
