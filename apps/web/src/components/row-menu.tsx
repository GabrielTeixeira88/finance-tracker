import { EllipsisVertical, type LucideIcon } from 'lucide-react';
import { Popover } from './popover.tsx';

export interface RowMenuItem {
  icon: LucideIcon;
  label: string;
  onPress: () => void;
  /** For what cannot be undone. */
  danger?: boolean;
}

/** The button at the end of a row, which opens what can be done with it. */
export function RowMenu({ label, items }: { label: string; items: RowMenuItem[] }) {
  return (
    <Popover
      label={label}
      aria-label={label}
      align="end"
      className="inline-grid size-6.5 place-items-center rounded-full text-muted transition-colors hover:bg-line hover:text-ink focus-visible:outline-2 focus-visible:outline-ink aria-expanded:bg-line"
      trigger={<EllipsisVertical aria-hidden className="size-4" />}
    >
      {(close) => (
        <div className="min-w-48 p-1.5">
          {items.map(({ icon: Icon, label, onPress, danger }) => (
            <button
              key={label}
              type="button"
              className={`flex w-full items-center gap-2.5 whitespace-nowrap rounded-lg px-2.5 py-2 text-left text-sm transition-colors hover:bg-line focus-visible:bg-line focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ink focus-visible:ring-inset ${danger ? 'text-loss' : ''}`}
              onClick={() => {
                // Closed first, so a dialog gives the focus back to the row.
                close();
                onPress();
              }}
            >
              <Icon aria-hidden className={`size-4 ${danger ? '' : 'text-muted'}`} />
              {label}
            </button>
          ))}
        </div>
      )}
    </Popover>
  );
}
