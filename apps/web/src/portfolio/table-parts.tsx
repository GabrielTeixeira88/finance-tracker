import type { ReactNode } from 'react';

/** A cell's main text over a smaller one. */
export function TwoLines({ top, bottom }: { top: ReactNode; bottom: ReactNode }) {
  return (
    <span className="flex min-w-0 flex-col leading-[1.35]">
      <span className="truncate">{top}</span>
      <span className="truncate text-muted text-xs">{bottom}</span>
    </span>
  );
}

/** The box around the tables of investments. */
export function TableFrame({ children }: { children: ReactNode }) {
  return (
    <div className="overflow-hidden rounded-lg border border-line bg-sunk/40">
      <table className="w-full border-collapse text-sm">{children}</table>
    </div>
  );
}

export const HEAD_CELL =
  'whitespace-nowrap bg-sunk px-3.5 py-2.5 text-left font-medium text-[0.71875rem] text-muted';
export const CELL = 'px-3.5 py-2';
/** Columns that only fit on wider windows. */
export const WIDE_ONLY = 'max-[106rem]:hidden';

/** Green for a gain, red for a loss, and neither for zero. */
export const gainColor = (micros: bigint) =>
  micros > 0n ? 'text-gain' : micros < 0n ? 'text-loss' : 'text-muted';
