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
      className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-loss/30 bg-loss/10 p-4 text-ink text-sm"
    >
      <p>{errorMessage(error, t)}</p>
      <Button onClick={onRetry}>{t('common.retry')}</Button>
    </div>
  );
}
