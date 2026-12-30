import {
  type Category,
  formatMoney,
  type InstallmentPart,
  type InstallmentPurchase,
  Money,
} from '@finance-tracker/core';
import { useTranslation } from 'react-i18next';

interface ExpectedPartsProps {
  parts: { purchase: InstallmentPurchase; part: InstallmentPart }[];
  categories: Category[];
}

const TAG_CLASS =
  'shrink-0 rounded-full bg-sunk px-2 text-[0.65625rem] text-muted leading-[1.1875rem]';

/** Installments that a bill will have, though their transactions have not arrived. */
export function ExpectedParts({ parts, categories }: ExpectedPartsProps) {
  const { t, i18n } = useTranslation();

  return (
    <ul
      aria-label={t('cards.expectedParts')}
      className="mb-3 divide-y divide-line rounded-lg border border-line border-dashed"
    >
      {parts.map(({ purchase: { name, count, categoryId }, part }, index) => (
        <li
          // The same store can have two purchases on the same part.
          // biome-ignore lint/suspicious/noArrayIndexKey: the list is never reordered
          key={index}
          className="flex h-11 items-center gap-2 px-3.5 text-[0.75rem]"
        >
          <span className="min-w-0 truncate font-medium">{name}</span>
          <span className={TAG_CLASS}>{t('cards.part', { number: part.number, count })}</span>
          <span className={TAG_CLASS}>{t('cards.expectedTag')}</span>
          <span className="ml-auto truncate text-muted max-md:hidden">
            {categories.find(({ id }) => id === categoryId)?.name ??
              t('overview.spending.uncategorized')}
          </span>
          <span className="w-32 shrink-0 whitespace-nowrap text-right font-medium text-muted text-sm max-md:ml-auto">
            {formatMoney(Money.fromJSON(part.amount).negate(), i18n.language)}
          </span>
        </li>
      ))}
    </ul>
  );
}
