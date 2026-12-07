import { type ReactNode, useId } from 'react';
import { FIELD_CLASS, FIELD_ERROR_CLASS, LABEL_CLASS } from './form-styles.ts';

interface SelectFieldProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  /** Shown under the select, which is then marked invalid for screen readers. */
  error?: string | null;
  /** The <option> elements. */
  children: ReactNode;
}

/** A labelled native <select>, the counterpart of TextField. */
export function SelectField({ label, value, onChange, error, children }: SelectFieldProps) {
  const id = useId();

  return (
    <div>
      <label htmlFor={id} className={LABEL_CLASS}>
        {label}
      </label>
      <select
        id={id}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        aria-invalid={Boolean(error)}
        aria-describedby={error ? `${id}-error` : undefined}
        className={FIELD_CLASS}
      >
        {children}
      </select>
      {error && (
        <p id={`${id}-error`} className={FIELD_ERROR_CLASS}>
          {error}
        </p>
      )}
    </div>
  );
}
