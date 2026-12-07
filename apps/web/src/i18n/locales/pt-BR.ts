export const ptBR = {
  common: {
    loading: 'Carregando…',
    retry: 'Tentar de novo',
    cancel: 'Cancelar',
    save: 'Salvar',
  },
  layout: {
    mainMenu: 'Menu principal',
    menu: 'Menu',
    skipToContent: 'Pular para o conteúdo',
  },
  nav: {
    overview: 'Visão geral',
    settings: 'Configurações',
  },
  overview: {
    title: 'Visão geral',
    empty: 'Suas contas e transações aparecerão aqui.',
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
  },
  notFound: {
    title: 'Página não encontrada',
    description: 'Este endereço não existe no app.',
    back: 'Voltar para a visão geral',
  },
};

/** Every language must provide exactly these keys. */
export type Messages = typeof ptBR;
