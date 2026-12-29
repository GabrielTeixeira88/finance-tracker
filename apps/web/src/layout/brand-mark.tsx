/** The app's badge: three rising bars on a round, ink-colored background. */
export function BrandMark() {
  return (
    <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-paper-900 text-paper-50 dark:bg-paper-200 dark:text-paper-950">
      <svg aria-hidden="true" viewBox="0 0 24 24" fill="currentColor" className="size-5">
        <rect x="5" y="12.5" width="3.4" height="6.5" rx="1.7" />
        <rect x="10.3" y="8.5" width="3.4" height="10.5" rx="1.7" />
        <rect x="15.6" y="5" width="3.4" height="14" rx="1.7" />
      </svg>
    </span>
  );
}
