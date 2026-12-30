import type { TFunction } from 'i18next';
import { ApiError, NetworkError } from './client.ts';

/** API error codes with their own message. Any other failure gets a general one. */
const TRANSLATED_CODES = [
  'invalid_input',
  'not_found',
  'account_name_taken',
  'category_name_taken',
  'unknown_account',
  'unknown_category',
  'account_archived',
  'category_archived',
  'currency_mismatch',
  'category_kind_mismatch',
  'opening_balance_exists',
  'part_of_transfer',
  'file_too_large',
  'unknown_format',
  'no_statement',
  'several_statements',
  'unsupported_currency',
  'invalid_row',
  'already_imported',
  'unknown_pluggy_item',
  'connection_exists',
  'account_already_linked',
  'pluggy_not_configured',
  'pluggy_unauthorized',
  'pluggy_unavailable',
  'pluggy_rate_limited',
  'pluggy_unexpected_response',
  'account_not_linked',
  'unknown_pluggy_account',
  'row_gone',
  'link_changed',
  'backup_failed',
  'backups_unavailable',
  'not_a_credit_card',
  'card_paid_by_card',
  'account_has_activities',
  'not_an_investment_account',
  'asset_code_taken',
  'asset_in_use',
  'unknown_asset',
  'oversold',
  'value_too_large',
] as const;
type TranslatedCode = (typeof TRANSLATED_CODES)[number];

function isTranslated(code: string): code is TranslatedCode {
  return (TRANSLATED_CODES as readonly string[]).includes(code);
}

/** A message for people, in the current language, for anything an API call can throw. */
export function errorMessage(error: unknown, t: TFunction): string {
  if (error instanceof NetworkError) return t('errors.network');
  if (error instanceof ApiError && isTranslated(error.code)) return t(`errors.${error.code}`);
  return t('errors.unexpected');
}
