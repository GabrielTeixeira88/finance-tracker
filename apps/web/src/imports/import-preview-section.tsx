import {
  type Account,
  formatMoney,
  IMPORT_ROW_STATUSES,
  type Import,
  type ImportFileInput,
  type ImportPreview,
  type ImportPreviewRow,
  type ImportRowStatus,
  Money,
  type SyncPreviewInput,
} from '@finance-tracker/core';
import {
  Clock,
  CopyCheck,
  CreditCard,
  type LucideIcon,
  RefreshCw,
  TriangleAlert,
} from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { errorMessage } from '../api/error-message.ts';
import { Button } from '../components/button.tsx';
import { formatShortDay } from '../i18n/format-day.ts';
import { useCreateImport, useCreateSync } from './queries.ts';

/** Marks for the rows that need a second look. New rows, the usual case, have none. */
const STATUS_MARKS: Record<
  Exclude<ImportRowStatus, 'new'>,
  { icon: LucideIcon; className: string }
> = {
  changed: {
    icon: RefreshCw,
    className:
      'bg-amber-50 text-amber-800 ring-1 ring-amber-200 ring-inset dark:bg-amber-950/60 dark:text-amber-300 dark:ring-amber-900',
  },
  duplicate: {
    icon: CopyCheck,
    className: 'bg-paper-100 text-paper-700 dark:bg-paper-800 dark:text-paper-300',
  },
  possible_duplicate: {
    icon: TriangleAlert,
    className:
      'bg-amber-50 text-amber-800 ring-1 ring-amber-200 ring-inset dark:bg-amber-950/60 dark:text-amber-300 dark:ring-amber-900',
  },
};

/** The mark for a row the bank hasn't settled yet. */
const PENDING_MARK = {
  icon: Clock,
  className:
    'bg-sky-50 text-sky-800 ring-1 ring-sky-200 ring-inset dark:bg-sky-950/60 dark:text-sky-300 dark:ring-sky-900',
};

/** The mark for a row that looks like a credit card's bill being paid. */
const BILL_PAYMENT_MARK = {
  icon: CreditCard,
  className: 'bg-paper-200 text-paper-800 dark:bg-paper-800 dark:text-paper-200',
};

const CHECKBOX_CLASS = 'size-4 shrink-0 accent-accent-600 dark:accent-accent-500';

const ROW_SELECT_CLASS =
  'block max-w-full rounded-md border border-paper-300 bg-paper-50 py-1 pl-2 text-sm shadow-sm focus:border-accent-500 focus:outline-2 focus:outline-accent-500/30 aria-invalid:border-red-600 dark:border-paper-700 dark:bg-paper-900 dark:aria-invalid:border-red-400';

/** Recording a row as income or an expense, by its sign, rather than as a transfer. */
const BY_SIGN = 'by-sign';

/** Where the previewed rows came from, which importing them sends again. */
export type PreviewSource =
  | { kind: 'file'; file: ImportFileInput }
  | { kind: 'pluggy'; range: SyncPreviewInput };

interface ImportPreviewSectionProps {
  source: PreviewSource;
  account: Account;
  /** The active accounts, sorted by name. A row can be made a transfer with any other one. */
  accounts: Account[];
  preview: ImportPreview;
  onChooseAnother: () => void;
  onImported: (result: Import) => void;
}

/**
 * What importing the rows would do: a summary, then each row with its status and a box to mark
 * it for importing. New rows start marked; possible duplicates, pending rows and new amounts
 * for transactions already imported unmarked; and rows already imported cannot be marked. A marked row becomes income or an expense by its
 * sign, unless it is made a transfer with another account. A card's bill being paid has no such
 * default, since either would count the card's purchases twice: the person has to choose.
 */
