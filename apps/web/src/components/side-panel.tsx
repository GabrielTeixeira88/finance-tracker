import { X } from 'lucide-react';
import { type ReactNode, useId } from 'react';
import { useTranslation } from 'react-i18next';
import { useModal } from './use-modal.ts';

interface SidePanelProps {
  open: boolean;
  /** Called when the panel closes, including with the Escape key. */
  onClose: () => void;
  title: string;
  /** A PanelBody, and a PanelFooter when there is something to press. */
  children: ReactNode;
}

/**
 * A dialog along the window's right edge, for forms, with the page still in sight. Like in
 * Dialog, the content is only rendered while it is open, so forms start fresh every time.
 */
export function SidePanel({ open, onClose, title, children }: SidePanelProps) {
  const { t } = useTranslation();
  const ref = useModal(open);
  const titleId = useId();

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onClose={onClose}
      className="mr-0 ml-auto h-dvh max-h-none w-[min(28.75rem,94vw)] max-w-none flex-col border-line border-l bg-page text-ink shadow-xl backdrop:bg-black/35 open:flex"
    >
      {open && (
        <>
          <div className="flex items-center justify-between gap-4 px-5 pt-4.5 pb-3">
            <h2 id={titleId} className="font-semibold text-lg">
              {title}
            </h2>
            <button
              type="button"
              aria-label={t('common.close')}
              onClick={onClose}
              className="grid size-7 place-items-center rounded-full text-muted transition-colors hover:bg-line hover:text-ink focus-visible:outline-2 focus-visible:outline-ink"
            >
              <X aria-hidden className="size-4" />
            </button>
          </div>
          {children}
        </>
      )}
    </dialog>
  );
}

/** What the panel is about. It scrolls when it does not fit. */
export function PanelBody({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-5 pt-1 pb-5">
      {children}
    </div>
  );
}

/** The buttons, which stay at the bottom of the window. */
export function PanelFooter({ children }: { children: ReactNode }) {
  return <div className="flex justify-end gap-2 border-line border-t px-5 py-3.5">{children}</div>;
}
