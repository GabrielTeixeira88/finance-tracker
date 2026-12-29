import { addDays, type BalancePoint, formatMoney, Money } from '@finance-tracker/core';
import { type PointerEvent, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { LoadError } from '../components/load-error.tsx';
import { formatDay, localToday } from '../i18n/format-day.ts';
import { CHART_HEIGHT, CHART_WIDTH, chartShape } from './chart-shape.ts';
import { percentOf } from './percent-of.ts';
import { useBalanceHistory } from './queries.ts';

export const TREND_RANGES = ['1M', '3M', '6M', 'YTD', '1Y', 'ALL'] as const;
export type TrendRange = (typeof TREND_RANGES)[number];

/** The first day a range covers, up to `today`; none for everything. */
export function rangeStart(range: TrendRange, today: string): string | undefined {
  switch (range) {
    case '1M':
      return addDays(today, -30);
    case '3M':
      return addDays(today, -91);
    case '6M':
      return addDays(today, -182);
    case 'YTD':
      return `${today.slice(0, 4)}-01-01`;
    case '1Y':
      return addDays(today, -365);
    case 'ALL':
      return undefined;
  }
}

/**
 * How the total balance moved: the change over the chosen period, a chart of it day by day,
 * and buttons to choose the period. Shown under the total.
 */
export function BalanceTrend() {
  const { t } = useTranslation();
  const [range, setRange] = useState<TrendRange>('3M');
  const today = localToday();
  const from = rangeStart(range, today);
  const history = useBalanceHistory(from ? { from, to: today } : { to: today });

  // The app has one currency for now; with more, the chart follows the first.
  const points = history.data?.[0]?.points ?? [];

  return (
    <div className="mt-2">
      {history.isError ? (
        <LoadError error={history.error} onRetry={() => void history.refetch()} />
      ) : (
        <>
          <Change points={points} range={range} />
          <BalanceChart points={points} />
        </>
      )}
      <fieldset className="mt-4 flex justify-center gap-1">
        <legend className="sr-only">{t('overview.trend.ranges.label')}</legend>
        {TREND_RANGES.map((option) => (
          <button
            key={option}
            type="button"
            aria-pressed={option === range}
            onClick={() => setRange(option)}
            className="rounded-full px-3 py-1 text-paper-600 text-xs transition-colors hover:text-paper-950 aria-pressed:bg-paper-50 aria-pressed:text-paper-950 aria-pressed:shadow-sm aria-pressed:ring-1 aria-pressed:ring-paper-300 dark:text-paper-400 dark:aria-pressed:bg-paper-800 dark:aria-pressed:text-paper-50 dark:aria-pressed:ring-paper-700 dark:hover:text-paper-50"
          >
            <span aria-hidden>{t(`overview.trend.ranges.short.${option}`)}</span>
            <span className="sr-only">{t(`overview.trend.ranges.long.${option}`)}</span>
          </button>
        ))}
      </fieldset>
    </div>
  );
}

/** The change from the period's first day to its last, in money and as a percentage. */
function Change({ points, range }: { points: BalancePoint[]; range: TrendRange }) {
  const { t, i18n } = useTranslation();
  const first = points[0];
  const last = points.at(-1);
  if (!first || !last) return <p className="h-5" />;

  const start = Money.fromJSON(first.balance);
  const change = Money.fromJSON(last.balance).minus(start);
  // A percentage only makes sense from a positive start.
  const percent = start.isPositive()
    ? new Intl.NumberFormat(i18n.language, {
        style: 'percent',
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
        signDisplay: 'exceptZero',
      }).format((change.isNegative() ? -1 : 1) * (percentOf(change.micros, start.micros) / 100))
    : null;
  const tone = change.isPositive()
    ? 'text-accent-700 dark:text-accent-300'
    : change.isNegative()
      ? 'text-red-700 dark:text-red-400'
      : 'text-paper-600 dark:text-paper-400';

  return (
    <p className="flex flex-wrap items-center gap-x-2 text-sm">
      <span className={`tabular-nums ${tone}`}>
        {change.isPositive() ? '+' : ''}
        {formatMoney(change, i18n.language)}
      </span>
      {percent && (
        <>
          <span aria-hidden className="text-paper-300 dark:text-paper-700">
            |
          </span>
          <span className={`tabular-nums ${tone}`}>{percent}</span>
        </>
      )}
      <span className="text-paper-600 dark:text-paper-400">
        {t(`overview.trend.ranges.long.${range}`)}
      </span>
    </p>
  );
}

/**
 * The total balance day by day as a shaded line, with the day under the pointer marked and
 * its balance shown. The figures it draws are also in the text around it, so screen readers
 * get a one-sentence summary instead.
 */
function BalanceChart({ points }: { points: BalancePoint[] }) {
  const { t, i18n } = useTranslation();
  const box = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState<number | null>(null);
  const shape = useMemo(
    () => chartShape(points.map((point) => Money.fromJSON(point.balance).micros)),
    [points],
  );
  const first = points[0];
  const last = points.at(-1);

  function follow(event: PointerEvent<HTMLDivElement>) {
    const rect = box.current?.getBoundingClientRect();
    if (!rect || points.length === 0) return;
    const fraction = Math.min(Math.max((event.clientX - rect.left) / rect.width, 0), 1);
    setActive(Math.round(fraction * (points.length - 1)));
  }

  const point = active === null ? undefined : points[active];
  const position = active === null ? undefined : shape.positions[active];

  return (
    <div
      ref={box}
      role="img"
      aria-label={
        first && last
          ? t('overview.trend.summary', {
              from: formatDay(first.date, i18n.language),
              to: formatDay(last.date, i18n.language),
              first: formatMoney(Money.fromJSON(first.balance), i18n.language),
              last: formatMoney(Money.fromJSON(last.balance), i18n.language),
            })
          : t('overview.trend.empty')
      }
      onPointerMove={follow}
      onPointerLeave={() => setActive(null)}
      className="relative mt-4 h-64 w-full touch-none select-none text-accent-600 dark:text-accent-400"
    >
      <svg
        aria-hidden
        viewBox={`0 0 ${CHART_WIDTH} ${CHART_HEIGHT}`}
        preserveAspectRatio="none"
        className="absolute inset-0 size-full overflow-visible"
      >
        <defs>
          <linearGradient id="balance-area" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0%" stopColor="currentColor" stopOpacity="0.28" />
            <stop offset="100%" stopColor="currentColor" stopOpacity="0.02" />
          </linearGradient>
        </defs>
        <path d={shape.area} fill="url(#balance-area)" />
        <path
          d={shape.line}
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinejoin="round"
          vectorEffect="non-scaling-stroke"
        />
      </svg>

      {point && position && (
        <>
          <div
            aria-hidden
            className="absolute inset-y-0 w-px bg-paper-400/60 dark:bg-paper-600/60"
            style={{ left: `${position.x * 100}%` }}
          />
          <div
            aria-hidden
            className="absolute size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-current ring-2 ring-paper-50 dark:ring-paper-950"
            style={{ left: `${position.x * 100}%`, top: `${position.y * 100}%` }}
          />
          <div
            aria-hidden
            className="absolute top-0 -translate-x-1/2 whitespace-nowrap rounded-md bg-paper-50 px-3 py-2 text-xs shadow-md ring-1 ring-paper-300 dark:bg-paper-900 dark:ring-paper-700"
            style={{ left: `clamp(5rem, ${position.x * 100}%, calc(100% - 5rem))` }}
          >
            <p className="text-paper-600 dark:text-paper-400">
              {formatDay(point.date, i18n.language)}
            </p>
            <p className="font-semibold text-paper-950 tabular-nums dark:text-paper-50">
              {formatMoney(Money.fromJSON(point.balance), i18n.language)}
            </p>
          </div>
        </>
      )}
    </div>
  );
}
