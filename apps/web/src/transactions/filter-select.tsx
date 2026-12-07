import { type ReactNode, useId } from 'react';
import { FIELD_CLASS } from '../components/form-styles.ts';

interface FilterSelectProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
  children: ReactNode;
}

/** A compact select. Its first option ("All accounts", …) says what it filters by. */
export function FilterSelect({ label, value, onChange, disabled, children }: FilterSelectProps) {
  const id = useId();

  return (
    <div className="w-full sm:w-48">
      <label htmlFor={id} className="sr-only">
        {label}
      </label>
      <select
        id={id}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        disabled={disabled}
        className={`${FIELD_CLASS} disabled:opacity-50`}
      >
        {children}
      </select>
    </div>
  );
}
