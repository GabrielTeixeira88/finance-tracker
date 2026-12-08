// The overview's chart colours. Checked with the palette validator against the light and
// dark backgrounds: the two stay apart for colour-blind readers too. Green and red are kept
// for money in and out, and text never takes these colours.

/** Bars for income. */
export const INCOME_BAR = 'bg-emerald-600';

/** Bars for expenses: a lighter red in dark mode keeps it as visible. */
export const EXPENSES_BAR = 'bg-red-600 dark:bg-red-500';
