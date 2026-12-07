import { Archive, ArchiveRestore, type LucideIcon, Pencil } from 'lucide-react';
import { type ReactNode, useId } from 'react';
import { useTranslation } from 'react-i18next';
import { errorMessage } from '../api/error-message.ts';
import { Button } from './button.tsx';

/** A bordered list of ItemRows. */
export function ItemList({ children }: { children: ReactNode }) {
  return (
    <ul className="divide-y divide-zinc-200 rounded-lg border border-zinc-200 dark:divide-zinc-800 dark:border-zinc-800">
      {children}
    </ul>
  );
}

interface ItemRowProps {
  name: string;
  /** A second line, such as the account type. */
  detail?: string;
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
  archived,
  onEdit,
  onToggleArchived,
  busy,
  error,
}: ItemRowProps) {
  const { t } = useTranslation();

  return (
    <li className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-3">
      <div className={archived ? 'text-zinc-500' : undefined}>
        <p className="font-medium">{name}</p>
        {detail && <p className="text-sm text-zinc-600 dark:text-zinc-400">{detail}</p>}
        {error != null && (
          <p role="alert" className="mt-1 text-red-700 text-sm dark:text-red-400">
            {errorMessage(error, t)}
          </p>
        )}
      </div>
      {/* The labels name the item, so screen readers say which row a button acts on. */}
      <div className="flex gap-1">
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
}

/** Shown instead of a list that has nothing in it yet. */
export function EmptyState({ icon: Icon, title, description }: EmptyStateProps) {
  return (
    <div className="flex flex-col items-center rounded-lg border border-zinc-300 border-dashed px-6 py-12 text-center dark:border-zinc-700">
      <Icon aria-hidden className="mb-3 size-8 text-zinc-400" />
      <p className="font-medium">{title}</p>
      <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">{description}</p>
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
      <p className="mt-1 mb-3 text-sm text-zinc-600 dark:text-zinc-400">{description}</p>
      {children}
    </section>
  );
}
