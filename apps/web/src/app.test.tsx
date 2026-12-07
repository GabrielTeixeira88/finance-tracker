import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { App } from './app.tsx';

describe('App', () => {
  it('shows the overview page', () => {
    render(<App />);

    expect(screen.getByRole('heading', { name: 'Visão geral' })).toBeDefined();
  });
});
