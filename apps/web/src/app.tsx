import { useTranslation } from 'react-i18next';
import { LanguageSelect } from './components/language-select.tsx';

export function App() {
  const { t } = useTranslation();

  return (
    <div className="min-h-dvh bg-zinc-50 text-zinc-900 dark:bg-zinc-950 dark:text-zinc-100">
      <header className="border-zinc-200 border-b dark:border-zinc-800">
        <div className="mx-auto flex h-14 max-w-5xl items-center justify-between px-4">
          <span className="font-semibold">Finance Tracker</span>
          <LanguageSelect />
        </div>
      </header>
      <main className="mx-auto max-w-5xl px-4 py-10">
        <h1 className="font-semibold text-2xl tracking-tight">{t('overview.title')}</h1>
        <p className="mt-2 text-zinc-600 dark:text-zinc-400">{t('overview.empty')}</p>
      </main>
    </div>
  );
}
