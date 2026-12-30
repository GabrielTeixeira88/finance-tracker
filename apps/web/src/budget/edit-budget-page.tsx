import {
  addMonths,
  BUDGET_CURRENCY,
  BUDGET_SCOPES,
  type BudgetScope,
  type CategorySpending,
  formatMoney,
  Money,
  type MonthBudget,
  monthDays,
  monthOf,
  parseAmount,
  type UpdateBudgetInput,
} from '@finance-tracker/core';
import { Check, Tags } from 'lucide-react';
import { type FormEvent, useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate } from 'react-router';
import { errorMessage } from '../api/error-message.ts';
import { useCategories } from '../categories/queries.ts';
import { Button, buttonClass } from '../components/button.tsx';
import { FIELD_CLASS, FIELD_ERROR_CLASS } from '../components/form-styles.ts';
import { EmptyState } from '../components/item-list.tsx';
import { LoadError } from '../components/load-error.tsx';
import { CARD_CLASS } from '../components/section.tsx';
import { Switch } from '../components/switch.tsx';
import { formatMonthName, localToday } from '../i18n/format-day.ts';
import { sortByName } from '../i18n/sort-by-name.ts';
import { TopBar } from '../layout/top-bar.tsx';
import { useSpending } from '../overview/queries.ts';
import { amountText } from '../transactions/amount-text.ts';
import { partOf } from './amounts.ts';
import { useBudget, useSaveBudget } from './queries.ts';

/** How many whole months the average beside each target covers. */
const AVERAGE_MONTHS = 3;

const FORM_ID = 'budget-form';

/** Sets this month's targets, for this month alone or for the ones after it too. */
export function EditBudgetPage() {
  const { t, i18n } = useTranslation();
  const month = monthOf(localToday());
  const budget = useBudget(month);
  const categories = useCategories();
  const spending = useSpending({
    from: monthDays(addMonths(month, -AVERAGE_MONTHS)).from,
    to: monthDays(addMonths(month, -1)).to,
  });
  const save = useSaveBudget(month);
  const failed = [budget, categories, spending].find((query) => query.isError);
  const active = sortByName(
    (categories.data ?? []).filter(({ kind, archived }) => kind === 'expense' && !archived),
    i18n.language,
  );

  return (
    <>
      <TopBar
        title={t('budget.editing.title')}
        back={{ to: '/budget', label: t('budget.editing.back') }}
        actions={
          <>
            <Link to="/budget" className={buttonClass('ghost')}>
              {t('common.cancel')}
            </Link>
            {active.length > 0 && (
              <Button type="submit" form={FORM_ID} variant="primary" disabled={save.isPending}>
                <Check aria-hidden className="size-3.5" />
                {t('budget.editing.save')}
              </Button>
            )}
          </>
        }
      />
      <div className="mx-auto max-w-4xl px-4 pt-1.5 pb-12 md:px-7">
        {failed ? (
          <LoadError error={failed.error} onRetry={() => void failed.refetch()} />
        ) : !(budget.data && categories.data && spending.data) ? (
          <p className="text-muted text-sm">{t('common.loading')}</p>
        ) : active.length === 0 ? (
          <EmptyState
            icon={Tags}
            title={t('budget.editing.noCategories')}
            description={t('budget.editing.noCategoriesDescription')}
          >
            <Link to="/settings/categories" className={buttonClass('primary')}>
              {t('budget.editing.goToCategories')}
            </Link>
          </EmptyState>
        ) : (
          <BudgetForm
            budget={budget.data}
            categories={active}
            spending={spending.data}
            save={save}
          />
        )}
      </div>
    </>
  );
}

interface BudgetFormProps {
  budget: MonthBudget;
  /** Active expense categories, in the order to list them. */
  categories: { id: string; name: string }[];
  /** What was spent in the months the average covers. */
  spending: CategorySpending[];
  save: ReturnType<typeof useSaveBudget>;
}

interface Draft {
  text: string;
  rollover: boolean;
}

/** What was typed, as a target: null when it was left empty, or undefined when it is no amount. */
function readTarget(text: string): Money | null | undefined {
  if (text.trim() === '') return null;
  const money = parseAmount(text, BUDGET_CURRENCY);
  return money && !money.isNegative() ? money : undefined;
}

