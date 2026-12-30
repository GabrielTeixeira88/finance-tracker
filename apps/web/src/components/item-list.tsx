import { Archive, ArchiveRestore, ChevronDown, ChevronRight, type LucideIcon } from 'lucide-react';
import { type ReactNode, useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { errorMessage } from '../api/error-message.ts';
import { Button } from './button.tsx';
import { IconBadge } from './icon-badge.tsx';

/** A bordered list of ItemRows. */
export function ItemList({ children }: { children: ReactNode }) {
  return <ul className="divide-y divide-line rounded-lg border border-line bg-card">{children}</ul>;
}

interface ItemRowProps {
  /** Shown before the name, such as the account type's icon. */
  icon?: LucideIcon;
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
  icon,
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
    <li className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2">
      {/*
       * The name and value share a line. With a value they need more room, so on a narrow
       * screen the buttons go below them rather than squeeze the name.
       */}
      <div
        className={`flex min-w-0 grow items-center gap-3 ${value != null ? 'basis-72' : ''} ${archived ? 'text-muted' : ''}`}
      >
        {icon && <IconBadge icon={icon} />}
        <div className="min-w-0 grow">
          <p className="font-medium text-[13px]">{name}</p>
          {detail && <p className="text-muted text-xs">{detail}</p>}
          {error != null && (
            <p role="alert" className="mt-1 text-loss text-sm">
              {errorMessage(error, t)}
            </p>
          )}
        </div>
        {value != null && <div className="shrink-0 text-[13px] tabular-nums">{value}</div>}
      </div>
      {/* The labels name the item, so screen readers say which row a button acts on. */}
      <div className="ml-auto flex gap-1">
        <Button variant="ghost" onClick={onEdit} aria-label={t('common.editNamed', { name })}>
          {t('common.edit')}
        </Button>
        <Button
          variant="ghost"
          onClick={onToggleArchived}
          disabled={busy}
          aria-label={
            archived ? t('common.restoreNamed', { name }) : t('common.archiveNamed', { name })
          }
          title={archived ? t('common.restore') : t('common.archive')}
        >
          {archived ? (
            <ArchiveRestore aria-hidden className="size-4" />
          ) : (
            <Archive aria-hidden className="size-4" />
          )}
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
    <div className="flex flex-col items-center rounded-lg border border-line-strong border-dashed px-6 py-12 text-center">
      <Icon aria-hidden className="mb-3 size-8 text-faint" />
      <p className="font-medium">{title}</p>
      <p className="mt-1 text-sm text-muted">{description}</p>
      {children && <div className="mt-4">{children}</div>}
    </div>
  );
}

interface ArchivedSectionProps {
  title: string;
  count: number;
  /** What archiving does, shown with the list. */
  description: string;
  children: ReactNode;
}

/** Archived items below the active ones, folded until asked for. */
export function ArchivedSection({ title, count, description, children }: ArchivedSectionProps) {
  const [open, setOpen] = useState(false);
  const titleId = useId();
  const Chevron = open ? ChevronDown : ChevronRight;

  return (
    <section aria-labelledby={titleId}>
      <h2 className="mb-2">
        <button
          type="button"
          aria-expanded={open}
          onClick={() => setOpen(!open)}
          className="inline-flex items-center gap-1.5 rounded font-medium text-[13px] text-muted transition-colors hover:text-ink focus-visible:outline-2 focus-visible:outline-ink focus-visible:outline-offset-2"
        >
          <Chevron aria-hidden className="size-4" />
          <span id={titleId}>{title}</span> ({count})
        </button>
      </h2>
      {open && (
        <>
          {children}
          <p className="mt-2 text-muted text-xs">{description}</p>
        </>
      )}
    </section>
  );
}
