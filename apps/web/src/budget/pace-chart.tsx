import { formatMoney } from '@finance-tracker/core';
import { useTranslation } from 'react-i18next';
import { percentOf } from '../overview/percent-of.ts';
import type { Pace } from './pace.ts';

/** Room above the highest point for the label, in percent of the chart. */
const HEADROOM = 24;

/** Spending so far as a line, over a dashed one for the plan. */
export function PaceChart({ pace: { planned, spent, under } }: { pace: Pace }) {
  const { t, i18n } = useTranslation();
  let highest = 0n;
  for (const { micros } of [...planned, ...spent]) if (micros > highest) highest = micros;
  const x = (index: number) => (index / Math.max(1, planned.length - 1)) * 100;
  const y = (micros: bigint) => 100 - percentOf(micros, highest) * (1 - HEADROOM / 100);
  const path = (amounts: typeof planned) =>
    amounts
      .map(({ micros }, index) => `${index === 0 ? 'M' : 'L'}${x(index)} ${y(micros)}`)
      .join('');
  const today = { x: x(spent.length - 1), y: y(spent.at(-1)?.micros ?? 0n) };
  const ahead = under.isNegative();

  return (
    <figure className="mt-4">
      <div className="relative h-24">
        <svg
          aria-hidden="true"
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          className="size-full overflow-visible"
        >
          <path
            d={path(planned)}
            fill="none"
            strokeWidth="1.2"
            strokeDasharray="4 4"
            vectorEffect="non-scaling-stroke"
            className="stroke-faint"
          />
          <path
            d={path(spent)}
            fill="none"
            strokeWidth="2.2"
            strokeLinejoin="round"
            vectorEffect="non-scaling-stroke"
            className={ahead ? 'stroke-loss' : 'stroke-spend'}
          />
        </svg>
        <span
          aria-hidden
          className={`-translate-1/2 absolute size-2.5 rounded-full border-2 border-card ${ahead ? 'bg-loss' : 'bg-spend'}`}
          style={{ left: `${today.x}%`, top: `${today.y}%` }}
        />
        <figcaption
          className={`absolute whitespace-nowrap rounded-full px-2 py-0.5 font-medium text-[0.625rem] text-page ${ahead ? 'bg-loss' : 'bg-spend'}`}
          style={{
            // On the side of today with more room, just above the line.
            ...(today.x > 50 ? { right: `${100 - today.x}%` } : { left: `${today.x}%` }),
            bottom: `calc(${100 - today.y}% + 0.625rem)`,
          }}
        >
          {t(ahead ? 'overview.budget.ahead' : 'overview.budget.under', {
            amount: formatMoney(under.abs(), i18n.language),
          })}
        </figcaption>
      </div>
      <p className="mt-1.5 flex justify-between text-muted text-xs">
        <span>{t('overview.budget.dayOnly', { day: 1 })}</span>
        <span>{t('overview.budget.dayOnly', { day: planned.length })}</span>
      </p>
    </figure>
  );
}
