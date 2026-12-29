import type { ComponentProps } from 'react';

const VARIANTS = {
  primary: 'bg-ink text-page shadow-sm hover:bg-ink/85',
  secondary: 'border border-line-strong bg-page text-ink shadow-sm hover:bg-line',
  ghost: 'text-muted hover:bg-line hover:text-ink',
  /** For the final step of something that cannot be undone, such as deleting. */
  danger: 'bg-danger text-on-danger shadow-sm hover:bg-danger/85',
} as const;

type Variant = keyof typeof VARIANTS;

/** A button's look, also for a link that leads somewhere the way a button would. */
export function buttonClass(variant: Variant = 'secondary'): string {
  return `inline-flex items-center justify-center gap-2 rounded-full px-3.5 py-1.5 font-medium text-sm transition-colors focus-visible:outline-2 focus-visible:outline-ink focus-visible:outline-offset-2 disabled:opacity-50 ${VARIANTS[variant]}`;
}

interface ButtonProps extends ComponentProps<'button'> {
  variant?: Variant;
}

export function Button({ variant = 'secondary', className = '', ...props }: ButtonProps) {
  return <button type="button" {...props} className={`${buttonClass(variant)} ${className}`} />;
}
