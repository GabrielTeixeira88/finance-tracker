import type { Messages } from './pt-BR.ts';

export const en: Messages = {
  common: {
    loading: 'Loading…',
    retry: 'Try again',
    cancel: 'Cancel',
    save: 'Save',
  },
  layout: {
    mainMenu: 'Main menu',
    menu: 'Menu',
    skipToContent: 'Skip to content',
  },
  nav: {
    overview: 'Overview',
    settings: 'Settings',
  },
  overview: {
    title: 'Overview',
    empty: 'Your accounts and transactions will show up here.',
  },
  settings: {
    title: 'Settings',
    description: 'These preferences are saved in this browser.',
    language: {
      label: 'Language',
      description: 'The language of the app’s text.',
    },
  },
  errors: {
    network: 'Couldn’t reach the server. Check that it’s running.',
    unexpected: 'Something went wrong. Please try again.',
    invalid_input: 'Some fields are invalid.',
    not_found: 'We couldn’t find that item.',
    account_name_taken: 'An account with that name already exists.',
  },
  notFound: {
    title: 'Page not found',
    description: 'This address doesn’t exist in the app.',
    back: 'Back to the overview',
  },
};
