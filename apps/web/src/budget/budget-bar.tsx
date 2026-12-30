import type { Money } from '@finance-tracker/core';
import { percentOf } from '../overview/percent-of.ts';

interface BudgetBarProps {
  spent: Money;
  available: Money;
  over: boolean;
  /** How much of the month has gone by, in percent, for a mark to compare the bar with. */
  pace?: number | null;
}

/** How much of a budget is gone. The amounts are written beside it, so it is only to look at. */
export function BudgetBar({ spent, available, over, pace = null }: BudgetBarProps) {
  // Spending with nothing available fills the bar.
  const used = over ? 100 : Math.min(100, percentOf(spent.micros, available.micros));
  return (
    <span aria-hidden className="relative block">
      <span className="block h-1.5 overflow-hidden rounded-full bg-line-strong/70">
        <span
          className={`block h-full rounded-full ${over ? 'bg-loss' : 'bg-spend'}`}
          style={{ width: `${used}%` }}
        />
      </span>
      {pace !== null && (
        <span className="-inset-y-1 absolute w-px bg-ink/60" style={{ left: `${pace}%` }} />
      )}
    </span>
  );
}
