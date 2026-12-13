import type { ComponentProps } from 'react';

const VARIANTS = {
  primary:
    'bg-accent-600 text-white shadow-sm hover:bg-accent-700 dark:bg-accent-400 dark:text-paper-950 dark:hover:bg-accent-300',
  secondary:
    'border border-paper-300 bg-paper-50 text-paper-900 shadow-sm hover:bg-paper-200 dark:border-paper-700 dark:bg-paper-900 dark:text-paper-100 dark:hover:bg-paper-800',
  ghost:
    'text-paper-600 hover:bg-paper-100 hover:text-paper-900 dark:text-paper-400 dark:hover:bg-paper-800 dark:hover:text-paper-100',
  /** For the final step of something that cannot be undone, such as deleting. */
  danger: 'bg-red-600 text-white shadow-sm hover:bg-red-700 dark:bg-red-500 dark:hover:bg-red-400',
} as const;

type Variant = keyof typeof VARIANTS;

/** A button's look, also for a link that leads somewhere the way a button would. */
export function buttonClass(variant: Variant = 'secondary'): string {
  return `inline-flex items-center justify-center gap-2 rounded-md px-3 py-2 font-medium text-sm transition-colors focus-visible:outline-2 focus-visible:outline-accent-600 focus-visible:outline-offset-2 disabled:opacity-50 ${VARIANTS[variant]}`;
}

interface ButtonProps extends ComponentProps<'button'> {
  variant?: Variant;
}

export function Button({ variant = 'secondary', className = '', ...props }: ButtonProps) {
  return <button type="button" {...props} className={`${buttonClass(variant)} ${className}`} />;
}