export function ImportPreviewSection({
  source,
  account,
  accounts,
  preview,
  onChooseAnother,
  onImported,
}: ImportPreviewSectionProps) {
  const { t, i18n } = useTranslation();
  const headingId = useId();
  const headingRef = useRef<HTMLHeadingElement>(null);
  const [chosen, setChosen] = useState(
    () =>
      new Set(
        preview.rows.filter((row) => row.status === 'new' && !row.pending).map((row) => row.index),
      ),
  );
  // How each row was chosen to be recorded: by its sign, or the other account of a transfer.
  const [choices, setChoices] = useState<ReadonlyMap<number, string>>(new Map());
  const [asked, setAsked] = useState(false);
  const choiceOf = (row: ImportPreviewRow) =>
    choices.get(row.index) ?? (asksForAccount(row) ? '' : BY_SIGN);
  const selectId = (row: ImportPreviewRow) => `${headingId}-row-${row.index}`;
  const others = accounts.filter((item) => item.id !== account.id);
  const createImport = useCreateImport();
  const createSync = useCreateSync();
  const create = source.kind === 'file' ? createImport : createSync;
  const fromFile = source.kind === 'file';
  const importable = preview.rows.filter((row) => row.status !== 'duplicate');
  // Bill payments about to be imported without saying which account is on the other side.
  const undecided = importable.filter((row) => chosen.has(row.index) && choiceOf(row) === '');
  // What each mark that needs a second look means, for those the rows have.
  const notes = [
    ...(['changed', 'duplicate', 'possible_duplicate'] as const).filter((status) =>
      preview.rows.some((row) => row.status === status),
    ),
    ...(preview.rows.some((row) => row.pending) ? (['pending'] as const) : []),
    ...(importable.some(asksForAccount) ? (['billPayment'] as const) : []),
  ];
  const day = (value: string) => formatShortDay(value, i18n.language);
  const updating = importable.filter(
    (row) => row.status === 'changed' && chosen.has(row.index),
  ).length;
  const creating = chosen.size - updating;

  // The form that was focused is gone; reading goes on from the preview's heading.
  useEffect(() => headingRef.current?.focus(), []);

  function toggle(index: number) {
    setChosen((current) => {
      const next = new Set(current);
      if (!next.delete(index)) next.add(index);
      return next;
    });
  }

  function submit() {
    const [first] = undecided;
    if (first) {
      setAsked(true);
      document.getElementById(selectId(first))?.focus();
      return;
    }
    const rows = importable.filter((row) => chosen.has(row.index));
    const transfer = (row: ImportPreviewRow) => {
      const choice = choiceOf(row);
      return choice === BY_SIGN ? {} : { transferAccountId: choice };
    };
    if (source.kind === 'file') {
      const picked = rows.map((row) => ({ index: row.index, ...transfer(row) }));
      createImport.mutate({ ...source.file, rows: picked }, { onSuccess: onImported });
      return;
    }
    // Pluggy's list can change, so its rows are chosen by Pluggy's id rather than position.
    const picked = rows.map((row) => ({ externalId: row.externalId ?? '', ...transfer(row) }));
    createSync.mutate({ ...source.range, rows: picked }, { onSuccess: onImported });
  }

  return (
    <section aria-labelledby={headingId}>
      <div className="mb-4 flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <h2
            id={headingId}
            ref={headingRef}
            tabIndex={-1}
            className="font-semibold text-base outline-none"
          >
            {t('imports.preview.title')}
          </h2>
          <p className="break-words text-sm text-paper-600 dark:text-paper-400">
            {source.kind === 'file'
              ? t('imports.preview.source', { file: source.file.fileName, account: account.name })
              : t('imports.preview.pluggySource', {
                  from: day(source.range.from),
                  to: day(source.range.to),
                  account: account.name,
                })}
          </p>
        </div>
        <Button onClick={onChooseAnother}>
          {fromFile ? t('imports.preview.another') : t('imports.preview.otherDays')}
        </Button>
      </div>

      <div className="mb-4 flex flex-col gap-1 text-sm">
        <p>
          <Summary rows={preview.rows} fromFile={fromFile} />
        </p>
        {preview.skipped > 0 && (
          <p className="text-paper-600 dark:text-paper-400">
            {t('imports.preview.skipped', { count: preview.skipped })}
          </p>
        )}
        {preview.unconverted > 0 && (
          <p className="text-amber-800 dark:text-amber-300">
            {t('imports.preview.unconverted', { count: preview.unconverted })}
          </p>
        )}
        {notes.map((status) => (
          <p key={status} className="text-paper-600 dark:text-paper-400">
            {t(`imports.preview.statusNotes.${status}`)}
          </p>
        ))}
        {preview.rows.length > 0 && importable.length === 0 && (
          <p className="font-medium">
            {fromFile ? t('imports.preview.nothingNew') : t('imports.preview.periodNothingNew')}
          </p>
        )}
      </div>

      {preview.rows.length > 0 && (
        <div className="overflow-hidden rounded-lg border border-paper-200 bg-paper-100 dark:bg-paper-900 dark:border-paper-800">
          {importable.length > 0 && (
            <ChooseAll
              importable={importable}
              chosen={chosen}
              onChange={(all) => setChosen(new Set(all ? importable.map((row) => row.index) : []))}
            />
          )}
          <ul className="divide-y divide-paper-200 dark:divide-paper-800">
            {preview.rows.map((row) => (
              <PreviewRow
                key={row.index}
                row={row}
                checked={chosen.has(row.index)}
                onToggle={() => toggle(row.index)}
                others={others}
                selectId={selectId(row)}
                choice={choiceOf(row)}
                missing={asked && choiceOf(row) === ''}
                onChoose={(choice) =>
                  setChoices((current) => new Map(current).set(row.index, choice))
                }
              />
            ))}
          </ul>
        </div>
      )}

      {importable.length > 0 && (
        // Stays in view at the bottom of the window while the rows scroll past.
        <div className="sticky bottom-0 mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 border-paper-200 border-t bg-paper-50 py-4 dark:border-paper-800 dark:bg-paper-950">
          <Button
            variant="primary"
            onClick={submit}
            disabled={chosen.size === 0 || create.isPending}
          >
            {create.isPending
              ? t('imports.preview.importing')
              : chosen.size === 0
                ? t('imports.preview.import')
                : creating === 0
                  ? t('imports.preview.update', { count: updating })
                  : [
                      t('imports.preview.submit', { count: creating }),
                      updating > 0 && t('imports.preview.andUpdate', { count: updating }),
                    ]
                      .filter(Boolean)
                      .join(' ')}
          </Button>
          {asked && undecided.length > 0 ? (
            <p role="alert" className="text-red-700 text-sm dark:text-red-400">
              {t('imports.preview.billPaymentMissing', { count: undecided.length })}
            </p>
          ) : create.error ? (
            <p role="alert" className="text-red-700 text-sm dark:text-red-400">
              {errorMessage(create.error, t)}
            </p>
          ) : (
            chosen.size === 0 && (
              <p className="text-sm text-paper-600 dark:text-paper-400">
                {t('imports.preview.noneChosen')}
              </p>
            )
          )}
        </div>
      )}
    </section>
  );
}

