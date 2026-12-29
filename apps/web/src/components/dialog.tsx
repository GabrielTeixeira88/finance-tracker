import { type ReactNode, useId } from 'react';
import { useModal } from './use-modal.ts';

interface DialogProps {
  open: boolean;
  /** Called when the dialog closes, including with the Escape key. */
  onClose: () => void;
  title: string;
  children: ReactNode;
}

/**
 * A modal dialog in the middle of the window. The content is only rendered while it is open, so
 * forms start fresh every time.
 */
export function Dialog({ open, onClose, title, children }: DialogProps) {
  const ref = useModal(open);
  const titleId = useId();

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onClose={onClose}
      className="m-auto w-[calc(100%-2rem)] max-w-md rounded-lg bg-page text-ink shadow-xl ring-1 ring-line backdrop:bg-black/50"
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
