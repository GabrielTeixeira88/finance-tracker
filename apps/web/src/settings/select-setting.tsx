import { type ReactNode, useId } from 'react';

interface SelectSettingProps {
  label: string;
  description: string;
  value: string;
  onChange: (value: string) => void;
  /** The <option> elements. */
  children: ReactNode;
}

/** A preference on its own row: what it is on the left, the choice on the right. */
export function SelectSetting({
  label,
  description,
  value,
  onChange,
  children,
}: SelectSettingProps) {
  const id = useId();

  return (
    <div className="flex flex-wrap items-center justify-between gap-4 p-4">
      <div>
        <label htmlFor={id} className="font-medium text-sm">
          {label}
        </label>
        <p id={`${id}-description`} className="text-sm text-paper-600 dark:text-paper-400">
          {description}
        </p>
      </div>
      <select
        id={id}
        aria-describedby={`${id}-description`}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="rounded-md border border-paper-300 bg-paper-50 px-3 py-1.5 text-sm dark:border-paper-700 dark:bg-paper-900"
      >
        {children}
      </select>
    </div>
  );
}
