import { type CategoryRule, formatMoney, Money } from '@finance-tracker/core';
import { Pencil, Plus, WandSparkles } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useAccounts } from '../accounts/queries.ts';
import { errorMessage } from '../api/error-message.ts';
import { CategoryTabs } from '../categories/category-tabs.tsx';
import { useCategories } from '../categories/queries.ts';
import { Button } from '../components/button.tsx';
import { FIELD_ERROR_CLASS } from '../components/form-styles.ts';
import { EmptyState } from '../components/item-list.tsx';
import { LoadError } from '../components/load-error.tsx';
import { PageHeader } from '../components/page-header.tsx';
import { CARD_CLASS } from '../components/section.tsx';
import { Switch } from '../components/switch.tsx';
import { useCategoryRules, useSetRuleActive } from './queries.ts';
import { RulePanel, type RuleTarget } from './rule-panel.tsx';

/** Regras: which category transactions get by their description. */
export function RulesPage() {
  const { t } = useTranslation();
  const rules = useCategoryRules();
  const accounts = useAccounts();
  const categories = useCategories();
  const [editing, setEditing] = useState<RuleTarget | null>(null);
  const failed = [rules, accounts, categories].find((query) => query.isError);
  const add = (
    <Button variant="primary" onClick={() => setEditing({})}>
      <Plus aria-hidden className="size-4" />
      {t('categoryRules.new')}
    </Button>
  );

  return (
    <>
      <PageHeader title={t('settings.sections.categories.title')} />
      <div className="mb-3.5 flex flex-wrap items-center justify-between gap-3">
        <CategoryTabs />
        {Boolean(rules.data?.length) && add}
      </div>
      {failed ? (
        <LoadError error={failed.error} onRetry={() => void failed.refetch()} />
      ) : !(rules.data && accounts.data && categories.data) ? (
        <p className="text-muted text-sm">{t('common.loading')}</p>
      ) : rules.data.length === 0 ? (
        <EmptyState
          icon={WandSparkles}
          title={t('categoryRules.empty.title')}
          description={t('categoryRules.empty.description')}
        >
          {add}
        </EmptyState>
      ) : (
        <RuleTable
          rules={rules.data}
          accountNames={new Map(accounts.data.map(({ id, name }) => [id, name]))}
          categoryNames={new Map(categories.data.map(({ id, name }) => [id, name]))}
          onEdit={(rule) => setEditing({ rule })}
        />
      )}
      <RulePanel target={editing} onClose={() => setEditing(null)} />
    </>
  );
}

interface RuleTableProps {
  rules: CategoryRule[];
  accountNames: Map<string, string>;
  categoryNames: Map<string, string>;
  onEdit: (rule: CategoryRule) => void;
}

const CELL_CLASS = 'border-line border-t px-3.5 py-2.5';
const HEAD_CLASS = 'whitespace-nowrap px-3.5 py-2.5 font-medium';

function RuleTable({ rules, accountNames, categoryNames, onEdit }: RuleTableProps) {
  const { t } = useTranslation();
  const setActive = useSetRuleActive();

  return (
    <>
      {setActive.error && (
        <p role="alert" className={`mb-3 ${FIELD_ERROR_CLASS}`}>
          {errorMessage(setActive.error, t)}
        </p>
      )}
      <div className={`${CARD_CLASS} overflow-x-auto`}>
        <table className="w-full text-sm">
          <thead className="bg-sunk/60 text-left text-muted text-xs">
            <tr>
              <th scope="col" className={HEAD_CLASS}>
                {t('categoryRules.table.when')}
              </th>
              <th scope="col" className={HEAD_CLASS}>
                {t('categoryRules.table.category')}
              </th>
              <th scope="col" className={`${HEAD_CLASS} text-right`}>
                {t('categoryRules.table.applied')}
              </th>
              <th scope="col" className={`${HEAD_CLASS} text-right`}>
                {t('categoryRules.table.active')}
              </th>
              <th scope="col" className={HEAD_CLASS}>
                <span className="sr-only">{t('transactions.list.actions')}</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {rules.map((rule) => (
              <tr key={rule.id} className="transition-colors hover:bg-line/40">
                <td className={`${CELL_CLASS} ${rule.active ? '' : 'opacity-60'}`}>
                  <span className="text-muted">{t(`categoryRules.when.${rule.match}`)}</span>{' '}
                  <code className="rounded bg-sunk px-1.5 py-0.5">{rule.text}</code>
                  <Limits rule={rule} accountName={accountNames.get(rule.accountId ?? '')} />
                </td>
                <td className={`${CELL_CLASS} font-medium ${rule.active ? '' : 'opacity-60'}`}>
                  {categoryNames.get(rule.categoryId) ?? t('overview.spending.unknown')}
                </td>
                <td className={`${CELL_CLASS} text-right text-muted`}>{rule.appliedCount}×</td>
                <td className={`${CELL_CLASS} text-right`}>
                  <Switch
                    label={t('categoryRules.table.activeOf', { text: rule.text })}
                    checked={rule.active}
                    onChange={(active) => setActive.mutate({ id: rule.id, active })}
                  />
                </td>
                <td className={`${CELL_CLASS} w-12 text-right`}>
                  <button
                    type="button"
                    aria-label={t('common.editNamed', { name: rule.text })}
                    onClick={() => onEdit(rule)}
                    className="inline-grid size-7 place-items-center rounded-full text-muted transition-colors hover:bg-line hover:text-ink focus-visible:outline-2 focus-visible:outline-ink"
                  >
                    <Pencil aria-hidden className="size-3.5" />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

/** The account and amounts a rule is limited to, if any. */
function Limits({ rule, accountName }: { rule: CategoryRule; accountName: string | undefined }) {
  const { t, i18n } = useTranslation();
  const format = (size: string) => formatMoney(Money.parse(size, 'BRL'), i18n.language);
  const { minAmount: min, maxAmount: max } = rule;
  const limits = [
    accountName && t('categoryRules.table.inAccount', { name: accountName }),
    min !== null && max !== null
      ? t('transactions.filters.between', { min: format(min), max: format(max) })
      : min !== null
        ? t('transactions.filters.atLeast', { min: format(min) })
        : max !== null && t('transactions.filters.atMost', { max: format(max) }),
  ].filter(Boolean);
  return limits.length > 0 && <span className="text-muted"> · {limits.join(' · ')}</span>;
}
