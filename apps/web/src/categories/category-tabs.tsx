import { Tags, WandSparkles } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { LinkTabs } from '../components/link-tabs.tsx';

/** Switches between the categories and the rules that choose them. */
export function CategoryTabs() {
  const { t } = useTranslation();
  return (
    <LinkTabs
      label={t('settings.sections.categories.title')}
      tabs={[
        { to: '/settings/categories', label: t('categories.tabs.categories'), icon: Tags },
        { to: '/settings/categories/rules', label: t('categories.tabs.rules'), icon: WandSparkles },
      ]}
    />
  );
}
