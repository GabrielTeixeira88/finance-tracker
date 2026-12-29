import { ArrowRight } from 'lucide-react';
import { type ReactNode, useId } from 'react';
import { Link } from 'react-router';

/** The look of a card: the box most of a page's content sits in. */
export const CARD_CLASS = 'rounded-lg border border-line bg-card';

interface SectionProps {
  title: string;
  /** Shown across from the title, such as a link to the whole list. */
  action?: ReactNode;
  children: ReactNode;
}

/** A titled part of a page. */
export function Section({ title, action, children }: SectionProps) {
  const titleId = useId();

  return (
    <section aria-labelledby={titleId}>
      <div className="mb-2.5 flex min-h-8 items-center justify-between gap-3">
        <h2 id={titleId} className="font-semibold text-base">
          {title}
        </h2>
        {action}
      </div>
      {children}
    </section>
  );
}

/** A quiet link with an arrow, for a section's action. */
export function MoreLink({ to, children }: { to: string; children: ReactNode }) {
  return (
    <Link
      to={to}
      className="inline-flex items-center gap-1 rounded text-muted text-xs transition-colors hover:text-ink focus-visible:outline-2 focus-visible:outline-ink focus-visible:outline-offset-2"
    >
      {children}
      <ArrowRight aria-hidden className="size-3.5" />
    </Link>
  );
}
