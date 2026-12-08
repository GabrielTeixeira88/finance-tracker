import {
  type Account,
  formatMoney,
  IMPORT_ROW_STATUSES,
  type ImportPreview,
  type ImportPreviewRow,
  type ImportRowStatus,
  Money,
} from '@finance-tracker/core';
import { CopyCheck, type LucideIcon, TriangleAlert } from 'lucide-react';
import { useId } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '../components/button.tsx';
import { formatShortDay } from '../i18n/format-day.ts';

/** Marks for the rows that need a second look. New rows, the usual case, have none. */
const STATUS_MARKS: Record<
  Exclude<ImportRowStatus, 'new'>,
  { icon: LucideIcon; className: string }
> = {
  duplicate: {
    icon: CopyCheck,
    className: 'bg-zinc-100 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300',
  },
  possible_duplicate: {
    icon: TriangleAlert,
    className:
      'bg-amber-50 text-amber-800 ring-1 ring-amber-200 ring-inset dark:bg-amber-950/60 dark:text-amber-300 dark:ring-amber-900',
  },
};

interface ImportPreviewSectionProps {
  fileName: string;
  account: Account;
  preview: ImportPreview;
  onChooseAnother: () => void;
}

/** What importing the file would do: a summary, then each row with its status. */
export function ImportPreviewSection({
  fileName,
  account,
  preview,
  onChooseAnother,
}: ImportPreviewSectionProps) {
  const { t } = useTranslation();
  const headingId = useId();
  // What each status that needs a second look means, for those the file has.
  const notes = (['duplicate', 'possible_duplicate'] as const).filter((status) =>
    preview.rows.some((row) => row.status === status),
  );

  return (
    <section aria-labelledby={headingId}>
      <div className="mb-4 flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <h2 id={headingId} className="font-semibold text-base">
            {t('imports.preview.title')}
          </h2>
          <p className="break-words text-sm text-zinc-600 dark:text-zinc-400">
            {t('imports.preview.source', { file: fileName, account: account.name })}
          </p>
        </div>
        <Button onClick={onChooseAnother}>{t('imports.preview.another')}</Button>
      </div>

      <div className="mb-4 flex flex-col gap-1 text-sm">
        <p>
          <Summary rows={preview.rows} />
        </p>
        {preview.skipped > 0 && (
          <p className="text-zinc-600 dark:text-zinc-400">
            {t('imports.preview.skipped', { count: preview.skipped })}
          </p>
        )}
        {notes.map((status) => (
          <p key={status} className="text-zinc-600 dark:text-zinc-400">
            {t(`imports.preview.statusNotes.${status}`)}
          </p>
        ))}
      </div>

      {preview.rows.length > 0 && (
        <ul className="divide-y divide-zinc-200 overflow-hidden rounded-lg border border-zinc-200 dark:divide-zinc-800 dark:border-zinc-800">
          {preview.rows.map((row) => (
            <PreviewRow key={row.index} row={row} />
          ))}
        </ul>
      )}
    </section>
  );
}

/** "6 transações no arquivo: 4 novas, 1 já importada e 1 possível duplicata." */
function Summary({ rows }: { rows: ImportPreviewRow[] }) {
  const { t, i18n } = useTranslation();

  if (rows.length === 0) return t('imports.preview.empty');
  const counts = IMPORT_ROW_STATUSES.map((status) => ({
    status,
    count: rows.filter((row) => row.status === status).length,
  })).filter(({ count }) => count > 0);
  const parts = counts.map(({ status, count }) => t(`imports.preview.counts.${status}`, { count }));
  const list = new Intl.ListFormat(i18n.language, { type: 'conjunction' }).format(parts);
  return `${t('imports.preview.rows', { count: rows.length })}: ${list}.`;
}

function PreviewRow({ row }: { row: ImportPreviewRow }) {
  const { t, i18n } = useTranslation();
  const money = Money.fromJSON(row.amount);
  const amount = formatMoney(money, i18n.language);
  const mark = row.status === 'new' ? null : STATUS_MARKS[row.status];

  return (
    <li className="flex items-center justify-between gap-4 px-4 py-3">
      <div className="min-w-0">
        <p className="break-words font-medium text-sm">
          {row.description || t('imports.preview.noDescription')}
        </p>
        <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-zinc-600 dark:text-zinc-400">
          <span>{formatShortDay(row.date, i18n.language)}</span>
          {mark && (
            <span
              className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-medium text-xs ${mark.className}`}
            >
              <mark.icon aria-hidden className="size-3.5" />
              {t(`imports.preview.statuses.${row.status}`)}
            </span>
          )}
        </p>
      </div>
      <span
        className={`shrink-0 font-medium text-sm tabular-nums ${money.isPositive() ? 'text-emerald-700 dark:text-emerald-400' : ''}`}
      >
        {money.isPositive() ? `+${amount}` : amount}
      </span>
    </li>
  );
}