function BudgetForm({ budget, categories, spending, save }: BudgetFormProps) {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const errorId = useId();
  const [scope, setScope] = useState<BudgetScope>('onward');
  const [checked, setChecked] = useState(false);

  // The form keeps what it opened with, so a refresh in the background changes nothing typed.
  const [saved] = useState(
    () =>
      new Map(
        budget.categories.map(({ categoryId, target, rolloverSince }) => [
          categoryId,
          { target: target && Money.fromJSON(target), rollover: rolloverSince !== null },
        ]),
      ),
  );
  const [drafts, setDrafts] = useState<ReadonlyMap<string, Draft>>(
    () =>
      new Map(
        [...saved].map(([id, { target, rollover }]) => [
          id,
          { text: target ? amountText(target, i18n.language) : '', rollover },
        ]),
      ),
  );
  const draftOf = (id: string): Draft => drafts.get(id) ?? { text: '', rollover: false };
  const change = (id: string, changes: Partial<Draft>) =>
    setDrafts((current) => new Map(current).set(id, { ...draftOf(id), ...changes }));

  const spentIn = new Map(
    spending
      .filter(({ amount }) => amount.currency === BUDGET_CURRENCY)
      .map(({ categoryId, amount }) => [categoryId, Money.fromJSON(amount).negate()]),
  );
  const targets = categories.map(({ id }) => readTarget(draftOf(id).text));
  const total = Money.sum(
    targets.filter((target) => target instanceof Money),
    BUDGET_CURRENCY,
  );
  const month = formatMonthName(budget.month, i18n.language);

  function submit(event: FormEvent) {
    event.preventDefault();
    setChecked(true);
    if (targets.includes(undefined)) return;

    // Only what changed, so other targets keep the month they started.
    const changes: UpdateBudgetInput['categories'] = [];
    for (const [index, { id }] of categories.entries()) {
      const before = saved.get(id);
      const target = targets[index] ?? null;
      const { rollover } = draftOf(id);
      const sameTarget = before?.target ? target?.equals(before.target) : target === null;
      const sameRollover = rollover === (before?.rollover ?? false);
      if (sameTarget && sameRollover) continue;
      changes.push({
        categoryId: id,
        ...(sameTarget ? {} : { target: target?.toJSON() ?? null }),
        ...(sameRollover ? {} : { rollover }),
      });
    }
    const done = () => navigate('/budget');
    if (changes.length === 0) void done();
    else save.mutate({ scope, categories: changes }, { onSuccess: done });
  }

  return (
    <form id={FORM_ID} onSubmit={submit} noValidate>
      <fieldset
        className={`${CARD_CLASS} mb-3.5 flex flex-wrap items-center justify-between gap-3 px-4.5 py-3.5`}
      >
        <legend className="sr-only">{t('budget.editing.scope')}</legend>
        <span aria-hidden className="font-medium text-sm">
          {t('budget.editing.scope')}
        </span>
        <div className="flex gap-0.5 rounded-full bg-sunk p-0.75">
          {BUDGET_SCOPES.map((option) => (
            <button
              key={option}
              type="button"
              aria-pressed={option === scope}
              onClick={() => setScope(option)}
              className="h-6.5 rounded-full px-2.5 text-muted text-xs transition-colors hover:text-ink focus-visible:outline-2 focus-visible:outline-ink aria-pressed:bg-page aria-pressed:font-medium aria-pressed:text-ink aria-pressed:shadow-sm aria-pressed:ring-1 aria-pressed:ring-line"
            >
              {t(`budget.editing.scopes.${option}`, { month })}
            </button>
          ))}
        </div>
      </fieldset>
      {save.isError && (
        <p role="alert" className={`mb-3 ${FIELD_ERROR_CLASS}`}>
          {errorMessage(save.error, t)}
        </p>
      )}
      <div className={`${CARD_CLASS} overflow-x-auto`}>
        <table className="w-full text-sm">
          <thead className="bg-sunk/60 text-muted text-xs">
            <tr>
              <th scope="col" className="px-3.5 py-2.5 text-left font-medium">
                {t('budget.table.category')}
              </th>
              <th scope="col" className="px-3.5 py-2.5 text-right font-medium">
                {t('budget.editing.target')}
              </th>
              <th scope="col" className="px-3.5 py-2.5 text-right font-medium">
                {t('budget.editing.average', { count: AVERAGE_MONTHS })}
              </th>
              <th
                scope="col"
                title={t('budget.table.carriedHint')}
                className="px-3.5 py-2.5 text-right font-medium"
              >
                {t('budget.editing.rollover')}
              </th>
            </tr>
          </thead>
          <tbody>
            {categories.map(({ id, name }, index) => {
              const { text, rollover } = draftOf(id);
              const invalid = checked && targets[index] === undefined;
              const average = partOf(
                spentIn.get(id) ?? Money.zero(BUDGET_CURRENCY),
                AVERAGE_MONTHS,
              );
              return (
                <tr key={id} className="border-line border-t">
                  <th scope="row" className="px-3.5 py-2 text-left font-medium">
                    {name}
                  </th>
                  <td className="w-48 px-3.5 py-2">
                    <input
                      value={text}
                      onChange={(event) => change(id, { text: event.target.value })}
                      inputMode="decimal"
                      autoComplete="off"
                      placeholder={t('budget.editing.noTarget')}
                      aria-label={t('budget.editing.targetOf', { name })}
                      aria-invalid={invalid}
                      aria-describedby={invalid ? `${errorId}-${id}` : undefined}
                      className={`${FIELD_CLASS} text-right placeholder:text-faint`}
                    />
                    {invalid && (
                      <p id={`${errorId}-${id}`} className={FIELD_ERROR_CLASS}>
                        {t('budget.editing.invalid')}
                      </p>
                    )}
                  </td>
                  <td className="whitespace-nowrap px-3.5 py-2 text-right text-muted text-xs">
                    {formatMoney(average, i18n.language)}
                    <button
                      type="button"
                      aria-label={t('budget.editing.useAverageOf', { name })}
                      disabled={average.isZero()}
                      onClick={() => change(id, { text: amountText(average, i18n.language) })}
                      className="ml-2 rounded text-ink underline decoration-faint underline-offset-3 hover:decoration-ink focus-visible:outline-2 focus-visible:outline-ink disabled:invisible"
                    >
                      {t('budget.editing.useAverage')}
                    </button>
                  </td>
                  <td className="px-3.5 py-2 text-right">
                    <Switch
                      label={t('budget.editing.rolloverOf', { name })}
                      checked={rollover}
                      onChange={(on) => change(id, { rollover: on })}
                    />
                  </td>
                </tr>
              );
            })}
          </tbody>
          <tfoot>
            <tr className="border-line border-t bg-sunk/60 font-medium">
              <th scope="row" className="px-3.5 py-2.5 text-left font-medium">
                {t('budget.editing.total')}
              </th>
              <td className="whitespace-nowrap px-3.5 py-2.5 text-right">
                {formatMoney(total, i18n.language)}
              </td>
              <td colSpan={2} />
            </tr>
          </tfoot>
        </table>
      </div>
    </form>
  );
}
