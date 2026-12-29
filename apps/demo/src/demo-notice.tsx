import { ExternalLink } from 'lucide-react';
import { useLayoutEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';

export const REPOSITORY_URL = 'https://github.com/GabrielTeixeira88/finance-tracker';

/**
 * Says, above every page, that this is the demo and where its code is. It stays at the top
 * while the page scrolls, and tells the app its height so the sidebar fits below it.
 */
export function DemoNotice() {
  const { t } = useTranslation();
  const ref = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return;
    const root = document.documentElement;
    const observer = new ResizeObserver(() => {
      root.style.setProperty('--app-top-offset', `${element.offsetHeight}px`);
    });
    observer.observe(element);
    return () => {
      observer.disconnect();
      root.style.removeProperty('--app-top-offset');
    };
  }, []);

  return (
    <div
      ref={ref}
      role="note"
      className="sticky top-0 z-30 flex flex-wrap items-center justify-center gap-x-3 gap-y-1 bg-ink px-4 py-1 text-center text-page text-xs"
    >
      <span>{t('demo.notice')}</span>
      <a
        href={`${import.meta.env.BASE_URL}design/`}
        className="font-medium underline underline-offset-2"
      >
        {t('demo.design')}
      </a>
      <a
        href={REPOSITORY_URL}
        target="_blank"
        rel="noreferrer"
        className="inline-flex items-center gap-1 font-medium underline underline-offset-2"
      >
        {t('demo.source')}
        <ExternalLink aria-hidden className="size-3.5" />
      </a>
    </div>
  );
}
