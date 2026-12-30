import {
  type Asset,
  type AssetClass,
  formatMoney,
  hasSanePrice,
  isoDate,
  Money,
  type Position,
  parseAmount,
  parseQuantity,
  unitPrice,
} from '@finance-tracker/core';
import { type FormEvent, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { errorMessage } from '../api/error-message.ts';
import { Button } from '../components/button.tsx';
import { FIELD_ERROR_CLASS } from '../components/form-styles.ts';
import { TextField } from '../components/text-field.tsx';
import { localToday } from '../i18n/format-day.ts';
import { amountText } from '../transactions/amount-text.ts';
import { useSavePrice } from './queries.ts';

/** Banks show what these are worth altogether, not the price of each one. */
const BY_VALUE: AssetClass[] = ['fixed_income', 'pension'];

interface PriceFormProps {
  asset: Asset;
  position: Position;
  onDone: () => void;
}

/** Says what an asset is worth: the price of one, or of the whole position. */
export function PriceForm({ asset, position, onDone }: PriceFormProps) {
  const { t, i18n } = useTranslation();
  const byValue = BY_VALUE.includes(asset.class);
  const [amount, setAmount] = useState(() =>
    amountText(Money.fromJSON(byValue ? position.value : position.price), i18n.language),
  );
  const [date, setDate] = useState(localToday);
  const [errors, setErrors] = useState<{ amount?: string; date?: string }>({});
  const save = useSavePrice(asset.id);

  function submit(event: FormEvent) {
    event.preventDefault();
    const parsed = parseAmount(amount, asset.currency);
    const quantity = parseQuantity(position.quantity) ?? 0n;
    const found: typeof errors = {};
    if (!parsed) found.amount = t('transactions.form.amountInvalid');
    else if (parsed.isNegative()) found.amount = t('transactions.form.amountNotPositive');
    else if (byValue && !hasSanePrice(parsed, quantity)) {
      found.amount = t('errors.value_too_large');
    }
    if (!isoDate.safeParse(date).success) found.date = t('transactions.form.dateInvalid');
    setErrors(found);
    if (!parsed || found.amount || found.date) return;
    const price = byValue ? unitPrice(parsed, quantity) : parsed;
    save.mutate({ date, price: price.toJSON() }, { onSuccess: onDone });
  }

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-4">
      <div className="grid grid-cols-2 items-start gap-4">
        <TextField
          label={t(byValue ? 'portfolio.price.value' : 'portfolio.price.price')}
          value={amount}
          onChange={setAmount}
          inputMode="decimal"
          autoComplete="off"
          error={errors.amount}
        />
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
      <p className="-mt-1 text-muted text-sm">
        {t('portfolio.price.cost', {
          amount: formatMoney(
            Money.fromJSON(byValue ? position.cost : position.averagePrice),
            i18n.language,
          ),
        })}
      </p>
      {save.error && (
        <p role="alert" className={FIELD_ERROR_CLASS}>
          {errorMessage(save.error, t)}
        </p>
      )}
      <div className="flex justify-end gap-2">
        <Button variant="ghost" onClick={onDone}>
          {t('common.cancel')}
        </Button>
        <Button type="submit" variant="primary" disabled={save.isPending}>
          {t('common.save')}
        </Button>
      </div>
    </form>
  );
}
