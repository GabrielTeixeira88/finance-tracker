import type { Account, ImportFileInput, ImportPreview } from '@finance-tracker/core';
import { Landmark } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { useAccounts } from '../accounts/queries.ts';
import { buttonClass } from '../components/button.tsx';
import { EmptyState } from '../components/item-list.tsx';
import { LoadError } from '../components/load-error.tsx';
import { PageHeader } from '../components/page-header.tsx';
import { sortByName } from '../i18n/sort-by-name.ts';
import { ImportFileForm } from './import-file-form.tsx';
import { ImportPreviewSection } from './import-preview-section.tsx';

export function ImportPage() {
  const { t } = useTranslation();

  return (
    <>
      <PageHeader title={t('imports.title')} description={t('imports.description')} />
      <ImportContent />
    </>
  );
}

/** Loads the accounts a file can go into: the active ones. */
function ImportContent() {
  const { t, i18n } = useTranslation();
  const accounts = useAccounts();

  if (!accounts.data) {
    return accounts.isError ? (
      <LoadError error={accounts.error} onRetry={() => void accounts.refetch()} />
    ) : (
      <p className="text-sm text-zinc-600 dark:text-zinc-400">{t('common.loading')}</p>
    );
  }
  const active = sortByName(
    accounts.data.filter((account) => !account.archived),
    i18n.language,
  );
  if (active.length === 0) {
    return (
      <EmptyState
        icon={Landmark}
        title={t('imports.noAccounts.title')}
        description={t('imports.noAccounts.description')}
      >
        <Link to="/accounts" className={buttonClass('primary')}>
          {t('imports.noAccounts.action')}
        </Link>
      </EmptyState>
    );
  }
  return <ImportSteps accounts={active} />;
}

/** The file read and previewed, with the account it goes into. */
interface PreviewedFile {
  file: ImportFileInput;
  account: Account;
  preview: ImportPreview;
}

/** First the account and file, then the preview of that file in place of the form. */
function ImportSteps({ accounts }: { accounts: Account[] }) {
  const [previewed, setPreviewed] = useState<PreviewedFile | null>(null);

  if (!previewed) {
    return (
      <ImportFileForm
        accounts={accounts}
        onPreview={(file, preview) => {
          const account = accounts.find((item) => item.id === file.accountId);
          if (account) setPreviewed({ file, account, preview });
        }}
      />
    );
  }
  return (
    <ImportPreviewSection
      fileName={previewed.file.fileName}
      account={previewed.account}
      preview={previewed.preview}
      onChooseAnother={() => setPreviewed(null)}
    />
  );
}
