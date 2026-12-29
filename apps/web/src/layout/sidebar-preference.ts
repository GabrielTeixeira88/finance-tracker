import { useCallback, useState } from 'react';

const STORAGE_KEY = 'finance-tracker:sidebar';

function readFolded(): boolean {
  try {
    return localStorage.getItem(STORAGE_KEY) === 'folded';
  } catch {
    // Storage can be blocked, as in some private windows; the open menu is the default.
    return false;
  }
}

/**
 * Whether the wide-screen menu is folded to icons only, remembered in this browser. It starts
 * open, with each page's name next to its icon.
 */
export function useSidebarFolded(): [boolean, () => void] {
  const [folded, setFolded] = useState(readFolded);

  const toggle = useCallback(() => {
    setFolded((current) => {
      const next = !current;
      try {
        localStorage.setItem(STORAGE_KEY, next ? 'folded' : 'open');
      } catch {
        // Not remembered, but the menu still changes for now.
      }
      return next;
    });
  }, []);

  return [folded, toggle];
}
