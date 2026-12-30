import { ReceiptText, TrendingUp } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { LinkTabs } from '../components/link-tabs.tsx';

/** Switches between everyday money and what was done with the investments. */
export function TransactionTabs() {
  const { t } = useTranslation();
  return (
    <LinkTabs
      label={t('transactions.title')}
      tabs={[
        { to: '/transactions', label: t('transactions.tabs.spending'), icon: ReceiptText },
        {
          to: '/transactions/investments',
          label: t('transactions.tabs.investments'),
          icon: TrendingUp,
        },
      ]}
    />
  );
}
