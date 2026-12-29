import { Check, Minus } from 'lucide-react';

interface CheckboxProps {
  /** Read by screen readers; the box itself has no text next to it. */
  label: string;
  /** `mixed` when it stands for several things and only some are chosen. */
  checked: boolean | 'mixed';
  onChange: (checked: boolean) => void;
}

/** A small checkbox for a table's rows, easier to hit than it looks. */
export function Checkbox({ label, checked, onChange }: CheckboxProps) {
  return (
    <label className="relative -m-2 inline-grid cursor-pointer place-items-center p-2 align-middle">
      <input
        type="checkbox"
        aria-label={label}
        checked={checked === true}
        ref={(input) => {
          if (input) input.indeterminate = checked === 'mixed';
        }}
        onChange={(event) => onChange(event.target.checked)}
        className="peer size-3.5 cursor-pointer appearance-none rounded border-[1.5px] border-faint transition-colors checked:border-ink checked:bg-ink indeterminate:border-ink focus-visible:outline-2 focus-visible:outline-ink focus-visible:outline-offset-2"
      />
      <Check
        aria-hidden
        strokeWidth={4}
        className="pointer-events-none absolute hidden size-2.5 text-page peer-checked:block"
      />
      <Minus
        aria-hidden
        strokeWidth={4}
        className="pointer-events-none absolute hidden size-2.5 peer-indeterminate:block"
      />
    </label>
  );
}
