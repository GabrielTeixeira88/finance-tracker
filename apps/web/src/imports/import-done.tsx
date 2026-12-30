import type { Account, Import } from '@finance-tracker/core';
import { CircleCheck } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { Button, buttonClass } from '../components/button.tsx';
import { filterParams } from '../transactions/filters.ts';

interface ImportDoneProps {
  result: Import;
  account: Account;
  /** Where the rows came from, which is what importing more would start from. */
  source: 'file' | 'pluggy';
  onImportAnother: () => void;
}

/** Says what was imported and where to find it. */
export function ImportDone({ result, account, source, onImportAnother }: ImportDoneProps) {
  const { t } = useTranslation();
  const titleRef = useRef<HTMLHeadingElement>(null);
  const { categorizedCount: categorized, uncategorizedCount: left } = result;
  const where = { account: account.name };

  // The button that was focused is gone; reading goes on from here.
  useEffect(() => titleRef.current?.focus(), []);

  return (
    <div className="flex flex-col items-center rounded-lg border border-line bg-card px-6 py-12 text-center">
      <CircleCheck aria-hidden className="mb-3 size-8 text-gain" />
      <h2 ref={titleRef} tabIndex={-1} className="font-medium outline-none">
        {result.rowCount > 0
          ? t('imports.done.title', { count: result.rowCount })
          : t('imports.done.updated', { count: result.updatedCount })}
      </h2>
      {result.rowCount > 0 && result.updatedCount > 0 && (
        <p className="mt-1 text-sm">{t('imports.done.updated', { count: result.updatedCount })}</p>
      )}
      {result.rowCount > 0 && (
        <p className="mt-1 text-sm text-muted">
          {left === 0
            ? t(categorized > 0 ? 'imports.done.allCategorized' : 'imports.done.where', where)
            : categorized === 0
              ? t('imports.done.uncategorized', where)
              : t('imports.done.someCategorized', { ...where, categorized, count: left })}
        </p>
      )}
      <div className="mt-4 flex flex-wrap justify-center gap-2">
        <Link
          to={`/transactions?${filterParams({ accountId: account.id, everything: true })}`}
          className={buttonClass('primary')}
        >
          {t('imports.done.seeTransactions')}
        </Link>
        <Button onClick={onImportAnother}>
          {source === 'file' ? t('imports.done.another') : t('imports.done.otherDays')}
        </Button>
      </div>
    </div>
  );
}
