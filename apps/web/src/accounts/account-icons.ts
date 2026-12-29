import type { AccountType } from '@finance-tracker/core';
import { Box, CreditCard, Landmark, type LucideIcon, PiggyBank, Wallet } from 'lucide-react';

export const ACCOUNT_ICONS: Record<AccountType, LucideIcon> = {
  checking: Landmark,
  savings: PiggyBank,
  credit_card: CreditCard,
  cash: Wallet,
  other: Box,
};
