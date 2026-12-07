import type { Messages } from './pt-BR.ts';

export const en: Messages = {
  common: {
    loading: 'Loading…',
    retry: 'Try again',
    cancel: 'Cancel',
    save: 'Save',
    edit: 'Edit',
    archive: 'Archive',
    restore: 'Restore',
    editNamed: 'Edit {{name}}',
    archiveNamed: 'Archive {{name}}',
    restoreNamed: 'Restore {{name}}',
  },
  layout: {
    mainMenu: 'Main menu',
    menu: 'Menu',
    skipToContent: 'Skip to content',
  },
  nav: {
    overview: 'Overview',
    transactions: 'Transactions',
    accounts: 'Accounts',
    categories: 'Categories',
    settings: 'Settings',
  },
  overview: {
    title: 'Overview',
    empty: 'Your accounts and transactions will show up here.',
  },
  transactions: {
    title: 'Transactions',
    description: 'Everything that came into and went out of your accounts.',
    loadMore: 'Load more',
    empty: {
      title: 'No transactions yet',
      description: 'The income and expenses you add show up here, newest first.',
    },
    kinds: { income: 'Income', expense: 'Expense', opening_balance: 'Opening balance' },
  },
  accounts: {
    title: 'Accounts',
    description: 'Bank accounts, credit cards and wallets.',
    new: 'New account',
    noActive: 'No active accounts.',
    empty: {
      title: 'No accounts yet',
      description: 'Create one for each bank, card or wallet you use.',
    },
    archived: {
      title: 'Archived',
      description: 'Archived accounts leave the lists, but their history is kept.',
    },
    types: {
      checking: 'Checking',
      savings: 'Savings',
      credit_card: 'Credit card',
      cash: 'Cash',
      other: 'Other',
    },
    form: {
      createTitle: 'New account',
      editTitle: 'Edit account',
      name: 'Name',
      type: 'Type',
      nameRequired: 'Enter a name.',
      create: 'Create account',
    },
  },
  categories: {
    title: 'Categories',
    description: 'Group income and expenses to see where money comes from and where it goes.',
    add: 'New',
    kinds: { expense: 'Expenses', income: 'Income' },
    kind: { expense: 'Expense', income: 'Income' },
    new: { expense: 'New expense category', income: 'New income category' },
    none: { expense: 'No expense categories.', income: 'No income categories.' },
    archived: {
      title: 'Archived',
      description:
        'Archived categories aren’t offered for new transactions, but old transactions keep them.',
    },
    form: {
      editTitle: 'Edit category',
      name: 'Name',
      nameRequired: 'Enter a name.',
      kindFixed:
        'A category can’t switch between expense and income, so old transactions keep their meaning.',
      create: 'Create category',
    },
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
    category_name_taken: 'A category of this kind already has that name.',
    unknown_account: 'That account no longer exists.',
    unknown_category: 'That category no longer exists.',
    account_archived: 'That account is archived. Restore it to add transactions to it.',
    category_archived: 'That category is archived. Restore it to use it again.',
    currency_mismatch: 'The amount must be in the account’s currency.',
    category_kind_mismatch: 'Use an expense category for expenses and an income one for income.',
    opening_balance_exists: 'That account already has an opening balance.',
  },
  notFound: {
    title: 'Page not found',
    description: 'This address doesn’t exist in the app.',
    back: 'Back to the overview',
  },
};
