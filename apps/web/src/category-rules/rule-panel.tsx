import {
  type Account,
  CATEGORY_KINDS,
  type Category,
  type CategoryRule,
  type CreateCategoryRuleInput,
  Money,
  parseAmount,
  RULE_MATCHES,
} from '@finance-tracker/core';
import { ScanSearch, Trash2 } from 'lucide-react';
import { type FormEvent, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { useAccounts } from '../accounts/queries.ts';
import { errorMessage } from '../api/error-message.ts';
import { useCategories } from '../categories/queries.ts';
import { Button } from '../components/button.tsx';
import { ConfirmDelete } from '../components/confirm-delete.tsx';
import { FIELD_ERROR_CLASS } from '../components/form-styles.ts';
import { LoadError } from '../components/load-error.tsx';
import { PillOptions } from '../components/pill-options.tsx';
import { SelectField } from '../components/select-field.tsx';
import { PanelBody, PanelFooter, SidePanel } from '../components/side-panel.tsx';
import { TextField } from '../components/text-field.tsx';
import { sortByName } from '../i18n/sort-by-name.ts';
import { amountText } from '../transactions/amount-text.ts';
import { useDeleteCategoryRule, useRuleMatches, useSaveCategoryRule } from './queries.ts';

/** What the panel edits: a rule, or a new one, maybe started from a transaction. */
export interface RuleTarget {
  rule?: CategoryRule;
  draft?: { text: string; categoryId: string | null };
}

interface RulePanelProps {
  /** Null while the panel is closed. */
  target: RuleTarget | null;
  onClose: () => void;
}

/** A side panel to add or change a category rule. */
export function RulePanel({ target, onClose }: RulePanelProps) {
  const { t } = useTranslation();
  const accounts = useAccounts();
  const categories = useCategories();
  const failed = [accounts, categories].find((query) => query.isError);

  return (
    <SidePanel
      open={target !== null}
      onClose={onClose}
      title={target?.rule ? t('categoryRules.form.editTitle') : t('categoryRules.form.newTitle')}
    >
      {accounts.data && categories.data ? (
        <RuleForm
          rule={target?.rule}
          draft={target?.draft}
          accounts={accounts.data}
          categories={categories.data}
          onDone={onClose}
        />
      ) : (
        <PanelBody>
          {failed ? (
            <LoadError error={failed.error} onRetry={() => void failed.refetch()} />
          ) : (
            <p className="text-muted text-sm">{t('common.loading')}</p>
          )}
        </PanelBody>
      )}
    </SidePanel>
  );
}

interface RuleFormProps extends RuleTarget {
  /** All of them, archived ones included. Only active ones are offered. */
  accounts: Account[];
  categories: Category[];
  onDone: () => void;
}

/** Gives a field the focus when the panel opens. React keeps `autoFocus` to itself. */
const focusFirst = (field: HTMLInputElement | null) => field?.setAttribute('autofocus', '');

/** What was typed, as a size: null when it was left empty, or undefined when it is no amount. */
function readSize(text: string): Money | null | undefined {
  if (text.trim() === '') return null;
  const money = parseAmount(text, 'BRL');
  return money && !money.isNegative() ? money : undefined;
}

function RuleForm({ rule, draft, accounts, categories, onDone }: RuleFormProps) {
  const { t, i18n } = useTranslation();
  const typed = (size: string | null | undefined) =>
    size == null ? '' : amountText(Money.parse(size, 'BRL'), i18n.language);
  const [match, setMatch] = useState(rule?.match ?? 'contains');
  const [text, setText] = useState(rule?.text ?? draft?.text ?? '');
  const [accountId, setAccountId] = useState(rule?.accountId ?? '');
  const [min, setMin] = useState(() => typed(rule?.minAmount));
  const [max, setMax] = useState(() => typed(rule?.maxAmount));
  const [categoryId, setCategoryId] = useState(rule?.categoryId ?? draft?.categoryId ?? '');
  const [applyToExisting, setApplyToExisting] = useState(false);
  const [checked, setChecked] = useState(false);
  const save = useSaveCategoryRule(rule);
  const remove = useDeleteCategoryRule();
  const [deleting, setDeleting] = useState(false);
  const deleteRef = useRef<HTMLButtonElement>(null);

  const [minAmount, maxAmount] = [readSize(min), readSize(max)];
  const crossed = Boolean(minAmount && maxAmount && minAmount.compare(maxAmount) > 0);
  const errors = {
    text: text.trim() === '' ? t('categoryRules.form.textRequired') : null,
    min: minAmount === undefined ? t('categoryRules.form.amountInvalid') : null,
    max:
      maxAmount === undefined
        ? t('categoryRules.form.amountInvalid')
        : crossed
          ? t('transactions.filters.amountsCrossed')
          : null,
    category: categoryId === '' ? t('categoryRules.form.categoryRequired') : null,
  };
  const conditions =
    errors.text || errors.min || errors.max
      ? null
      : {
          match,
          text: text.trim(),
          accountId: accountId || null,
          minAmount: minAmount?.toDecimalString() ?? null,
          maxAmount: maxAmount?.toDecimalString() ?? null,
        };

  // A rule is for its category's kind; until one is chosen, most are for expenses.
  const kind = categories.find(({ id }) => id === categoryId)?.kind ?? 'expense';
  const matches = useRuleMatches(
    conditions && {
      match,
      text: conditions.text,
      kind,
      accountId: conditions.accountId ?? undefined,
      minAmount: conditions.minAmount ?? undefined,
      maxAmount: conditions.maxAmount ?? undefined,
    },
  );
  const found = conditions ? matches.data : null;

  const accountChoices = sortByName(
    accounts.filter(({ id, archived }) => !archived || id === rule?.accountId),
    i18n.language,
  );
  const categoryChoices = sortByName(
    categories.filter(({ id, archived }) => !archived || id === rule?.categoryId),
    i18n.language,
  );
  const optionName = (item: { name: string; archived: boolean }) =>
    item.archived ? t('transactions.form.archived', { name: item.name }) : item.name;

  /** Backs out of deleting, returning the focus to the button that asked. */
  function keep() {
    flushSync(() => setDeleting(false));
    deleteRef.current?.focus();
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    setChecked(true);
    if (!conditions || errors.category) return;
    const input: CreateCategoryRuleInput = {
      ...conditions,
      categoryId,
      applyToExisting: applyToExisting && Boolean(found?.count),
    };
    save.mutate(input, { onSuccess: onDone });
  }

  return (
    <form onSubmit={submit} noValidate className="flex min-h-0 flex-1 flex-col">
      <PanelBody>
        <PillOptions
          label={t('categoryRules.form.when')}
          options={RULE_MATCHES.map((value) => ({
            value,
            label: t(`categoryRules.matches.${value}`),
          }))}
          value={match}
          onChange={setMatch}
        />
        <TextField
          ref={focusFirst}
          label={t('categoryRules.form.text')}
          value={text}
          onChange={setText}
          maxLength={200}
          autoComplete="off"
          placeholder={t('categoryRules.form.textExample')}
          error={checked ? errors.text : null}
        />
        <SelectField
          label={t('categoryRules.form.account')}
          value={accountId}
          onChange={setAccountId}
        >
          <option value="">{t('categoryRules.form.anyAccount')}</option>
          {accountChoices.map((account) => (
            <option key={account.id} value={account.id}>
              {optionName(account)}
            </option>
          ))}
        </SelectField>
        <div className="grid grid-cols-2 items-start gap-4">
          <TextField
            label={t('categoryRules.form.min')}
            value={min}
            onChange={setMin}
            inputMode="decimal"
            autoComplete="off"
            placeholder={t('categoryRules.form.optional')}
            error={checked ? errors.min : null}
          />
          <TextField
            label={t('categoryRules.form.max')}
            value={max}
            onChange={setMax}
            inputMode="decimal"
            autoComplete="off"
            placeholder={t('categoryRules.form.optional')}
            error={checked ? errors.max : null}
          />
        </div>
        <SelectField
          label={t('categoryRules.form.category')}
          value={categoryId}
          onChange={setCategoryId}
          error={checked ? errors.category : null}
        >
          <option value="">{t('categoryRules.form.chooseCategory')}</option>
          {CATEGORY_KINDS.map((group) => (
            <optgroup key={group} label={t(`categories.kinds.${group}`)}>
              {categoryChoices
                .filter((category) => category.kind === group)
                .map((category) => (
                  <option key={category.id} value={category.id}>
                    {optionName(category)}
                  </option>
                ))}
            </optgroup>
          ))}
        </SelectField>
        {found && (
          <div className="rounded-lg bg-sunk px-3 py-2.5 text-[0.75rem] text-muted">
            <p role="status" className="flex gap-2.5">
              <ScanSearch aria-hidden className="mt-px size-4 shrink-0" />
              <span className="min-w-0 break-words">
                {found.count > 0
                  ? t('categoryRules.form.found', {
                      count: found.count,
                      examples: found.examples.join(', '),
                    })
                  : t('categoryRules.form.noneFound')}
              </span>
            </p>
            {found.count > 0 && (
              <label className="mt-2 flex cursor-pointer items-center gap-2.5 text-ink">
                <input
                  type="checkbox"
                  checked={applyToExisting}
                  onChange={(event) => setApplyToExisting(event.target.checked)}
                  className="mx-0.5 size-3.5 accent-ink"
                />
                {t('categoryRules.form.apply', { count: found.count })}
              </label>
            )}
          </div>
        )}
        {save.error && (
          <p role="alert" className={FIELD_ERROR_CLASS}>
            {errorMessage(save.error, t)}
          </p>
        )}
        {deleting && rule && (
          <ConfirmDelete
            question={t('categoryRules.form.deleteConfirm')}
            error={remove.error}
            pending={remove.isPending}
            onCancel={keep}
            onConfirm={() => remove.mutate(rule.id, { onSuccess: onDone })}
          />
        )}
      </PanelBody>
      {!deleting && (
        <PanelFooter>
          {rule && (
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
            {rule ? t('common.save') : t('categoryRules.form.create')}
          </Button>
        </PanelFooter>
      )}
    </form>
  );
}
