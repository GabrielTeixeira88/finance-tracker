import type { Transaction } from '@finance-tracker/core';
import { useState } from 'react';

/** No transactions chosen. */
const NOTHING: ReadonlySet<string> = new Set();

/**
 * The transactions chosen in a list, to act on together. `view` says what is listed: another one
 * starts with nothing chosen.
 */
export function useSelection(view: string) {
  const [selection, setSelection] = useState({ view, ids: NOTHING });
  const chosen = selection.view === view ? selection.ids : NOTHING;
  return {
    chosen,
    select(listed: Transaction[], add: boolean) {
      const ids = new Set(chosen);
      for (const { id } of listed) {
        if (add) ids.add(id);
        else ids.delete(id);
      }
      setSelection({ view, ids });
    },
    clear: () => setSelection({ view, ids: NOTHING }),
  };
}
