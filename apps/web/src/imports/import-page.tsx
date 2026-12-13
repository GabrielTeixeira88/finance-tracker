import type { Account, Import, ImportPreview, SyncPreviewInput } from '@finance-tracker/core';
import { Landmark } from 'lucide-react';
import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { useAccounts } from '../accounts/queries.ts';
import { buttonClass } from '../components/button.tsx';
import { LABEL_CLASS } from '../components/form-styles.ts';
import { EmptyState } from '../components/item-list.tsx';
import { LoadError } from '../components/load-error.tsx';
import { PageHeader } from '../components/page-header.tsx';
import { usePluggyStatus } from '../connections/queries.ts';
import { sortByName } from '../i18n/sort-by-name.ts';
import { ImportDone } from './import-done.tsx';
import { ImportFileForm } from './import-file-form.tsx';
import { ImportPreviewSection, type PreviewSource } from './import-preview-section.tsx';
import { SyncSource } from './sync-form.tsx';

export function ImportPage() {
  const { t } = useTranslation();

  return (
    <>
      <PageHeader title={t('imports.title')} description={t('imports.description')} />
      <ImportContent />
    </>
  );
}

/** Loads the accounts rows can go into, the active ones, and whether Pluggy sync is on. */
function ImportContent() {
  const { t, i18n } = useTranslation();
  const accounts = useAccounts();
  const pluggy = usePluggyStatus();

  if (!accounts.data || pluggy.isPending) {
    return accounts.isError ? (
      <LoadError error={accounts.error} onRetry={() => void accounts.refetch()} />
    ) : (
      <p className="text-sm text-paper-600 dark:text-paper-400">{t('common.loading')}</p>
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
  // When the server can't say, files still import: only the choice of Pluggy is left out.
  return <ImportSteps accounts={active} pluggyOn={pluggy.data?.configured === true} />;
}

type SourceKind = PreviewSource['kind'];

/** Where the import has got to: rows previewed, or imported, with the account they go into. */
type Step =
  | { name: 'previewed'; source: PreviewSource; account: Account; preview: ImportPreview }
  | { name: 'imported'; source: SourceKind; account: Account; result: Import };

interface ImportStepsProps {
  accounts: Account[];
  /** Whether rows can also come from Pluggy. */
  pluggyOn: boolean;
}

/**
 * First where the rows come from, then their preview in place of the form, then what was
 * imported in place of the preview.
 */
function ImportSteps({ accounts, pluggyOn }: ImportStepsProps) {
  const [kind, setKind] = useState<SourceKind>('file');
  const [step, setStep] = useState<Step | null>(null);
  // The last days asked of Pluggy, to start from when asking for other days.
  const [lastRange, setLastRange] = useState<SyncPreviewInput | null>(null);
  const startOver = () => setStep(null);

  function previewed(source: PreviewSource, preview: ImportPreview) {
    const accountId = source.kind === 'file' ? source.file.accountId : source.range.accountId;
    const account = accounts.find((item) => item.id === accountId);
    if (account) setStep({ name: 'previewed', source, account, preview });
  }

  if (step?.name === 'imported') {
    return (
      <ImportDone
        result={step.result}
        account={step.account}
        source={step.source}
        onImportAnother={startOver}
      />
    );
  }
  if (step?.name === 'previewed') {
    const { account, source } = step;
    return (
      <ImportPreviewSection
        source={source}
        account={account}
        accounts={accounts}
        preview={step.preview}
        onChooseAnother={startOver}
        onImported={(result) => setStep({ name: 'imported', source: source.kind, account, result })}
      />
    );
  }
  return (
    <>
      {pluggyOn && <SourceChoice value={kind} onChange={setKind} />}
      {kind === 'pluggy' && pluggyOn ? (
        <SyncSource
          accounts={accounts}
          initial={lastRange}
          onPreview={(range, preview) => {
            setLastRange(range);
            previewed({ kind: 'pluggy', range }, preview);
          }}
        />
      ) : (
        <ImportFileForm
          accounts={accounts}
          onPreview={(file, preview) => previewed({ kind: 'file', file }, preview)}
        />
      )}
    </>
  );
}

const SOURCE_KINDS: SourceKind[] = ['file', 'pluggy'];

/** Two buttons in one, as radio buttons: a bank file or Pluggy. */
function SourceChoice({
  value,
  onChange,
}: {
  value: SourceKind;
  onChange: (kind: SourceKind) => void;
}) {
  const { t } = useTranslation();
  const name = useId();

  return (
    <fieldset className="mb-6">
      <legend className={LABEL_CLASS}>{t('imports.source.label')}</legend>
      <div className="inline-flex rounded-md border border-paper-300 bg-paper-100 p-0.5 dark:border-paper-700 dark:bg-paper-900">
        {SOURCE_KINDS.map((kind) => (
          <label
            key={kind}
            className="cursor-pointer rounded px-3 py-1.5 font-medium text-sm text-paper-600 transition-colors has-checked:bg-paper-50 has-checked:text-paper-900 has-checked:shadow-sm has-focus-visible:outline-2 has-focus-visible:outline-accent-600 dark:text-paper-400 dark:has-checked:bg-paper-700 dark:has-checked:text-paper-100"
          >
            <input
              type="radio"
              name={name}
              value={kind}
              checked={value === kind}
              onChange={() => onChange(kind)}
              className="sr-only"
            />
            {t(`imports.source.${kind}`)}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
