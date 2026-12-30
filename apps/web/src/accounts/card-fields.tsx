import {
  type Account,
  type CardTerms,
  type CreateAccountInput,
  parseAmount,
} from '@finance-tracker/core';
import { useTranslation } from 'react-i18next';
import { SelectField } from '../components/select-field.tsx';
import { TextField } from '../components/text-field.tsx';
import { sortByName } from '../i18n/sort-by-name.ts';

/** What is typed about a credit card. */
export interface CardValues {
  closingDay: string;
  dueDay: string;
  limit: string;
  payFromAccountId: string;
}
type CardErrors = Partial<Record<'closingDay' | 'dueDay' | 'limit', true>>;

export function cardValues(card: CardTerms | null | undefined, limit: string): CardValues {
  return {
    closingDay: card ? String(card.closingDay) : '',
    dueDay: card ? String(card.dueDay) : '',
    limit,
    payFromAccountId: card?.payFromAccountId ?? '',
  };
}

function readDay(text: string): number | null {
  const day = /^\d{1,2}$/.test(text.trim()) ? Number(text) : 0;
  return day >= 1 && day <= 31 ? day : null;
}

/** The card's terms as the API takes them: null when everything was left blank. */
export function readCard(values: CardValues): {
  card: CreateAccountInput['card'];
  errors: CardErrors;
} {
  if (Object.values(values).every((value) => value.trim() === ''))
    return { card: null, errors: {} };
  const [closingDay, dueDay] = [readDay(values.closingDay), readDay(values.dueDay)];
  const limit = values.limit.trim() === '' ? null : parseAmount(values.limit, 'BRL');
  const wrongLimit = values.limit.trim() !== '' && !limit?.isPositive();
  if (closingDay === null || dueDay === null || wrongLimit) {
    return {
      card: null,
      errors: {
        ...(closingDay === null && { closingDay: true }),
        ...(dueDay === null && { dueDay: true }),
        ...(wrongLimit && { limit: true }),
      },
    };
  }
  return {
    card: {
      closingDay,
      dueDay,
      limit: limit?.toJSON() ?? null,
      payFromAccountId: values.payFromAccountId || null,
    },
    errors: {},
  };
}

interface CardFieldsProps {
  values: CardValues;
  onChange: (values: CardValues) => void;
  errors: CardErrors;
  /** Every account, for the one that pays the bill. */
  accounts: Account[];
}

/** The days a credit card closes and is due, its limit, and what pays it. */
export function CardFields({ values, onChange, errors, accounts }: CardFieldsProps) {
  const { t, i18n } = useTranslation();
  const set = (field: keyof CardValues) => (value: string) =>
    onChange({ ...values, [field]: value });
  const payers = sortByName(
    accounts.filter(
      ({ id, type, archived }) =>
        type !== 'credit_card' && (!archived || id === values.payFromAccountId),
    ),
    i18n.language,
  );
  const day = { inputMode: 'numeric', autoComplete: 'off', maxLength: 2 } as const;

  return (
    <>
      <div className="grid grid-cols-2 items-start gap-3">
        <TextField
          {...day}
          label={t('accounts.form.card.closingDay')}
          value={values.closingDay}
          onChange={set('closingDay')}
          placeholder={t('accounts.form.card.example', { day: 3 })}
          error={errors.closingDay ? t('accounts.form.card.dayInvalid') : null}
        />
        <TextField
          {...day}
          label={t('accounts.form.card.dueDay')}
          value={values.dueDay}
          onChange={set('dueDay')}
          placeholder={t('accounts.form.card.example', { day: 12 })}
          error={errors.dueDay ? t('accounts.form.card.dayInvalid') : null}
        />
        <TextField
          label={t('accounts.form.card.limit')}
          value={values.limit}
          onChange={set('limit')}
          inputMode="decimal"
          autoComplete="off"
          placeholder={t('accounts.form.card.optional')}
          error={errors.limit ? t('accounts.form.card.limitInvalid') : null}
        />
        <SelectField
          label={t('accounts.form.card.payFrom')}
          value={values.payFromAccountId}
          onChange={set('payFromAccountId')}
        >
          <option value="">{t('accounts.form.card.notChosen')}</option>
          {payers.map(({ id, name }) => (
            <option key={id} value={id}>
              {name}
            </option>
          ))}
        </SelectField>
      </div>
      <p className="text-muted text-xs">{t('accounts.form.card.hint')}</p>
    </>
  );
}
