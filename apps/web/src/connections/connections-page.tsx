import type {
  Account,
  PluggyAccountSummary,
  PluggyConnection,
  PluggyConnectionDetails,
} from '@finance-tracker/core';
import { ExternalLink, PlugZap, Trash2 } from 'lucide-react';
import { type FormEvent, useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useAccounts } from '../accounts/queries.ts';
import { ApiError } from '../api/client.ts';
import { errorMessage } from '../api/error-message.ts';
import { Button, buttonClass } from '../components/button.tsx';
import { Dialog } from '../components/dialog.tsx';
import { FIELD_ERROR_CLASS } from '../components/form-styles.ts';
import { EmptyState } from '../components/item-list.tsx';
import { LoadError } from '../components/load-error.tsx';
import { PageHeader } from '../components/page-header.tsx';
import { TextField } from '../components/text-field.tsx';
import { formatMoment } from '../i18n/format-day.ts';
import { sortByName } from '../i18n/sort-by-name.ts';
import {
  useConnectionDetails,
  useConnections,
  useCreateConnection,
  useDeleteConnection,
  useLinkAccount,
  usePluggyStatus,
} from './queries.ts';

/** How to set up Pluggy, step by step, in the repository. */
export const PLUGGY_GUIDE_URL =
  'https://github.com/GabrielTeixeira88/finance-tracker/blob/main/docs/pluggy.md';

const MUTED = 'text-sm text-paper-600 dark:text-paper-400';

export function ConnectionsPage() {
  const { t } = useTranslation();

  return (
    <>
      <PageHeader title={t('connections.title')} description={t('connections.description')} />
      <ConnectionsContent />
    </>
  );
}

function Loading() {
  const { t } = useTranslation();
  return <p className={MUTED}>{t('common.loading')}</p>;
}

/** The setup steps while the server has no Pluggy credentials, and the connections after. */
function ConnectionsContent() {
  const status = usePluggyStatus();

  if (!status.data) {
    return status.isError ? (
      <LoadError error={status.error} onRetry={() => void status.refetch()} />
    ) : (
      <Loading />
    );
  }
  return status.data.configured ? <Connections /> : <PluggyOff />;
}

function PluggyOff() {
  const { t } = useTranslation();

  return (
    <EmptyState
      icon={PlugZap}
      title={t('connections.off.title')}
      description={t('connections.off.description')}
    >
      <a href={PLUGGY_GUIDE_URL} target="_blank" rel="noreferrer" className={buttonClass()}>
        {t('connections.off.guide')}
        <ExternalLink aria-hidden className="size-4" />
      </a>
    </EmptyState>
  );
}

