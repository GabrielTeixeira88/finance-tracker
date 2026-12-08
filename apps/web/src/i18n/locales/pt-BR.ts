export const ptBR = {
  common: {
    loading: 'Carregando…',
    retry: 'Tentar de novo',
    cancel: 'Cancelar',
    save: 'Salvar',
    edit: 'Editar',
    delete: 'Excluir',
    archive: 'Arquivar',
    restore: 'Reativar',
    // Read by screen readers, so each row's buttons say which item they act on.
    editNamed: 'Editar {{name}}',
    archiveNamed: 'Arquivar {{name}}',
    restoreNamed: 'Reativar {{name}}',
  },
  layout: {
    mainMenu: 'Menu principal',
    menu: 'Menu',
    skipToContent: 'Pular para o conteúdo',
  },
  nav: {
    overview: 'Visão geral',
    transactions: 'Transações',
    accounts: 'Contas',
    categories: 'Categorias',
    settings: 'Configurações',
  },
  overview: {
    title: 'Visão geral',
    empty: 'Suas contas e transações aparecerão aqui.',
  },
  transactions: {
    title: 'Transações',
    description: 'Tudo o que entrou e saiu das suas contas.',
    new: 'Nova transação',
    loadMore: 'Carregar mais',
    empty: {
      title: 'Nenhuma transação ainda',
      description:
        'As receitas e despesas que você lançar aparecem aqui, das mais recentes para as mais antigas.',
    },
    kinds: {
      income: 'Receita',
      expense: 'Despesa',
      opening_balance: 'Saldo inicial',
      transfer: 'Transferência',
    },
    filters: {
      // Read by screen readers; each select's first option shows what it filters by.
      account: 'Conta',
      kind: 'Tipo',
      category: 'Categoria',
      allAccounts: 'Todas as contas',
      allKinds: 'Todos os tipos',
      allCategories: 'Todas as categorias',
      kinds: {
        expense: 'Despesas',
        income: 'Receitas',
        opening_balance: 'Saldos iniciais',
        transfer: 'Transferências',
      },
      period: 'Período',
      allTime: 'Todo o período',
      periods: {
        this_month: 'Este mês',
        last_month: 'Mês passado',
        this_year: 'Este ano',
        last_year: 'Ano passado',
        custom: 'Personalizado',
      },
      // The first and last days of a custom period.
      from: 'De',
      to: 'Até',
      clear: 'Limpar filtros',
      noMatches: {
        title: 'Nada encontrado',
        description:
          'Nenhuma transação combina com esses filtros. Tente outros, ou limpe os filtros.',
      },
    },
    form: {
      createTitle: 'Nova transação',
      editTitle: 'Editar transação',
      kind: 'Tipo',
      openingHint: 'O saldo inicial pode ser negativo, como a fatura de um cartão.',
      amount: 'Valor (R$)',
      amountInvalid: 'Digite um valor, como 42,50.',
      amountNotPositive: 'Digite um valor maior que zero.',
      date: 'Data',
      dateInvalid: 'Informe uma data válida.',
      account: 'Conta',
      // A transfer's two accounts.
      from: 'Da conta',
      to: 'Para a conta',
      noOtherAccount: 'Crie outra conta para transferir entre elas.',
      category: 'Categoria',
      noCategory: 'Sem categoria',
      // An archived account or category the transaction already uses.
      archived: '{{name}} (arquivada)',
      description: 'Descrição',
      create: 'Lançar',
      noAccounts: 'Toda transação pertence a uma conta. Crie uma conta primeiro.',
      goToAccounts: 'Ir para Contas',
      deleteConfirm: 'Excluir esta transação? Não dá para desfazer.',
    },
  },
  accounts: {
    title: 'Contas',
    description: 'Contas bancárias, cartões de crédito e carteiras.',
    new: 'Nova conta',
    noActive: 'Nenhuma conta ativa.',
    empty: {
      title: 'Nenhuma conta ainda',
      description: 'Crie uma conta para cada banco, cartão ou carteira que você usa.',
    },
    archived: {
      title: 'Arquivadas',
      description: 'Contas arquivadas saem das listas, mas o histórico delas continua guardado.',
    },
    types: {
      checking: 'Conta corrente',
      savings: 'Poupança',
      credit_card: 'Cartão de crédito',
      cash: 'Dinheiro',
      other: 'Outra',
    },
    form: {
      createTitle: 'Nova conta',
      editTitle: 'Editar conta',
      name: 'Nome',
      type: 'Tipo',
      nameRequired: 'Informe um nome.',
      opening: {
        title: 'Saldo inicial (opcional)',
        hint: 'Quanto a conta tinha nesta data. Use um valor negativo para dívidas, como a fatura de um cartão.',
        amount: 'Valor (R$)',
        date: 'Data',
        amountInvalid: 'Digite um valor, como 1.500,00 ou -350,00.',
        dateInvalid: 'Informe uma data válida.',
      },
      create: 'Criar conta',
    },
  },
  categories: {
    title: 'Categorias',
    description: 'Agrupe receitas e despesas para ver de onde vem e para onde vai o dinheiro.',
    add: 'Nova',
    kinds: { expense: 'Despesas', income: 'Receitas' },
    kind: { expense: 'Despesa', income: 'Receita' },
    new: { expense: 'Nova categoria de despesa', income: 'Nova categoria de receita' },
    none: { expense: 'Nenhuma categoria de despesa.', income: 'Nenhuma categoria de receita.' },
    archived: {
      title: 'Arquivadas',
      description:
        'Categorias arquivadas não aparecem ao lançar transações, mas as transações antigas continuam com elas.',
    },
    form: {
      editTitle: 'Editar categoria',
      name: 'Nome',
      nameRequired: 'Informe um nome.',
      kindFixed:
        'Uma categoria não muda entre despesa e receita, para não alterar o sentido das transações antigas.',
      create: 'Criar categoria',
    },
  },
  settings: {
    title: 'Configurações',
    description: 'Estas preferências ficam salvas neste navegador.',
    language: {
      label: 'Idioma',
      description: 'O idioma dos textos do app.',
    },
  },
  errors: {
    network: 'Não foi possível falar com o servidor. Verifique se ele está rodando.',
    unexpected: 'Algo deu errado. Tente de novo.',
    invalid_input: 'Alguns campos estão inválidos.',
    not_found: 'Não encontramos esse item.',
    account_name_taken: 'Já existe uma conta com esse nome.',
    category_name_taken: 'Já existe uma categoria desse tipo com esse nome.',
    unknown_account: 'Essa conta não existe mais.',
    unknown_category: 'Essa categoria não existe mais.',
    account_archived: 'Essa conta está arquivada. Reative-a para lançar transações nela.',
    category_archived: 'Essa categoria está arquivada. Reative-a para usá-la de novo.',
    currency_mismatch: 'O valor precisa estar na moeda da conta.',
    category_kind_mismatch: 'Use uma categoria de despesa em despesas e de receita em receitas.',
    opening_balance_exists: 'Essa conta já tem um saldo inicial.',
    part_of_transfer: 'Essa transação é parte de uma transferência e só muda junto com ela.',
  },
  notFound: {
    title: 'Página não encontrada',
    description: 'Este endereço não existe no app.',
    back: 'Voltar para a visão geral',
  },
};

/** Every language must provide exactly these keys. */
export type Messages = typeof ptBR;
