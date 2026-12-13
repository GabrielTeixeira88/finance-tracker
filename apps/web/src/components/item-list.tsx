import { Archive, ArchiveRestore, type LucideIcon, Pencil } from 'lucide-react';
import { type ReactNode, useId } from 'react';
import { useTranslation } from 'react-i18next';
import { errorMessage } from '../api/error-message.ts';
import { Button } from './button.tsx';

/** A bordered list of ItemRows. */
export function ItemList({ children }: { children: ReactNode }) {
  return (
    <ul className="divide-y divide-paper-200 rounded-lg border border-paper-200 bg-paper-100 dark:bg-paper-900 dark:divide-paper-800 dark:border-paper-800">
      {children}
    </ul>
  );
}

interface ItemRowProps {
  name: string;
  /** A second line, such as the account type. */
  detail?: string;
  /** Shown at the end of the row, before the buttons, such as an account's balance. */
  value?: ReactNode;
  archived: boolean;
  onEdit: () => void;
  onToggleArchived: () => void;
  /** True while archiving or restoring. */
  busy: boolean;
  /** Why the last archive or restore failed, if it did. */
  error: unknown;
}

/** One named item with Edit and Archive (or Restore) buttons. */
export function ItemRow({
  name,
  detail,
  value,
  archived,
  onEdit,
  onToggleArchived,
  busy,
  error,
}: ItemRowProps) {
  const { t } = useTranslation();

  return (
    <li className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3">
      {/*
       * The name and value share a line. With a value they need more room, so on a narrow
       * screen the buttons go below them rather than squeeze the name.
       */}
      <div
        className={`flex min-w-0 grow items-center justify-between gap-4 ${value != null ? 'basis-72' : ''} ${archived ? 'text-paper-500' : ''}`}
      >
        <div className="min-w-0">
          <p className="font-medium">{name}</p>
          {detail && <p className="text-sm text-paper-600 dark:text-paper-400">{detail}</p>}
          {error != null && (
            <p role="alert" className="mt-1 text-red-700 text-sm dark:text-red-400">
              {errorMessage(error, t)}
            </p>
          )}
        </div>
        {value != null && <div className="shrink-0 font-medium tabular-nums">{value}</div>}
      </div>
      {/* The labels name the item, so screen readers say which row a button acts on. */}
      <div className="ml-auto flex gap-1">
        <Button variant="ghost" onClick={onEdit} aria-label={t('common.editNamed', { name })}>
          <Pencil aria-hidden className="size-4" />
          {t('common.edit')}
        </Button>
        <Button
          variant="ghost"
          onClick={onToggleArchived}
          disabled={busy}
          aria-label={
            archived ? t('common.restoreNamed', { name }) : t('common.archiveNamed', { name })
          }
        >
          {archived ? (
            <ArchiveRestore aria-hidden className="size-4" />
          ) : (
            <Archive aria-hidden className="size-4" />
          )}
          {archived ? t('common.restore') : t('common.archive')}
        </Button>
      </div>
    </li>
  );
}

interface EmptyStateProps {
  icon: LucideIcon;
  title: string;
  description: string;
  /** What to do about it, such as a link to where things are created. */
  children?: ReactNode;
}

/** Shown instead of a list that has nothing in it yet. */
export function EmptyState({ icon: Icon, title, description, children }: EmptyStateProps) {
  return (
    <div className="flex flex-col items-center rounded-lg border border-paper-300 border-dashed px-6 py-12 text-center dark:border-paper-700">
      <Icon aria-hidden className="mb-3 size-8 text-paper-400" />
      <p className="font-medium">{title}</p>
      <p className="mt-1 text-sm text-paper-600 dark:text-paper-400">{description}</p>
      {children && <div className="mt-4">{children}</div>}
    </div>
  );
}

interface ArchivedSectionProps {
  title: string;
  description: string;
  children: ReactNode;
}

/** A titled section for archived items, below the active ones. */
export function ArchivedSection({ title, description, children }: ArchivedSectionProps) {
  const titleId = useId();

  return (
    <section aria-labelledby={titleId}>
      <h2 id={titleId} className="font-semibold text-base">
        {title}
      </h2>
      <p className="mt-1 mb-3 text-sm text-paper-600 dark:text-paper-400">{description}</p>
      {children}
    </section>
  );
}
