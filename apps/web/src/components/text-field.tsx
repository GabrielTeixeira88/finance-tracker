import { type ComponentProps, useId } from 'react';
import { FIELD_CLASS, FIELD_ERROR_CLASS, LABEL_CLASS } from './form-styles.ts';

interface TextFieldProps extends Omit<ComponentProps<'input'>, 'id' | 'value' | 'onChange'> {
  label: string;
  value: string;
  onChange: (value: string) => void;
  /** Shown under the input, which is then marked invalid for screen readers. */
  error?: string | null;
}

export function TextField({ label, value, onChange, error, ...props }: TextFieldProps) {
  const id = useId();

  return (
    <div>
      <label htmlFor={id} className={LABEL_CLASS}>
        {label}
      </label>
      <input
        {...props}
        id={id}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        aria-invalid={Boolean(error)}
        aria-describedby={error ? `${id}-error` : undefined}
        className={FIELD_CLASS}
      />
      {error && (
        <p id={`${id}-error`} className={FIELD_ERROR_CLASS}>
          {error}
        </p>
      )}
    </div>
  );
}
