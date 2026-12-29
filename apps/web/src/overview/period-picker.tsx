import { Calendar } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { DaysForm } from '../components/days-form.tsx';
import { Popover } from '../components/popover.tsx';
import { formatDays } from '../i18n/format-day.ts';
import { PERIOD_CHOICES } from './period.ts';
import type { PeriodState } from './use-period.ts';

const PILL_CLASS =
  'inline-flex h-6.5 min-w-8.5 items-center justify-center gap-1.5 rounded-full px-2.5 text-muted text-xs transition-colors hover:text-ink focus-visible:outline-2 focus-visible:outline-ink aria-pressed:bg-page aria-pressed:font-medium aria-pressed:text-ink aria-pressed:shadow-sm aria-pressed:ring-1 aria-pressed:ring-line';

/** Buttons for the ready-made periods, and a calendar for any other days. */
export function PeriodPicker({ period, choice, choose, pick }: PeriodState) {
  const { t, i18n } = useTranslation();

  return (
    <fieldset className="flex flex-wrap items-center justify-center gap-0.5">
      <legend className="sr-only">{t('overview.period.label')}</legend>
      {PERIOD_CHOICES.map((option) => (
        <button
          key={option}
          type="button"
          aria-pressed={option === choice}
          aria-label={t(`overview.period.long.${option}`)}
          onClick={() => choose(option)}
          className={PILL_CLASS}
        >
          {t(`overview.period.short.${option}`)}
        </button>
      ))}
      <Popover
        label={t('overview.period.pick')}
        align="end"
        aria-label={t('overview.period.pick')}
        aria-pressed={choice === null}
        className={PILL_CLASS}
        trigger={
          <>
            <Calendar aria-hidden className="size-3.5" />
            {choice === null && formatDays(period.from, period.to, i18n.language)}
          </>
        }
      >
        {(close) => (
          <DaysForm
            from={period.from}
            to={period.to}
            onPick={(range) => {
              pick(range);
              close();
            }}
          />
        )}
      </Popover>
    </fieldset>
  );
}