function Connections() {
  const { t, i18n } = useTranslation();
  const connections = useConnections();
  const accounts = useAccounts();
  const listId = useId();

  const failed = connections.error ?? accounts.error;
  if (failed) {
    const retry = () => void Promise.all([connections.refetch(), accounts.refetch()]);
    return <LoadError error={failed} onRetry={retry} />;
  }
  if (!connections.data || !accounts.data) return <Loading />;

  // An account syncs from one Pluggy account at most, so one already linked is not offered.
  const linked = new Set(
    connections.data.flatMap((connection) => connection.links.map((link) => link.accountId)),
  );
  return (
    <div className="space-y-8">
      <AddConnectionForm />
      <section aria-labelledby={listId}>
        <h2 id={listId} className="mb-3 font-semibold">
          {t('connections.list')}
        </h2>
        {connections.data.length === 0 ? (
          <p className={MUTED}>{t('connections.none')}</p>
        ) : (
          <ul className="space-y-6">
            {connections.data.map((connection) => (
              <ConnectionCard
                key={connection.id}
                connection={connection}
                accounts={sortByName(accounts.data, i18n.language)}
                linked={linked}
              />
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

/** Errors about the item id itself, shown under the field. */
const ITEM_ID_ERRORS = new Set(['unknown_pluggy_item', 'connection_exists', 'invalid_input']);

function AddConnectionForm() {
  const { t } = useTranslation();
  const create = useCreateConnection();
  const [itemId, setItemId] = useState('');
  const [missing, setMissing] = useState(false);
  const titleId = useId();
  const descriptionId = useId();

  function submit(event: FormEvent) {
    event.preventDefault();
    const trimmed = itemId.trim();
    setMissing(trimmed === '');
    if (trimmed === '') return;
    create.mutate({ itemId: trimmed }, { onSuccess: () => setItemId('') });
  }

  const { error } = create;
  const aboutItemId = error instanceof ApiError && ITEM_ID_ERRORS.has(error.code);
  const fieldError = missing
    ? t('connections.add.itemIdRequired')
    : aboutItemId
      ? errorMessage(error, t)
      : null;

  return (
    <section
      aria-labelledby={titleId}
      aria-describedby={descriptionId}
      className="rounded-lg border border-paper-200 bg-paper-100 dark:bg-paper-900 p-4 dark:border-paper-800"
    >
      <h2 id={titleId} className="font-semibold">
        {t('connections.add.title')}
      </h2>
      <p id={descriptionId} className={`mt-1 ${MUTED}`}>
        {t('connections.add.description')}
      </p>
      <form noValidate onSubmit={submit} className="mt-4 flex flex-wrap items-end gap-3">
        <div className="min-w-0 grow basis-64">
          <TextField
            label={t('connections.add.itemId')}
            value={itemId}
            onChange={setItemId}
            error={fieldError}
            autoComplete="off"
            spellCheck={false}
          />
        </div>
        {/* Kept level with the field even when an error shows under it. */}
        <Button
          type="submit"
          variant="primary"
          disabled={create.isPending}
          className={fieldError ? 'mb-6' : ''}
        >
          {create.isPending ? t('connections.add.adding') : t('connections.add.submit')}
        </Button>
      </form>
      {error != null && !aboutItemId && (
        <p role="alert" className={FIELD_ERROR_CLASS}>
          {errorMessage(error, t)}
        </p>
      )}
    </section>
  );
}

interface ConnectionCardProps {
  connection: PluggyConnection;
  /** Every account, sorted, archived ones included. */
  accounts: Account[];
  /** Accounts that already sync from a Pluggy account. */
  linked: ReadonlySet<string>;
}

/** One connection: what Pluggy says of it now, and where each of its accounts syncs into. */
function ConnectionCard({ connection, accounts, linked }: ConnectionCardProps) {
  const { t } = useTranslation();
  const details = useConnectionDetails(connection.id);
  const [removing, setRemoving] = useState(false);
  const { name } = connection;

  return (
    <li className="rounded-lg border border-paper-200 bg-paper-100 dark:bg-paper-900 dark:border-paper-800">
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2 border-paper-200 border-b p-4 dark:border-paper-800">
        <div className="min-w-0">
          <h3 className="font-medium">{name}</h3>
          {details.data && <ConnectionState details={details.data} />}
        </div>
        <Button
          variant="ghost"
          onClick={() => setRemoving(true)}
          aria-label={t('connections.removeNamed', { name })}
        >
          <Trash2 aria-hidden className="size-4" />
          {t('connections.remove')}
        </Button>
      </div>
      {details.data ? (
        <PluggyAccounts
          connectionId={connection.id}
          pluggyAccounts={details.data.accounts}
          accounts={accounts}
          linked={linked}
        />
      ) : (
        <div className="p-4">
          {details.isError ? (
            <LoadError error={details.error} onRetry={() => void details.refetch()} />
          ) : (
            <p className={MUTED}>{t('connections.checking')}</p>
          )}
        </div>
      )}
      <RemoveConnectionDialog
        open={removing}
        connection={connection}
        onClose={() => setRemoving(false)}
      />
    </li>
  );
}

/** Pluggy's statuses for a connection it could not update. */
const NEEDS_ATTENTION = new Set(['LOGIN_ERROR', 'OUTDATED', 'WAITING_USER_INPUT']);

function ConnectionState({ details }: { details: PluggyConnectionDetails }) {
  const { t, i18n } = useTranslation();
  const moment = (timestamp: string) => formatMoment(timestamp, i18n.language);

  let warning: string | null = null;
  if (details.errorCode === 'USER_AUTHORIZATION_EXPIRED') warning = t('connections.state.expired');
  else if (NEEDS_ATTENTION.has(details.status)) warning = t('connections.state.attention');
  if (warning) {
    return <p className="text-amber-800 text-sm dark:text-amber-300">{warning}</p>;
  }

  const parts = [
    details.status === 'UPDATING'
      ? t('connections.state.updating')
      : details.lastUpdatedAt
        ? t('connections.state.updated', { moment: moment(details.lastUpdatedAt) })
        : null,
    details.consentExpiresAt
      ? t('connections.state.consent', { moment: moment(details.consentExpiresAt) })
      : null,
  ].filter((part) => part !== null);
  return parts.length > 0 ? <p className={MUTED}>{parts.join(' · ')}</p> : null;
}

interface PluggyAccountsProps {
  connectionId: string;
  pluggyAccounts: PluggyAccountSummary[];
  accounts: Account[];
  linked: ReadonlySet<string>;
}

function PluggyAccounts({ connectionId, pluggyAccounts, accounts, linked }: PluggyAccountsProps) {
  const { t } = useTranslation();

  if (pluggyAccounts.length === 0) {
    return <p className={`p-4 ${MUTED}`}>{t('connections.noAccounts')}</p>;
  }
  return (
    <ul className="divide-y divide-paper-200 dark:divide-paper-800">
      {pluggyAccounts.map((pluggyAccount) => (
        <PluggyAccountRow
          key={pluggyAccount.pluggyAccountId}
          connectionId={connectionId}
          pluggyAccount={pluggyAccount}
          accounts={accounts}
          linked={linked}
        />
      ))}
    </ul>
  );
}

interface PluggyAccountRowProps {
  connectionId: string;
  pluggyAccount: PluggyAccountSummary;
  accounts: Account[];
  linked: ReadonlySet<string>;
}

/** A Pluggy account, with a select for the account it syncs into. */
function PluggyAccountRow({
  connectionId,
  pluggyAccount,
  accounts,
  linked,
}: PluggyAccountRowProps) {
  const { t } = useTranslation();
  const link = useLinkAccount(connectionId);
  const selectId = useId();
  const { name, number, kind, accountId } = pluggyAccount;

  // Its own account stays listed even once archived, so the select shows where it syncs.
  const choices = accounts.filter(
    (account) =>
      account.id === accountId ||
      (!account.archived && account.currency === pluggyAccount.currency && !linked.has(account.id)),
  );
  const detail = [t(`connections.kinds.${kind}`), number].filter(Boolean).join(' · ');

  return (
    <li className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-3">
      <div className="min-w-0">
        <p className="font-medium">{name}</p>
        <p className={MUTED}>{detail}</p>
        {link.error != null && (
          <p role="alert" className={FIELD_ERROR_CLASS}>
            {errorMessage(link.error, t)}
          </p>
        )}
      </div>
      <div className="flex items-center gap-2">
        <label htmlFor={selectId} className={MUTED} aria-hidden>
          {t('connections.postTo')}
        </label>
        <select
          id={selectId}
          aria-label={t('connections.postNamedTo', { name })}
          value={accountId ?? ''}
          disabled={link.isPending}
          onChange={(event) =>
            link.mutate({
              pluggyAccountId: pluggyAccount.pluggyAccountId,
              accountId: event.target.value || null,
            })
          }
          className="max-w-56 rounded-md border border-paper-300 bg-paper-50 px-2 py-1.5 text-sm disabled:opacity-60 dark:border-paper-700 dark:bg-paper-900"
        >
          <option value="">{t('connections.dontSync')}</option>
          {choices.map((account) => (
            <option key={account.id} value={account.id}>
              {account.name}
            </option>
          ))}
        </select>
      </div>
    </li>
  );
}

interface RemoveConnectionDialogProps {
  open: boolean;
  connection: PluggyConnection;
  onClose: () => void;
}

function RemoveConnectionDialog({ open, connection, onClose }: RemoveConnectionDialogProps) {
  const { t } = useTranslation();
  const remove = useDeleteConnection();

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={t('connections.removeTitle', { name: connection.name })}
    >
      <p className={MUTED}>{t('connections.removeDescription')}</p>
      {remove.error != null && (
        <p role="alert" className={FIELD_ERROR_CLASS}>
          {errorMessage(remove.error, t)}
        </p>
      )}
      <div className="mt-6 flex justify-end gap-2">
        <Button onClick={onClose}>{t('common.cancel')}</Button>
        <Button
          variant="danger"
          disabled={remove.isPending}
          onClick={() => remove.mutate(connection.id)}
        >
          {t('connections.removeConfirm')}
        </Button>
      </div>
    </Dialog>
  );
}