/** Whether a row is a bill payment to import, which needs the account on the other side. */
const asksForAccount = (row: ImportPreviewRow) =>
  row.billPayment && (row.status === 'new' || row.status === 'possible_duplicate');

/** "6 transações no arquivo: 4 novas, 1 já importada e 1 possível duplicata." */
function Summary({ rows, fromFile }: { rows: ImportPreviewRow[]; fromFile: boolean }) {
  const { t, i18n } = useTranslation();

  if (rows.length === 0) {
    return fromFile ? t('imports.preview.empty') : t('imports.preview.periodEmpty');
  }
  const counts = IMPORT_ROW_STATUSES.map((status) => ({
    status,
    count: rows.filter((row) => row.status === status).length,
  })).filter(({ count }) => count > 0);
  const parts = counts.map(({ status, count }) => t(`imports.preview.counts.${status}`, { count }));
  const list = new Intl.ListFormat(i18n.language, { type: 'conjunction' }).format(parts);
  const total = fromFile
    ? t('imports.preview.rows', { count: rows.length })
    : t('imports.preview.periodRows', { count: rows.length });
  return `${total}: ${list}.`;
}

interface ChooseAllProps {
  importable: ImportPreviewRow[];
  chosen: Set<number>;
  onChange: (all: boolean) => void;
}

/** Marks every row that can be imported, or none; shown half-marked when only some are. */
function ChooseAll({ importable, chosen, onChange }: ChooseAllProps) {
  const { t } = useTranslation();
  const all = importable.every((row) => chosen.has(row.index));

  return (
    <label className="flex cursor-pointer items-center gap-3 border-paper-200 border-b bg-paper-50 px-4 py-2 font-medium text-sm dark:border-paper-800 dark:bg-paper-900">
      <input
        type="checkbox"
        checked={all}
        ref={(input) => {
          if (input) input.indeterminate = !all && chosen.size > 0;
        }}
        onChange={() => onChange(!all)}
        className={CHECKBOX_CLASS}
      />
      {t('imports.preview.chooseAll')}
    </label>
  );
}

