import { useEffect, useRef } from 'react';

/**
 * Opens and closes a native <dialog>, which already traps the focus, closes with Escape and
 * gives the focus back afterwards. An element inside with `autofocus` gets the focus first.
 */
export function useModal(open: boolean) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return ref;
}
