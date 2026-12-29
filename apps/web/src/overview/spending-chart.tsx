import { type Currency, formatMoney, Money } from '@finance-tracker/core';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  formatDay,
  formatDayAndMonth,
  formatMonth,
  formatShortMonthName,
} from '../i18n/format-day.ts';
import { percentOf } from './percent-of.ts';
import type { Grain, Slot } from './period.ts';

/** The most places under the bars that get a label. */
const MAX_LABELS = 20;

export interface Bar extends Slot {
  spent: Money;
}

interface SpendingChartProps {
  bars: Bar[];
  grain: Grain;
  currency: Currency;
}

/** The mean of the bars that cover their whole day, week or month. Null without any. */
export function averageSpent(bars: Bar[], currency: Currency): Money | null {
  const whole = bars.filter((bar) => !bar.empty && !bar.partial);
  if (whole.length === 0) return null;
  const total = Money.sum(
    whole.map((bar) => bar.spent),
    currency,
  );
  return Money.fromMicros(total.micros / BigInt(whole.length), currency);
}

/**
 * A bar for what each day, week or month cost, with a dashed line for the average. Pointing at a
 * bar shows its amount. Screen readers get a sentence instead, and the figures around it.
 */
export function SpendingChart({ bars, grain, currency }: SpendingChartProps) {
  const { t, i18n } = useTranslation();
  const [active, setActive] = useState<number | null>(null);
  const average = averageSpent(bars, currency);
  let highest: Bar | undefined;
  for (const bar of bars) {
    if (!highest || bar.spent.compare(highest.spent) > 0) highest = bar;
  }
  const top = highest?.spent.micros ?? 0n;
  const labelEvery = bars.length > MAX_LABELS ? Math.ceil(bars.length / 13) : 1;

  /** What a bar covers, in full. */
  function name(bar: Bar): string {
    if (grain === 'day') return formatDay(bar.from, i18n.language);
    if (grain === 'month' && !bar.partial) return formatMonth(bar.from.slice(0, 7), i18n.language);
    return t('overview.chart.range', {
      from: formatDayAndMonth(bar.from, i18n.language),
      to: formatDayAndMonth(bar.to, i18n.language),
    });
  }

  function label(bar: Bar): string {
    if (grain === 'day') return String(Number(bar.from.slice(8)));
    return grain === 'week'
      ? formatDayAndMonth(bar.from, i18n.language)
      : formatShortMonthName(bar.from.slice(0, 7), i18n.language);
  }

  const shown = active === null ? undefined : bars[active];

  return (
    <div>
      <div
        role="img"
        aria-label={
          highest && top > 0n
            ? t('overview.chart.summary', {
                title: t(`overview.chart.titles.${grain}`),
                highest: formatMoney(highest.spent, i18n.language),
                when: name(highest),
              })
            : t('overview.chart.empty')
        }
        onPointerLeave={() => setActive(null)}
        className="relative flex h-50 items-end gap-1 px-1 sm:gap-2.5"
      >
        {bars.map((bar, index) => (
          <div
            key={bar.from}
            onPointerEnter={() => setActive(bar.empty ? null : index)}
            className="flex h-full min-w-0 flex-1 items-end"
          >
            {!bar.empty && (
              <div
                className={`min-h-0.5 w-full rounded-t bg-linear-to-b from-spend-top to-spend-bottom ${active === index ? 'brightness-115' : ''}`}
                style={{ height: `${percentOf(bar.spent.micros, top)}%` }}
              />
            )}
          </div>
        ))}
        {average && top > 0n && (
          <div
            className="pointer-events-none absolute inset-x-0 border-faint border-t-[1.5px] border-dashed"
            style={{ bottom: `${percentOf(average.micros, top)}%` }}
          />
        )}
        {shown && active !== null && (
          <div
            className="pointer-events-none absolute -top-1.5 z-10 -translate-x-1/2 whitespace-nowrap rounded-lg border border-line-strong bg-page px-3 py-2 text-xs shadow-lg"
            style={{
              // Half the longest date it can hold, so it never sticks out at either end.
              left: `clamp(8.75rem, ${((active + 0.5) / bars.length) * 100}%, calc(100% - 8.75rem))`,
            }}
          >
            <p className="text-muted first-letter:uppercase">{name(shown)}</p>
            <p className="font-semibold text-sm">{formatMoney(shown.spent, i18n.language)}</p>
          </div>
        )}
      </div>
      <div aria-hidden className="flex gap-1 px-1 pt-1.5 text-[0.65625rem] text-muted sm:gap-2.5">
        {bars.map((bar, index) => (
          <span key={bar.from} className="flex min-w-0 flex-1 justify-center whitespace-nowrap">
            {index % labelEvery === 0 && label(bar)}
          </span>
        ))}
      </div>
    </div>
  );
}

/** What the bars and the dashed line are. */
export function ChartLegend({ grain }: { grain: Grain }) {
  const { t } = useTranslation();
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-muted text-xs">
      <span className="inline-flex items-center gap-1.5">
        <span aria-hidden className="size-2.25 rounded-xs bg-spend-top" />
        {t(`overview.chart.bars.${grain}`)}
      </span>
      <span className="inline-flex items-center gap-1.5">
        <span aria-hidden className="w-2.5 border-faint border-t-2 border-dotted" />
        {t(`overview.chart.averages.${grain}`)}
      </span>
    </div>
  );
}