interface PreviewRowProps {
  row: ImportPreviewRow;
  checked: boolean;
  onToggle: () => void;
  /** The accounts the row can be a transfer with. */
  others: Account[];
  selectId: string;
  /** `BY_SIGN`, the other account of a transfer, or empty while a bill payment has neither. */
  choice: string;
  /** Whether importing was tried without this row's choice. */
  missing: boolean;
  onChoose: (choice: string) => void;
}

function PreviewRow({
  row,
  checked,
  onToggle,
  others,
  selectId,
  choice,
  missing,
  onChoose,
}: PreviewRowProps) {
  const { t, i18n } = useTranslation();
  const money = Money.fromJSON(row.amount);
  const amount = formatMoney(money, i18n.language);
  const mark = row.status === 'new' ? null : STATUS_MARKS[row.status];
  const imported = row.status === 'duplicate';
  const leaving = money.isNegative();
  // One already imported stays what it is: only its amount can change.
  const canChoose =
    asksForAccount(row) || (others.length > 0 && !imported && row.status !== 'changed');
  const description = row.description || t('imports.preview.noDescription');
  const bySign = (
    <option value={BY_SIGN}>{t(`transactions.kinds.${leaving ? 'expense' : 'income'}`)}</option>
  );

  return (
    <li>
      {/* The whole row marks it. A label holds only inline content, so the lines are spans. */}
      <label
        className={`flex items-center gap-3 px-4 py-3 ${imported ? '' : 'cursor-pointer transition-colors hover:bg-paper-50 dark:hover:bg-paper-900'}`}
      >
        <input
          type="checkbox"
          checked={!imported && checked}
          disabled={imported}
          onChange={onToggle}
          className={CHECKBOX_CLASS}
        />
        <span
          className={`flex min-w-0 flex-1 items-center justify-between gap-4 ${imported ? 'opacity-60' : ''}`}
        >
          <span className="min-w-0">
            <span className="block break-words font-medium text-sm">{description}</span>
            <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-paper-600 dark:text-paper-400">
              <span>{formatShortDay(row.date, i18n.language)}</span>
              {mark && <Badge {...mark} label={t(`imports.preview.statuses.${row.status}`)} />}
              {row.status === 'changed' && row.match && (
                <span>
                  {t('imports.preview.matchAmount', {
                    amount: formatMoney(Money.fromJSON(row.match.amount), i18n.language),
                  })}
                </span>
              )}
              {row.status === 'possible_duplicate' && row.match && row.match.date !== row.date && (
                <span>
                  {t('imports.preview.matchDay', {
                    day: formatShortDay(row.match.date, i18n.language),
                  })}
                </span>
              )}
              {row.pending && <Badge {...PENDING_MARK} label={t('imports.preview.pending')} />}
              {asksForAccount(row) && (
                <Badge {...BILL_PAYMENT_MARK} label={t('imports.preview.billPayment')} />
              )}
            </span>
          </span>
          <span
            className={`shrink-0 font-medium text-sm tabular-nums ${money.isPositive() ? 'text-emerald-700 dark:text-emerald-400' : ''}`}
          >
            {money.isPositive() ? `+${amount}` : amount}
          </span>
        </span>
      </label>
      {/* Outside the label, which would otherwise take the select as its own. */}
      {checked && canChoose && (
        // Lined up with the description, past the box.
        <div className="pr-4 pb-3 pl-11">
          <select
            id={selectId}
            value={choice}
            onChange={(event) => onChoose(event.target.value)}
            aria-label={t('imports.preview.postAs', { description })}
            aria-invalid={missing || undefined}
            className={ROW_SELECT_CLASS}
          >
            {asksForAccount(row) ? (
              <option value="" disabled>
                {t(`imports.preview.${leaving ? 'chooseCard' : 'choosePayer'}`)}
              </option>
            ) : (
              bySign
            )}
            {others.map((other) => (
              <option key={other.id} value={other.id}>
                {leaving
                  ? t('imports.preview.transferTo', { account: other.name })
                  : t('imports.preview.transferFrom', { account: other.name })}
              </option>
            ))}
            {asksForAccount(row) && bySign}
          </select>
        </div>
      )}
    </li>
  );
}

function Badge({
  icon: Icon,
  className,
  label,
}: {
  icon: LucideIcon;
  className: string;
  label: string;
}) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-medium text-xs ${className}`}
    >
      <Icon aria-hidden className="size-3.5" />
      {label}
    </span>
  );
}
