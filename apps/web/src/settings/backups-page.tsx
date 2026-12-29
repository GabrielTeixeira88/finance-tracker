import { type BackupKind, type BackupList, DAILY_BACKUPS_KEPT } from '@finance-tracker/core';
import {
  Download,
  ExternalLink,
  HardDrive,
  History,
  type LucideIcon,
  RefreshCw,
} from 'lucide-react';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { ApiError } from '../api/client.ts';
import { errorMessage } from '../api/error-message.ts';
import { Button } from '../components/button.tsx';
import { IconBadge } from '../components/icon-badge.tsx';
import { LoadError } from '../components/load-error.tsx';
import { PageHeader } from '../components/page-header.tsx';
import { CARD_CLASS, Section } from '../components/section.tsx';
import { formatMoment } from '../i18n/format-day.ts';
import { formatFileSize } from '../i18n/format-size.ts';
import { useBackups, useCreateBackup } from './backup-queries.ts';

export const RESTORE_GUIDE_URL =
  'https://github.com/GabrielTeixeira88/finance-tracker/blob/main/docs/backups.md';

/** How many backups the list shows. The folder has the rest. */
const SHOWN = 5;

const MUTED = 'text-sm text-muted';

const KIND_ICONS: Record<BackupKind, LucideIcon> = {
  daily: History,
  update: RefreshCw,
  manual: HardDrive,
};

/** Where the backups are, the newest of them, and a button to make one now. */
export function BackupsPage() {
  const { t, i18n } = useTranslation();
  const backups = useBackups();
  const create = useCreateBackup();

  let content: ReactNode;
  if (backups.data) {
    content = <BackupsContent list={backups.data} />;
  } else if (backups.error instanceof ApiError && backups.error.code === 'backups_unavailable') {
    content = <p className={MUTED}>{t('errors.backups_unavailable')}</p>;
  } else if (backups.isError) {
    content = <LoadError error={backups.error} onRetry={() => void backups.refetch()} />;
  } else {
    content = <p className={MUTED}>{t('common.loading')}</p>;
  }

  return (
    <>
      <PageHeader
        title={t('settings.sections.backups.title')}
        actions={
          backups.data && (
            <Button variant="primary" onClick={() => create.mutate()} disabled={create.isPending}>
              <Download aria-hidden className="size-4" />
              {create.isPending ? t('settings.backups.making') : t('settings.backups.make')}
            </Button>
          )
        }
      />
      <p role="status" className="text-sm [&:not(:empty)]:mb-4">
        {create.data &&
          t('settings.backups.made', { time: formatMoment(create.data.createdAt, i18n.language) })}
      </p>
      {create.isError && (
        <p role="alert" className="mb-4 text-loss text-sm">
          {errorMessage(create.error, t)}
        </p>
      )}
      {content}
    </>
  );
}

function BackupsContent({ list }: { list: BackupList }) {
  const { t, i18n } = useTranslation();
  const more = list.backups.length - SHOWN;

  return (
    <div className="space-y-6">
      <dl className={`p-4 ${CARD_CLASS}`}>
        <dt className="font-medium text-sm">{t('settings.backups.folder')}</dt>
        <dd className="mt-1.5">
          <code className="block break-all rounded-md border border-line bg-sunk px-2.5 py-1.5 text-xs">
            {list.folder}
          </code>
          <p className={`mt-2 ${MUTED}`}>
            {t('settings.backups.description', { days: DAILY_BACKUPS_KEPT })}{' '}
            {t('settings.backups.folderHint')}
          </p>
        </dd>
      </dl>

      <Section
        title={t('settings.backups.recent')}
        action={
          <a
            href={RESTORE_GUIDE_URL}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 rounded text-muted text-xs transition-colors hover:text-ink"
          >
            {t('settings.backups.restore')}
            <ExternalLink aria-hidden className="size-3.5" />
          </a>
        }
      >
        {list.backups.length === 0 ? (
          <p className={MUTED}>{t('settings.backups.none')}</p>
        ) : (
          <ul className={`divide-y divide-line ${CARD_CLASS}`}>
            {list.backups.slice(0, SHOWN).map((backup) => (
              <li key={backup.fileName} className="flex items-center gap-3 px-4 py-2.5">
                <IconBadge icon={KIND_ICONS[backup.kind]} />
                <div className="min-w-0 grow">
                  <p className="font-medium text-[13px]">
                    {formatMoment(backup.createdAt, i18n.language)}
                  </p>
                  <p className="text-muted text-xs">{t(`settings.backups.kinds.${backup.kind}`)}</p>
                </div>
                <span className="text-muted text-xs">
                  {formatFileSize(backup.size, i18n.language)}
                </span>
              </li>
            ))}
          </ul>
        )}
        {more > 0 && (
          <p className="mt-2 text-muted text-xs">{t('settings.backups.more', { count: more })}</p>
        )}
      </Section>
    </div>
  );
}
