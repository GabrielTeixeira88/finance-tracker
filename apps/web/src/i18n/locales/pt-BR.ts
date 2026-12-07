export const ptBR = {
  common: {
    loading: 'Carregando…',
    retry: 'Tentar de novo',
    cancel: 'Cancelar',
    save: 'Salvar',
    edit: 'Editar',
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
    accounts: 'Contas',
    settings: 'Configurações',
  },
  overview: {
    title: 'Visão geral',
    empty: 'Suas contas e transações aparecerão aqui.',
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
      create: 'Criar conta',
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
  },
  notFound: {
    title: 'Página não encontrada',
    description: 'Este endereço não existe no app.',
    back: 'Voltar para a visão geral',
  },
};

/** Every language must provide exactly these keys. */
export type Messages = typeof ptBR;
