export const ptBR = {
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
  notFound: {
    title: 'Página não encontrada',
    description: 'Este endereço não existe no app.',
    back: 'Voltar para a visão geral',
  },
};

/** Every language must provide exactly these keys. */
export type Messages = typeof ptBR;
