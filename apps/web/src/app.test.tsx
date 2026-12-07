import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { App } from './app.tsx';

describe('App', () => {
  it('starts in Brazilian Portuguese', () => {
    render(<App />);

    expect(screen.getByRole('heading', { name: 'Visão geral' })).toBeDefined();
    expect(document.documentElement.lang).toBe('pt-BR');
  });

  it('switches to English and remembers the choice', async () => {
    const user = userEvent.setup();
    render(<App />);

    await user.selectOptions(screen.getByRole('combobox', { name: 'Idioma' }), 'English');

    expect(await screen.findByRole('heading', { name: 'Overview' })).toBeDefined();
    expect(screen.getByRole('combobox', { name: 'Language' })).toBeDefined();
    expect(document.documentElement.lang).toBe('en');
    expect(localStorage.getItem('finance-tracker:language')).toBe('en');
  });
});
