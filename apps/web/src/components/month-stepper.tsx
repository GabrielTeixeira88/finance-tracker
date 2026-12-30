import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { formatMonth } from '../i18n/format-day.ts';

const STEP_CLASS =
  'grid size-6.5 place-items-center rounded-full border border-line bg-page text-muted shadow-sm transition-colors hover:bg-line hover:text-ink focus-visible:outline-2 focus-visible:outline-ink disabled:pointer-events-none disabled:opacity-40';

interface MonthStepperProps {
  /** The month on screen, such as "2026-12". */
  month: string;
  /** What to call it, when it is not simply the month. */
  title?: string;
  /** What the buttons do, when that is not changing the month. */
  labels?: { previous: string; next: string };
  /** Left out when there is no earlier month to show. */
  onPrevious?: (() => void) | undefined;
  onNext?: (() => void) | undefined;
}

/** The month on screen, between buttons for the ones next to it. */
export function MonthStepper({ month, title, labels, onPrevious, onNext }: MonthStepperProps) {
  const { t, i18n } = useTranslation();

  return (
    <div className="flex items-center gap-1">
      <button
        type="button"
        aria-label={labels?.previous ?? t('common.previousMonth')}
        disabled={!onPrevious}
        onClick={onPrevious}
        className={STEP_CLASS}
      >
        <ChevronLeft aria-hidden className="size-4" />
      </button>
      <h2 className="min-w-36 text-center font-medium text-sm first-letter:uppercase">
        {title ?? formatMonth(month, i18n.language)}
      </h2>
      <button
        type="button"
        aria-label={labels?.next ?? t('common.nextMonth')}
        disabled={!onNext}
        onClick={onNext}
        className={STEP_CLASS}
      >
        <ChevronRight aria-hidden className="size-4" />
      </button>
    </div>
  );
}
