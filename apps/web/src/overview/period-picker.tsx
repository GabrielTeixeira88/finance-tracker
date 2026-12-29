import { Calendar } from 'lucide-react';
import { type FormEvent, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '../components/button.tsx';
import { FIELD_CLASS, LABEL_CLASS } from '../components/form-styles.ts';
import { formatDays } from '../i18n/format-day.ts';
import { PERIOD_CHOICES } from './period.ts';
import { isUsableRange, type PeriodState } from './use-period.ts';

const PILL_CLASS =
  'inline-flex h-6.5 min-w-8.5 items-center justify-center gap-1.5 rounded-full px-2.5 text-muted text-xs transition-colors hover:text-ink focus-visible:outline-2 focus-visible:outline-ink aria-pressed:bg-page aria-pressed:font-medium aria-pressed:text-ink aria-pressed:shadow-sm aria-pressed:ring-1 aria-pressed:ring-line';

/** Buttons for the ready-made periods, and a calendar for any other days. */
export function PeriodPicker({ period, choice, choose, pick }: PeriodState) {
  const { t, i18n } = useTranslation();
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);

  // Closes the way menus do: with Escape, or by pressing anywhere else.
  useEffect(() => {
    if (!open) return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key !== 'Escape') return;
      setOpen(false);
      button.current?.focus();
    }
    function onPointerDown(event: PointerEvent) {
      if (event.target instanceof Node && !box.current?.contains(event.target)) setOpen(false);
    }
    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('pointerdown', onPointerDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('pointerdown', onPointerDown);
    };
  }, [open]);

  return (
    <div ref={box} className="relative">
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
        <button
          ref={button}
          type="button"
          aria-pressed={choice === null}
          aria-expanded={open}
          aria-label={t('overview.period.pick')}
          onClick={() => setOpen(!open)}
          className={PILL_CLASS}
        >
          <Calendar aria-hidden className="size-3.5" />
          {choice === null && formatDays(period.from, period.to, i18n.language)}
        </button>
      </fieldset>
      {open && (
        <DaysForm
          from={period.from}
          to={period.to}
          onPick={(range) => {
            pick(range);
            setOpen(false);
            button.current?.focus();
          }}
        />
      )}
    </div>
  );
}

interface DaysFormProps {
  from: string;
  to: string;
  onPick: PeriodState['pick'];
}

function DaysForm({ onPick, ...current }: DaysFormProps) {
  const { t } = useTranslation();
  const [range, setRange] = useState({ from: current.from, to: current.to });
  const usable = isUsableRange(range);

  function submit(event: FormEvent) {
    event.preventDefault();
    if (isUsableRange(range)) onPick(range);
  }

  return (
    <form
      onSubmit={submit}
      aria-label={t('overview.period.pick')}
      className="absolute top-full right-0 z-10 mt-2 flex w-64 flex-col gap-3 rounded-lg border border-line-strong bg-page p-4 shadow-lg"
    >
      {(['from', 'to'] as const).map((end) => (
        <label key={end}>
          <span className={LABEL_CLASS}>{t(`overview.period.${end}`)}</span>
          <input
            type="date"
            min="1900-01-01"
            max="2999-12-31"
            value={range[end]}
            onChange={(event) => setRange({ ...range, [end]: event.target.value })}
            className={FIELD_CLASS}
          />
        </label>
      ))}
      {!usable && <p className="text-muted text-xs">{t('overview.period.unusable')}</p>}
      <Button type="submit" variant="primary" disabled={!usable}>
        {t('overview.period.apply')}
      </Button>
    </form>
  );
}
