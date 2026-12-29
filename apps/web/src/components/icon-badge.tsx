import type { LucideIcon } from 'lucide-react';

/** A small icon in a circle, at the start of a row. The text beside it says what it means. */
export function IconBadge({ icon: Icon }: { icon: LucideIcon }) {
  return (
    <span className="grid size-7.5 shrink-0 place-items-center rounded-full border border-line bg-sunk text-muted">
      <Icon aria-hidden className="size-3.5" />
    </span>
  );
}
