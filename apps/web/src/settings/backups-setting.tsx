import { type BackupList, DAILY_BACKUPS_KEPT } from '@finance-tracker/core';
import { ExternalLink } from 'lucide-react';
import { type ReactNode, useId } from 'react';
import { useTranslation } from 'react-i18next';
import { ApiError } from '../api/client.ts';
import { errorMessage } from '../api/error-message.ts';
import { Button } from '../components/button.tsx';
import { FIELD_ERROR_CLASS } from '../components/form-styles.ts';
import { LoadError } from '../components/load-error.tsx';
import { formatMoment } from '../i18n/format-day.ts';
import { formatFileSize } from '../i18n/format-size.ts';
import { useBackups, useCreateBackup } from './backup-queries.ts';

export const RESTORE_GUIDE_URL =
  'https://github.com/GabrielTeixeira88/finance-tracker/blob/main/docs/backups.md';

/** How many backups the list shows. The folder has the rest. */
const SHOWN = 5;

const MUTED = 'text-sm text-paper-600 dark:text-paper-400';

/** Where the backups are, the newest of them, and a button to make one now. */
export function BackupsSetting() {
  const { t } = useTranslation();
  const titleId = useId();
  const backups = useBackups();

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
    <section aria-labelledby={titleId}>
      <h2 id={titleId} className="font-semibold">
        {t('settings.backups.title')}
      </h2>
      <p className={`mt-1 ${MUTED}`}>
        {t('settings.backups.description', { days: DAILY_BACKUPS_KEPT })}
      </p>
      <div className="mt-3 rounded-lg border border-paper-200 bg-paper-100 dark:bg-paper-900 p-4 dark:border-paper-800">
        {content}
      </div>
    </section>
  );
}

function BackupsContent({ list }: { list: BackupList }) {
  const { t, i18n } = useTranslation();
  const more = list.backups.length - SHOWN;

  return (
    <div className="space-y-5">
      <dl>
        <dt className="font-medium text-sm">{t('settings.backups.folder')}</dt>
        <dd className="mt-1">
          <code className="block break-all rounded bg-paper-100 px-2 py-1 text-xs dark:bg-paper-900">
            {list.folder}
          </code>
          <p className={`mt-1 ${MUTED}`}>{t('settings.backups.folderHint')}</p>
        </dd>
      </dl>

      <BackUpNow />

      {list.backups.length === 0 ? (
        <p className={MUTED}>{t('settings.backups.none')}</p>
      ) : (
        <div>
          <h3 className="font-medium text-sm">{t('settings.backups.recent')}</h3>
          <ul className="mt-1 divide-y divide-paper-200 dark:divide-paper-800">
            {list.backups.slice(0, SHOWN).map((backup) => (
              <li
                key={backup.fileName}
                className="flex flex-wrap justify-between gap-x-4 py-2 text-sm"
              >
                <span>{formatMoment(backup.createdAt, i18n.language)}</span>
                <span className="text-paper-600 dark:text-paper-400">
                  {t(`settings.backups.kinds.${backup.kind}`)} ·{' '}
                  {formatFileSize(backup.size, i18n.language)}
                </span>
              </li>
            ))}
          </ul>
          {more > 0 && <p className={MUTED}>{t('settings.backups.more', { count: more })}</p>}
        </div>
      )}

      <a
        href={RESTORE_GUIDE_URL}
        target="_blank"
        rel="noreferrer"
        className="inline-flex items-center gap-1 font-medium text-accent-700 text-sm hover:underline dark:text-accent-300"
      >
        {t('settings.backups.restore')}
        <ExternalLink aria-hidden className="size-4" />
      </a>
    </div>
  );
}

/** Makes a backup on request, and says when it is done. */
function BackUpNow() {
  const { t, i18n } = useTranslation();
  const create = useCreateBackup();

  return (
    <div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <Button onClick={() => create.mutate()} disabled={create.isPending}>
          {create.isPending ? t('settings.backups.making') : t('settings.backups.make')}
        </Button>
        <p role="status" className="text-sm">
          {create.data &&
            t('settings.backups.made', {
              time: formatMoment(create.data.createdAt, i18n.language),
            })}
        </p>
      </div>
      {create.isError && (
        <p role="alert" className={FIELD_ERROR_CLASS}>
          {errorMessage(create.error, t)}
        </p>
      )}
    </div>
  );
}
