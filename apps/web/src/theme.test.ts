import { readFileSync } from 'node:fs';
import { act, renderHook } from '@testing-library/react';
import { describe, expect, it, onTestFinished, vi } from 'vitest';
import { setTheme, useTheme } from './theme.ts';

const root = document.documentElement;

/** Runs public/theme.js, as the page does before the app starts. */
function openPage() {
  delete root.dataset.theme;
  new Function(readFileSync(`${import.meta.dirname}/../public/theme.js`, 'utf8'))();
}

/** A computer whose light or dark mode the test controls. */
function fakeComputer(dark: boolean) {
  const query = Object.assign(new EventTarget(), { matches: dark });
  const spy = vi.spyOn(window, 'matchMedia').mockReturnValue(query as unknown as MediaQueryList);
  onTestFinished(() => spy.mockRestore());
  return (nowDark: boolean) => {
    query.matches = nowDark;
    query.dispatchEvent(new Event('change'));
  };
}

describe('theme', () => {
  it('follows the computer until one is chosen', () => {
    const change = fakeComputer(false);
    const { result } = renderHook(useTheme);
    expect(result.current).toEqual({ theme: 'system', dark: false });

    act(() => change(true));
    expect(result.current).toEqual({ theme: 'system', dark: true });

    act(() => setTheme('light'));
    expect(result.current).toEqual({ theme: 'light', dark: false });
  });

  it('is applied again when the page opens', () => {
    setTheme('dark');
    openPage();
    expect(root.dataset.theme).toBe('dark');

    setTheme('system');
    openPage();
    expect(root.dataset.theme).toBeUndefined();
  });

  it('ignores a saved value it does not know', () => {
    localStorage.setItem('finance-tracker:theme', 'purple');
    openPage();
    expect(root.dataset.theme).toBeUndefined();
  });
});
