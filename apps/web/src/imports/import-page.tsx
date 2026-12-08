import type { Account, Import, ImportFileInput, ImportPreview } from '@finance-tracker/core';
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
import { ImportDone } from './import-done.tsx';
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

/** Where the import has got to: a file previewed, or imported, with the account it goes into. */
type Step =
  | { name: 'previewed'; file: ImportFileInput; account: Account; preview: ImportPreview }
  | { name: 'imported'; account: Account; result: Import };

/**
 * First the account and file, then the preview of that file in place of the form, then what was
 * imported in place of the preview.
 */
function ImportSteps({ accounts }: { accounts: Account[] }) {
  const [step, setStep] = useState<Step | null>(null);
  const startOver = () => setStep(null);

  if (step?.name === 'imported') {
    return <ImportDone result={step.result} account={step.account} onImportAnother={startOver} />;
  }
  if (step?.name === 'previewed') {
    const { account } = step;
    return (
      <ImportPreviewSection
        file={step.file}
        account={account}
        accounts={accounts}
        preview={step.preview}
        onChooseAnother={startOver}
        onImported={(result) => setStep({ name: 'imported', account, result })}
      />
    );
  }
  return (
    <ImportFileForm
      accounts={accounts}
      onPreview={(file, preview) => {
        const account = accounts.find((item) => item.id === file.accountId);
        if (account) setStep({ name: 'previewed', file, account, preview });
      }}
    />
  );
}
