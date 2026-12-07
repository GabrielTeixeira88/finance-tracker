import 'i18next';
import type { Messages } from './locales/pt-BR.ts';

// Makes t('...') keys type-checked against the Portuguese messages.
declare module 'i18next' {
  interface CustomTypeOptions {
    defaultNS: 'translation';
    resources: { translation: Messages };
  }
}
