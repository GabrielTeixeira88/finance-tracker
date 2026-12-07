import { type ReactNode, useEffect, useId, useRef } from 'react';

interface DialogProps {
  open: boolean;
  /** Called when the dialog closes, including with the Escape key. */
  onClose: () => void;
  title: string;
  children: ReactNode;
}

/**
 * A modal dialog built on the native <dialog> element, which already traps focus, closes with
 * Escape and returns focus afterwards. The content is only rendered while it is open, so forms
 * start fresh every time.
 */
export function Dialog({ open, onClose, title, children }: DialogProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onClose={onClose}
      className="m-auto w-[calc(100%-2rem)] max-w-md rounded-lg bg-white text-zinc-900 shadow-xl backdrop:bg-zinc-950/50 dark:bg-zinc-900 dark:text-zinc-100 dark:ring-1 dark:ring-zinc-800"
    >
      {open && (
        <div className="p-6">
          <h2 id={titleId} className="mb-4 font-semibold text-lg">
            {title}
          </h2>
          {children}
        </div>
      )}
    </dialog>
  );
}
