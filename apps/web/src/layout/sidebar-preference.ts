import { useCallback, useState } from 'react';

const STORAGE_KEY = 'finance-tracker.sidebar';

function readShowNames(): boolean {
  try {
    return localStorage.getItem(STORAGE_KEY) === 'names';
  } catch {
    // Storage can be blocked, as in some private windows; the icons-only menu is the default.
    return false;
  }
}

/**
 * Whether the wide-screen menu shows page names next to its icons, remembered in this browser.
 * It starts as icons only.
 */
export function useSidebarNames(): [boolean, () => void] {
  const [showNames, setShowNames] = useState(readShowNames);

  const toggle = useCallback(() => {
    setShowNames((shown) => {
      const next = !shown;
      try {
        localStorage.setItem(STORAGE_KEY, next ? 'names' : 'icons');
      } catch {
        // Not remembered, but the menu still changes for now.
      }
      return next;
    });
  }, []);

  return [showNames, toggle];
}
