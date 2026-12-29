import {
  type Account,
  type ImportPreview,
  isoDate,
  MAX_SYNC_DAYS,
  type SyncPreviewInput,
  syncPreviewInput,
} from '@finance-tracker/core';
import { PlugZap } from 'lucide-react';
import { type FormEvent, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { ApiError } from '../api/client.ts';
import { errorMessage } from '../api/error-message.ts';
import { Button, buttonClass } from '../components/button.tsx';
import { FIELD_ERROR_CLASS } from '../components/form-styles.ts';
import { EmptyState } from '../components/item-list.tsx';
import { LoadError } from '../components/load-error.tsx';
import { CARD_CLASS } from '../components/section.tsx';
import { SelectField } from '../components/select-field.tsx';
import { TextField } from '../components/text-field.tsx';
import { useConnections } from '../connections/queries.ts';
import { localToday } from '../i18n/format-day.ts';
import { usePreviewSync } from './queries.ts';

/** API errors about the account, shown under its field rather than below the form. */
const ACCOUNT_ERRORS = new Set([
  'unknown_account',
  'account_archived',
  'currency_mismatch',
  'unsupported_currency',
  'account_not_linked',
  'unknown_pluggy_account',
  'unknown_pluggy_item',
]);

/** The day `days` after `day`, or before it when negative. */
function addDays(day: string, days: number): string {
  const date = new Date(`${day}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

interface SyncSourceProps {
  /** The active accounts, sorted by name. */
  accounts: Account[];
  /** What was asked last time, to ask again with other days. */
  initial: SyncPreviewInput | null;
  onPreview: (range: SyncPreviewInput, preview: ImportPreview) => void;
}

/** The form for the accounts that sync from Pluggy, or where to link some when none do. */
export function SyncSource({ accounts, initial, onPreview }: SyncSourceProps) {
  const { t } = useTranslation();
  const connections = useConnections();

  if (!connections.data) {
    return connections.isError ? (
      <LoadError error={connections.error} onRetry={() => void connections.refetch()} />
    ) : (
      <p className="text-sm text-muted">{t('common.loading')}</p>
    );
  }
  const linked = new Set(
    connections.data.flatMap((connection) => connection.links.map((link) => link.accountId)),
  );
  const syncing = accounts.filter((account) => linked.has(account.id));
  if (syncing.length === 0) {
    return (
      <EmptyState
        icon={PlugZap}
        title={t('imports.sync.noLinks.title')}
        description={t('imports.sync.noLinks.description')}
      >
        <Link to="/settings/connections" className={buttonClass('primary')}>
          {t('imports.sync.noLinks.action')}
        </Link>
      </EmptyState>
    );
  }
  return <SyncForm accounts={syncing} initial={initial} onPreview={onPreview} />;
}

interface SyncFormProps {
  /** The accounts that sync from Pluggy, sorted by name. */
  accounts: Account[];
  initial: SyncPreviewInput | null;
  onPreview: (range: SyncPreviewInput, preview: ImportPreview) => void;
}

/** Chooses the account and the days, then asks the server, which asks Pluggy, for a preview. */
function SyncForm({ accounts, initial, onPreview }: SyncFormProps) {
  const { t } = useTranslation();
  const today = localToday();
  // With a single account there is nothing to choose. The last 30 days by default.
  const [accountId, setAccountId] = useState(
    initial?.accountId ?? (accounts.length === 1 ? (accounts[0]?.id ?? '') : ''),
  );
  const [from, setFrom] = useState(initial?.from ?? addDays(today, -29));
  const [to, setTo] = useState(initial?.to ?? today);
  const [errors, setErrors] = useState<{ account?: string; from?: string; to?: string }>({});
  const preview = usePreviewSync();

  const code = preview.error instanceof ApiError ? preview.error.code : '';
  const accountError = ACCOUNT_ERRORS.has(code) ? errorMessage(preview.error, t) : null;
  const formError = preview.error && !accountError ? errorMessage(preview.error, t) : null;

  function submit(event: FormEvent) {
    event.preventDefault();
    preview.reset();
    const found: typeof errors = {};
    if (!accounts.some((account) => account.id === accountId)) {
      found.account = t('imports.sync.accountMissing');
    }
    if (!isoDate.safeParse(from).success) found.from = t('imports.sync.dayInvalid');
    if (!isoDate.safeParse(to).success) found.to = t('imports.sync.dayInvalid');
    else if (!found.from && from > to) found.to = t('imports.sync.toBeforeFrom');
    else if (!found.from && !syncPreviewInput.safeParse({ accountId: 'any', from, to }).success) {
      found.to = t('imports.sync.tooManyDays', { days: MAX_SYNC_DAYS });
    }
    setErrors(found);
    if (found.account || found.from || found.to) return;

    const range = { accountId, from, to };
    preview.mutate(range, { onSuccess: (result) => onPreview(range, result) });
  }

  return (
    <form onSubmit={submit} noValidate className={`flex max-w-xl flex-col gap-4 p-4 ${CARD_CLASS}`}>
      <SelectField
        label={t('imports.form.account')}
        value={accountId}
        onChange={setAccountId}
        error={errors.account ?? accountError}
      >
        {accounts.length > 1 && <option value="">{t('imports.form.chooseAccount')}</option>}
        {accounts.map((account) => (
          <option key={account.id} value={account.id}>
            {account.name}
          </option>
        ))}
      </SelectField>
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField
          type="date"
          label={t('imports.sync.from')}
          value={from}
          onChange={setFrom}
          error={errors.from}
        />
        <TextField
          type="date"
          label={t('imports.sync.to')}
          value={to}
          onChange={setTo}
          error={errors.to}
        />
      </div>
      <p className="text-sm text-muted">{t('imports.sync.hint')}</p>

      {formError && (
        <p role="alert" className={FIELD_ERROR_CLASS}>
          {formError}
        </p>
      )}
      <div>
        <Button type="submit" variant="primary" disabled={preview.isPending}>
          {preview.isPending ? t('imports.sync.asking') : t('imports.form.submit')}
        </Button>
      </div>
    </form>
  );
}
