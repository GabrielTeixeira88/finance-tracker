import type { Account, Import } from '@finance-tracker/core';
import { CircleCheck } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { Button, buttonClass } from '../components/button.tsx';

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

  // The button that was focused is gone; reading goes on from here.
  useEffect(() => titleRef.current?.focus(), []);

  return (
    <div className="flex flex-col items-center rounded-lg border border-paper-200 bg-paper-100 dark:bg-paper-900 px-6 py-12 text-center dark:border-paper-800">
      <CircleCheck aria-hidden className="mb-3 size-8 text-emerald-600 dark:text-emerald-400" />
      <h2 ref={titleRef} tabIndex={-1} className="font-medium outline-none">
        {result.rowCount > 0
          ? t('imports.done.title', { count: result.rowCount })
          : t('imports.done.updated', { count: result.updatedCount })}
      </h2>
      {result.rowCount > 0 && result.updatedCount > 0 && (
        <p className="mt-1 text-sm">{t('imports.done.updated', { count: result.updatedCount })}</p>
      )}
      {result.rowCount > 0 && (
        <p className="mt-1 text-sm text-paper-600 dark:text-paper-400">
          {t('imports.done.description', { account: account.name })}
        </p>
      )}
      <div className="mt-4 flex flex-wrap justify-center gap-2">
        <Link
          to={`/transactions?account=${encodeURIComponent(account.id)}`}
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
