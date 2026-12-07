import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FIELD_CLASS } from '../components/form-styles.ts';
import { localToday } from '../i18n/format-day.ts';
import { FilterSelect } from './filter-select.tsx';
import { type FiltersChange, isDay, type TransactionListFilters, withDay } from './filters.ts';
import { isPeriod, matchPeriod, PERIODS, periodRange } from './periods.ts';

interface PeriodFilterProps {
  filters: TransactionListFilters;
  onChange: FiltersChange;
  /** Whether "Custom" was chosen, which shows the days even when they match a ready-made period. */
  custom: boolean;
  onCustomChange: (custom: boolean) => void;
}

/** A ready-made period, or any days typed in. */
export function PeriodFilter({ filters, onChange, custom, onCustomChange }: PeriodFilterProps) {
  const { t } = useTranslation();
  const today = localToday();
  const { from, to } = filters;
  const period = matchPeriod(from, to, today);
  const choice = custom || ((from || to) && !period) ? 'custom' : (period ?? '');

  function choose(value: string) {
    onCustomChange(value === 'custom');
    if (value === 'custom') return;
    // A ready-made period, or none at all for "All time".
    const range = isPeriod(value) ? periodRange(value, today) : undefined;
    onChange({ ...filters, from: range?.from, to: range?.to });
  }

  return (
    <>
      <FilterSelect label={t('transactions.filters.period')} value={choice} onChange={choose}>
        <option value="">{t('transactions.filters.allTime')}</option>
        {PERIODS.map((value) => (
          <option key={value} value={value}>
            {t(`transactions.filters.periods.${value}`)}
          </option>
        ))}
        <option value="custom">{t('transactions.filters.periods.custom')}</option>
      </FilterSelect>
      {choice === 'custom' && (
        // Together, so the two ends wrap onto a new line as one.
        <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
          <DayField
            label={t('transactions.filters.from')}
            value={from}
            onChange={(day) => onChange(withDay(filters, 'from', day), { replace: true })}
          />
          <DayField
            label={t('transactions.filters.to')}
            value={to}
            onChange={(day) => onChange(withDay(filters, 'to', day), { replace: true })}
          />
        </div>
      )}
    </>
  );
}

interface DayFieldProps {
  label: string;
  value: string | undefined;
  onChange: (day: string | undefined) => void;
}

function DayField({ label, value, onChange }: DayFieldProps) {
  // What is typed, which may be partway to a day, such as the year 0002 on the way to 2026.
  const [text, setText] = useState(value ?? '');
  // Follows the filter when it changes from outside, such as the other end pulling this one.
  const [applied, setApplied] = useState(value);
  if (value !== applied) {
    setApplied(value);
    setText(value ?? '');
  }

  return (
    <label className="flex w-full items-center gap-2 text-sm sm:w-auto">
      <span className="w-8 shrink-0 sm:w-auto">{label}</span>
      <input
        type="date"
        value={text}
        min="1900-01-01"
        max="2999-12-31"
        onChange={(event) => {
          const next = event.target.value;
          setText(next);
          // Only a whole day is applied; an emptied field means open at that end.
          if (next === '' || isDay(next)) onChange(next || undefined);
        }}
        className={FIELD_CLASS}
      />
    </label>
  );
}
