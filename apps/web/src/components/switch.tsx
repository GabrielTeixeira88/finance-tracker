interface SwitchProps {
  /** Read by screen readers; the switch itself has no text next to it. */
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}

/** Turns one thing on or off. */
export function Switch({ label, checked, onChange }: SwitchProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className="group inline-flex h-4.5 w-8 shrink-0 items-center rounded-full bg-line-strong p-0.5 align-middle transition-colors focus-visible:outline-2 focus-visible:outline-ink focus-visible:outline-offset-2 aria-checked:bg-ink"
    >
      <span className="size-3.5 rounded-full bg-page shadow-sm transition-transform group-aria-checked:translate-x-3.5" />
    </button>
  );
}
