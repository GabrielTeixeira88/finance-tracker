import { useId } from 'react';
import { LABEL_CLASS } from './form-styles.ts';

const OPTION_CLASS =
  'inline-flex h-7 cursor-pointer items-center rounded-full px-2.5 text-muted text-sm transition-colors hover:text-ink has-checked:bg-page has-checked:font-medium has-checked:text-ink has-checked:shadow-sm has-checked:ring-1 has-checked:ring-line has-focus-visible:outline-2 has-focus-visible:outline-ink';

interface PillOptionsProps<T extends string> {
  label: string;
  /** Leaves the label to screen readers, when the options speak for themselves. */
  hideLabel?: boolean;
  options: readonly { value: T; label: string }[];
  value: T | null;
  onChange: (value: T) => void;
}

/** A few options side by side, one of them chosen. */
export function PillOptions<T extends string>({
  label,
  hideLabel = false,
  options,
  value,
  onChange,
}: PillOptionsProps<T>) {
  const name = useId();

  return (
    <fieldset>
      <legend className={hideLabel ? 'sr-only' : LABEL_CLASS}>{label}</legend>
      <div className="inline-flex flex-wrap gap-0.5 rounded-[1.125rem] border border-line bg-sunk p-0.75">
        {options.map((option) => (
          <label key={option.value} className={OPTION_CLASS}>
            <input
              type="radio"
              name={name}
              value={option.value}
              checked={option.value === value}
              onChange={() => onChange(option.value)}
              className="sr-only"
            />
            {option.label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
