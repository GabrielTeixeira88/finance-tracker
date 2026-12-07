import { useTranslation } from 'react-i18next';
import { errorMessage } from '../api/error-message.ts';
import { Button } from './button.tsx';

interface LoadErrorProps {
  error: unknown;
  onRetry: () => void;
}

/** Shown in place of data that could not be loaded. */
export function LoadError({ error, onRetry }: LoadErrorProps) {
  const { t } = useTranslation();

  return (
    <div
      role="alert"
      className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-red-200 bg-red-50 p-4 text-red-900 text-sm dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-200"
    >
      <p>{errorMessage(error, t)}</p>
      <Button onClick={onRetry}>{t('common.retry')}</Button>
    </div>
  );
}
