import {
  type Account,
  type Activity,
  type ActivityType,
  type Asset,
  type AssetClass,
  formatMoney,
  formatQuantity,
  hasSanePrice,
  isoDate,
  isTrade,
  Money,
  type Position,
  parseAmount,
  parseTypedQuantity,
  quantityText,
  unitPrice,
} from '@finance-tracker/core';
import { Trash2 } from 'lucide-react';
import { type FormEvent, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { ApiError } from '../api/client.ts';
import { errorMessage } from '../api/error-message.ts';
import { Button } from '../components/button.tsx';
import { ConfirmDelete } from '../components/confirm-delete.tsx';
import { FIELD_ERROR_CLASS } from '../components/form-styles.ts';
import { PillOptions } from '../components/pill-options.tsx';
import { SelectField } from '../components/select-field.tsx';
import { PanelBody, PanelFooter } from '../components/side-panel.tsx';
import { TextField } from '../components/text-field.tsx';
import { localToday } from '../i18n/format-day.ts';
import { sortByName } from '../i18n/sort-by-name.ts';
import { amountText } from '../transactions/amount-text.ts';
import { CLASS_ORDER } from './asset-classes.ts';
import { useDeleteActivity, useSaveActivity } from './queries.ts';

/** What people choose first. Income has its three types under it. */
const KINDS = ['buy', 'sell', 'income', 'opening', 'fee'] as const;
type Kind = (typeof KINDS)[number];
const INCOME_TYPES = ['dividend', 'jcp', 'income'] as const;
type IncomeType = (typeof INCOME_TYPES)[number];
const isIncome = (type: ActivityType): type is IncomeType =>
  (INCOME_TYPES as readonly ActivityType[]).includes(type);

/** In place of an asset's id, to type a new one. */
const NEW_ASSET = 'new';

/** What a new activity starts as, such as the sale of a position. */
export interface ActivityDraft {
  type: ActivityType;
  assetId: string;
  accountId: string;
}

interface ActivityFormProps {
  /** The activity to edit; leave it out to add one. */
  activity?: Activity | undefined;
  draft?: ActivityDraft | undefined;
  assets: Asset[];
  /** Every account, archived ones included. Only active investment accounts are offered. */
  accounts: Account[];
  /** What is held today, to find the account an asset is in. */
  positions: Position[];
  onDone: () => void;
}

export function ActivityForm({
  activity,
  draft,
  assets,
  accounts,
  positions,
  onDone,
}: ActivityFormProps) {
  const { t, i18n } = useTranslation();
  const accountChoices = sortByName(
    accounts.filter(
      ({ id, type, archived }) =>
        type === 'investment' && (!archived || id === activity?.accountId),
    ),
    i18n.language,
  );
  const start = activity ?? draft;
  const startType = start?.type ?? 'buy';
  const [kind, setKind] = useState<Kind>(isIncome(startType) ? 'income' : startType);
  const [incomeType, setIncomeType] = useState<IncomeType>(
    isIncome(startType) ? startType : 'dividend',
  );
  // An empty choice is a fee about no asset.
  const [assetId, setAssetId] = useState(() => {
    if (start) return start.assetId ?? '';
    return assets[0]?.id ?? NEW_ASSET;
  });
  const [accountId, setAccountId] = useState(
    () => start?.accountId ?? accountOf(assetId) ?? accountChoices[0]?.id ?? '',
  );
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [assetClass, setAssetClass] = useState<AssetClass>('stock');
  const [date, setDate] = useState(() => activity?.date ?? localToday());
  const [quantity, setQuantity] = useState(() =>
    activity?.quantity ? formatQuantity(activity.quantity, i18n.language) : '',
  );
  const typed = (money: Money) => amountText(money, i18n.language);
  const [amount, setAmount] = useState(() =>
    activity ? typed(Money.fromJSON(activity.amount)) : '',
  );
  const [fees, setFees] = useState(() => {
    const charged = activity && Money.fromJSON(activity.fees);
    return charged?.isPositive() ? typed(charged) : '';
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const save = useSaveActivity(activity, (asset) => setAssetId(asset.id));
  const remove = useDeleteActivity();
  const [deleting, setDeleting] = useState(false);
  const deleteRef = useRef<HTMLButtonElement>(null);

  const type: ActivityType = kind === 'income' ? incomeType : kind;
  const trades = isTrade(type);
  const hasFees = type === 'buy' || type === 'sell';
  // What is about to be sold or paid for exists already.
  const mayBeNew = type === 'buy' || type === 'opening';
  const creating = assetId === NEW_ASSET && mayBeNew;
  const chosen = assets.some(({ id }) => id === assetId)
    ? assetId
    : creating
      ? NEW_ASSET
      : type === 'fee'
        ? ''
        : (assets[0]?.id ?? '');
  const currency = 'BRL';
  const parsedAmount = parseAmount(amount, currency);
  const parsedQuantity = parseTypedQuantity(quantity, i18n.language);

  /** The account that holds an asset, when it is only one. */
  function accountOf(id: string): string | undefined {
    const holders = positions.filter((position) => position.assetId === id);
    const [only] = holders;
    return holders.length === 1 && accountChoices.some((one) => one.id === only?.accountId)
      ? only?.accountId
      : undefined;
  }

  function changeAsset(id: string) {
    setAssetId(id);
    const holder = accountOf(id);
    if (holder) setAccountId(holder);
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    const found: Record<string, string> = {};
    if (creating && !code.trim()) found.code = t('portfolio.form.codeMissing');
    if (creating && !name.trim()) found.name = t('portfolio.form.nameMissing');
    if (!chosen && type !== 'fee') found.asset = t('portfolio.form.assetMissing');
    if (!isoDate.safeParse(date).success) found.date = t('transactions.form.dateInvalid');
    if (!parsedAmount) found.amount = t('transactions.form.amountInvalid');
    // Shares received for free have an opening position that cost nothing.
    else if (type === 'opening' ? parsedAmount.isNegative() : !parsedAmount.isPositive()) {
      found.amount = t('transactions.form.amountNotPositive');
    }
    if (trades && !parsedQuantity) found.quantity = t('portfolio.form.quantityInvalid');
    const charged = hasFees && fees.trim() ? parseAmount(fees, currency) : null;
    if (hasFees && fees.trim() && (!charged || charged.isNegative())) {
      found.fees = t('transactions.form.amountInvalid');
    }
    if (trades && parsedAmount && parsedQuantity && !found.fees) {
      const cost = charged ? parsedAmount.plus(charged) : parsedAmount;
      if (!hasSanePrice(cost, parsedQuantity)) found.quantity = t('errors.value_too_large');
    }
    setErrors(found);
    if (!parsedAmount || Object.keys(found).length > 0) return;

    save.mutate(
      {
        newAsset: creating ? { code, name, class: assetClass } : null,
        input: {
          accountId,
          assetId: creating || !chosen ? null : chosen,
          type,
          date,
          quantity: trades && parsedQuantity ? quantityText(parsedQuantity) : null,
          amount: parsedAmount.toJSON(),
          fees: charged ? charged.toJSON() : null,
        },
      },
      { onSuccess: onDone },
    );
  }

  /** Backs out of deleting, returning the focus to the button that asked. */
  function keep() {
    flushSync(() => setDeleting(false));
    deleteRef.current?.focus();
  }

  const refused = save.error instanceof ApiError ? save.error.code : '';
  const message = save.error ? errorMessage(save.error, t) : null;
  const under = (codes: string[]) => (codes.includes(refused) ? message : null);
  const formError =
    message && !['oversold', 'value_too_large', 'asset_code_taken'].includes(refused)
      ? message
      : null;

  return (
    <form onSubmit={submit} noValidate className="flex min-h-0 flex-1 flex-col">
      <PanelBody>
        <PillOptions<Kind>
          label={t('portfolio.form.type')}
          hideLabel
          options={KINDS.map((value) => ({ value, label: t(`portfolio.form.kinds.${value}`) }))}
          value={kind}
          onChange={setKind}
        />
        {kind === 'income' && (
          <PillOptions<IncomeType>
            label={t('portfolio.form.incomeType')}
            hideLabel
            options={INCOME_TYPES.map((value) => ({ value, label: t(`portfolio.types.${value}`) }))}
            value={incomeType}
            onChange={setIncomeType}
          />
        )}
        <SelectField
          label={t('portfolio.form.asset')}
          value={chosen}
          onChange={changeAsset}
          error={errors.asset}
        >
          {type === 'fee' && <option value="">{t('portfolio.form.noAsset')}</option>}
          {type !== 'fee' && assets.length === 0 && !mayBeNew && <option value="">—</option>}
          {assets.map((asset) => (
            <option key={asset.id} value={asset.id}>
              {t('portfolio.form.assetOption', { code: asset.code, name: asset.name })}
            </option>
          ))}
          {mayBeNew && <option value={NEW_ASSET}>{t('portfolio.form.newAsset')}</option>}
        </SelectField>
        {creating && (
          <>
            <div className="grid grid-cols-2 items-start gap-4">
              <TextField
                label={t('portfolio.form.code')}
                value={code}
                onChange={(value) => setCode(value.toUpperCase())}
                maxLength={20}
                autoComplete="off"
                placeholder={t('portfolio.form.codeExample')}
                error={errors.code ?? under(['asset_code_taken'])}
              />
              <SelectField
                label={t('portfolio.form.class')}
                value={assetClass}
                onChange={(value) => setAssetClass(value as AssetClass)}
              >
                {CLASS_ORDER.map((value) => (
                  <option key={value} value={value}>
                    {t(`portfolio.classes.${value}`)}
                  </option>
                ))}
              </SelectField>
            </div>
            <TextField
              label={t('portfolio.form.name')}
              value={name}
              onChange={setName}
              maxLength={100}
              autoComplete="off"
              placeholder={t('portfolio.form.nameExample')}
              error={errors.name}
            />
          </>
        )}
        <div className="grid grid-cols-2 items-start gap-4">
          <SelectField
            label={t('transactions.form.account')}
            value={accountId}
            onChange={setAccountId}
          >
            {accountChoices.map((account) => (
              <option key={account.id} value={account.id}>
                {account.archived
                  ? t('transactions.form.archived', { name: account.name })
                  : account.name}
              </option>
            ))}
          </SelectField>
          <TextField
            type="date"
            label={t('transactions.form.date')}
            value={date}
            onChange={setDate}
            min="1900-01-01"
            max="2999-12-31"
            error={errors.date}
          />
        </div>
        <div className="grid grid-cols-2 items-start gap-4">
          {trades && (
            <TextField
              label={t('portfolio.form.quantity')}
              value={quantity}
              onChange={setQuantity}
              inputMode="decimal"
              autoComplete="off"
              placeholder="0"
              error={errors.quantity ?? under(['oversold', 'value_too_large'])}
            />
          )}
          <TextField
            label={t(`portfolio.form.amounts.${kind}`)}
            value={amount}
            onChange={setAmount}
            inputMode="decimal"
            autoComplete="off"
            placeholder={typed(Money.zero(currency))}
            error={errors.amount}
          />
        </div>
        {trades && parsedQuantity && parsedAmount?.isPositive() && (
          <p className="-mt-2 text-muted text-sm">
            {hasSanePrice(parsedAmount, parsedQuantity) &&
              t('portfolio.form.each', {
                amount: formatMoney(unitPrice(parsedAmount, parsedQuantity), i18n.language),
              })}
          </p>
        )}
        {hasFees && (
          <TextField
            label={t('portfolio.form.fees')}
            value={fees}
            onChange={setFees}
            inputMode="decimal"
            autoComplete="off"
            placeholder={typed(Money.zero(currency))}
            error={errors.fees}
          />
        )}

        {formError && (
          <p role="alert" className={FIELD_ERROR_CLASS}>
            {formError}
          </p>
        )}
        {deleting && activity && (
          <ConfirmDelete
            question={t('portfolio.form.deleteConfirm')}
            error={remove.error}
            pending={remove.isPending}
            onCancel={keep}
            onConfirm={() => remove.mutate(activity.id, { onSuccess: onDone })}
          />
        )}
      </PanelBody>
      {!deleting && (
        <PanelFooter>
          {activity && (
            <Button
              ref={deleteRef}
              variant="ghost"
              className="mr-auto"
              onClick={() => setDeleting(true)}
            >
              <Trash2 aria-hidden className="size-4" />
              {t('common.delete')}
            </Button>
          )}
          <Button variant="ghost" onClick={onDone}>
            {t('common.cancel')}
          </Button>
          <Button type="submit" variant="primary" disabled={save.isPending}>
            {activity ? t('common.save') : t('transactions.form.create')}
          </Button>
        </PanelFooter>
      )}
    </form>
  );
}
