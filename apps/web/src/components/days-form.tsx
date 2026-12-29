import { countDays, isoDate, MAX_DAILY_CASH_FLOW_DAYS } from '@finance-tracker/core';
import { type FormEvent, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from './button.tsx';
import { FIELD_CLASS, LABEL_CLASS } from './form-styles.ts';

/** Calendar days such as "2026-12-01", both included. */
export interface DateRange {
  from: string;
  to: string;
}

/** Whether `range` is made of two calendar days, in order and not too far apart to load. */
export function isUsableRange(range: { from: string; to: string }): range is DateRange {
  return (
    isoDate.safeParse(range.from).success &&
    isoDate.safeParse(range.to).success &&
    range.from <= range.to &&
    countDays(range.from, range.to) <= MAX_DAILY_CASH_FLOW_DAYS
  );
}

interface DaysFormProps {
  /** What the fields start with. */
  from: string;
  to: string;
  onPick: (range: DateRange) => void;
}

/** Two dates to pick, for a popover. */
export function DaysForm({ onPick, ...current }: DaysFormProps) {
  const { t } = useTranslation();
  const [range, setRange] = useState({ from: current.from, to: current.to });
  const usable = isUsableRange(range);

  function submit(event: FormEvent) {
    event.preventDefault();
    if (isUsableRange(range)) onPick(range);
  }

  return (
    <form onSubmit={submit} className="flex w-64 flex-col gap-3 p-4">
      {(['from', 'to'] as const).map((end) => (
        <label key={end}>
          <span className={LABEL_CLASS}>{t(`common.days.${end}`)}</span>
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
      {!usable && <p className="text-muted text-xs">{t('common.days.unusable')}</p>}
      <Button type="submit" variant="primary" disabled={!usable}>
        {t('common.days.apply')}
      </Button>
    </form>
  );
}
