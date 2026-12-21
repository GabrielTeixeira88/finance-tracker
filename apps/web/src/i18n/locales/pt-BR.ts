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
    import: 'Importar',
    connections: 'Conexões',
    accounts: 'Contas',
    categories: 'Categorias',
    settings: 'Configurações',
  },
  overview: {
    title: 'Visão geral',
    balances: {
      total: 'Saldo total',
      totalNote: 'Somando todas as contas, até hoje.',
      accounts: 'Saldo por conta',
      archived: '{{type}} · arquivada',
    },
    month: {
      previous: 'Mês anterior',
      next: 'Próximo mês',
      current: 'Este mês',
      income: 'Receitas',
      expenses: 'Despesas',
      result: 'Resultado',
      note: 'Resultado é receitas menos despesas. Transferências entre suas contas e saldos iniciais não contam aqui.',
      seeTransactions: 'Ver as transações do mês',
    },
    spending: {
      title: 'Gastos por categoria',
      none: 'Nenhuma despesa em {{month}}.',
      uncategorized: 'Sem categoria',
      unknown: 'Categoria não encontrada',
    },
    history: {
      title: 'Últimos {{count}} meses',
      month: 'Mês',
    },
    noAccounts: {
      title: 'Nenhuma conta ainda',
      description: 'Crie suas contas para acompanhar aqui quanto há em cada uma.',
      action: 'Ir para Contas',
    },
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
      editTransferTitle: 'Editar transferência',
      deleteTransferConfirm: 'Excluir esta transferência, das duas contas? Não dá para desfazer.',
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
  imports: {
    title: 'Importar extrato',
    description: 'Traga as transações do seu banco. Nada é salvo antes de você confirmar.',
    // Where the rows come from, chosen when Pluggy sync is on.
    source: {
      label: 'Origem',
      file: 'Arquivo do banco',
      pluggy: 'Pluggy',
    },
    noAccounts: {
      title: 'Nenhuma conta ativa',
      description: 'Um extrato é importado para uma conta. Crie uma conta primeiro.',
      action: 'Ir para Contas',
    },
    form: {
      account: 'Conta',
      chooseAccount: 'Escolha uma conta',
      accountMissing: 'Escolha a conta deste extrato.',
      file: 'Arquivo',
      chooseFile: 'Escolher arquivo',
      noFile: 'Nenhum arquivo escolhido',
      fileHint: 'Um arquivo OFX exportado pelo banco, de até 2 MB.',
      fileMissing: 'Escolha um arquivo.',
      fileEmpty: 'Esse arquivo está vazio.',
      fileUnreadable: 'Não foi possível ler esse arquivo.',
      // Rows are counted from 1, as the person would count them.
      invalidRow: 'A transação {{row}} do arquivo não pôde ser lida. Exporte o arquivo de novo.',
      submit: 'Ver prévia',
      reading: 'Lendo…',
    },
    sync: {
      from: 'De',
      to: 'Até',
      hint: 'O Meu Pluggy atualiza as transações uma vez por dia. Compras ainda pendentes aparecem marcadas.',
      accountMissing: 'Escolha a conta que vai sincronizar.',
      dayInvalid: 'Escolha um dia válido.',
      toBeforeFrom: 'O último dia precisa ser igual ao primeiro ou depois dele.',
      tooManyDays: 'Escolha no máximo {{days}} dias.',
      asking: 'Consultando o Pluggy…',
      noLinks: {
        title: 'Nenhuma conta sincroniza com o Pluggy',
        description: 'Em Conexões, escolha em qual conta do app cai cada conta do Pluggy.',
        action: 'Ir para Conexões',
      },
    },
    preview: {
      title: 'Prévia',
      source: '{{file}} para {{account}}',
      another: 'Escolher outro arquivo',
      pluggySource: 'Pluggy, de {{from}} a {{to}}, para {{account}}',
      otherDays: 'Escolher outros dias',
      rows_one: '{{count}} transação no arquivo',
      rows_other: '{{count}} transações no arquivo',
      periodRows_one: '{{count}} transação nesses dias',
      periodRows_other: '{{count}} transações nesses dias',
      empty: 'O arquivo não tem transações.',
      periodEmpty: 'O Pluggy não listou transações nesses dias.',
      skipped_one: '{{count}} transação com valor zero ficou de fora.',
      skipped_other: '{{count}} transações com valor zero ficaram de fora.',
      unconverted_one:
        '{{count}} compra em outra moeda ficou de fora: o Pluggy ainda não tem o valor em reais.',
      unconverted_other:
        '{{count}} compras em outra moeda ficaram de fora: o Pluggy ainda não tem o valor em reais.',
      // Counts of each status; only those above zero are shown.
      counts: {
        new_one: '{{count}} nova',
        new_other: '{{count}} novas',
        duplicate_one: '{{count}} já importada',
        duplicate_other: '{{count}} já importadas',
        possible_duplicate_one: '{{count}} possível duplicata',
        possible_duplicate_other: '{{count}} possíveis duplicatas',
      },
      statuses: {
        new: 'Nova',
        duplicate: 'Já importada',
        possible_duplicate: 'Possível duplicata',
      },
      statusNotes: {
        duplicate:
          'Já importadas estão na conta com o mesmo código do banco e não podem ser importadas de novo.',
        possible_duplicate:
          'Possíveis duplicatas têm o valor de uma transação que a conta já tem, no mesmo dia ou perto dele. Elas começam desmarcadas: marque as que forem mesmo outras transações.',
        pending: 'Pendentes ainda podem mudar de valor no banco, por isso começam desmarcadas.',
        billPayment: 'Pagamento de fatura não é receita nem despesa: escolha a outra conta.',
      },
      // The day of the transaction a possible duplicate looks like, when it is not the row's own.
      matchDay: 'igual à de {{day}}',
      // Marks a row the bank hasn't settled yet.
      pending: 'Pendente',
      // Marks a card's bill being paid, which asks for the account on the other side.
      billPayment: 'Pagamento de fatura',
      choosePayer: 'Escolha a conta que pagou',
      chooseCard: 'Escolha o cartão',
      billPaymentMissing_one: 'Escolha a outra conta do pagamento de fatura.',
      billPaymentMissing_other: 'Escolha a outra conta dos {{count}} pagamentos de fatura.',
      noDescription: 'Sem descrição',
      nothingNew: 'Todas as transações do arquivo já estão na conta.',
      periodNothingNew: 'Todas as transações desses dias já estão na conta.',
      // Marks or unmarks every row that can be imported.
      chooseAll: 'Marcar todas',
      // Each marked row's choice: income or expense by its sign, or a transfer.
      postAs: 'Lançar {{description}} como',
      transferTo: 'Transferência para {{account}}',
      transferFrom: 'Transferência de {{account}}',
      import: 'Importar',
      submit_one: 'Importar {{count}} transação',
      submit_other: 'Importar {{count}} transações',
      noneChosen: 'Marque as transações que quer importar.',
      importing: 'Importando…',
    },
    done: {
      title_one: '{{count}} transação importada',
      title_other: '{{count}} transações importadas',
      description:
        'Estão em {{account}}, sem categoria. Dá para escolher as categorias em Transações.',
      seeTransactions: 'Ver transações',
      another: 'Importar outro arquivo',
      otherDays: 'Sincronizar outros dias',
    },
  },
  connections: {
    title: 'Conexões',
    description: 'Traga as transações dos seus bancos pelo Pluggy, sem baixar arquivos.',
    off: {
      title: 'A sincronização com o Pluggy está desligada',
      description:
        'Para ligar, crie uma aplicação no Pluggy e coloque as credenciais dela no arquivo .env do servidor. O guia mostra cada passo.',
      guide: 'Abrir o guia',
    },
    add: {
      title: 'Adicionar uma conexão',
      description:
        'No painel do Pluggy, abra sua aplicação, vá em Connected Items e copie o ID da conexão com o Meu Pluggy.',
      itemId: 'ID do item',
      itemIdRequired: 'Cole o ID do item.',
      submit: 'Adicionar',
      adding: 'Adicionando…',
    },
    list: 'Suas conexões',
    none: 'Nenhuma conexão ainda.',
    checking: 'Consultando o Pluggy…',
    state: {
      updated: 'Atualizada pelo Pluggy em {{moment}}',
      updating: 'O Pluggy está atualizando esta conexão.',
      consent: 'autorização válida até {{moment}}',
      attention: 'O Pluggy não conseguiu atualizar esta conexão. Confira-a no Meu Pluggy.',
      expired: 'A autorização no Meu Pluggy expirou. Renove-a para voltar a sincronizar.',
    },
    kinds: {
      bank: 'Conta bancária',
      credit_card: 'Cartão de crédito',
    },
    noAccounts: 'O Pluggy não listou contas nesta conexão.',
    postTo: 'Lançar em',
    // Read by screen readers, so each select says which Pluggy account it is for.
    postNamedTo: 'Lançar {{name}} em',
    dontSync: 'Não sincronizar',
    remove: 'Remover',
    removeNamed: 'Remover {{name}}',
    removeTitle: 'Remover {{name}}?',
    removeDescription:
      'O app deixa de sincronizar as contas desta conexão. As transações já importadas continuam no app, e a conexão continua no Pluggy.',
    removeConfirm: 'Remover conexão',
  },
  settings: {
    title: 'Configurações',
    description: 'Preferências do app e cópias de segurança dos seus dados.',
    preferences: {
      title: 'Preferências',
      description: 'Ficam salvas neste navegador.',
    },
    language: {
      label: 'Idioma',
      description: 'O idioma dos textos do app.',
    },
    backups: {
      title: 'Cópias de segurança',
      description:
        'O app copia seus dados todo dia e antes de cada atualização, e guarda as {{days}} cópias diárias mais recentes.',
      folder: 'Pasta das cópias',
      folderHint: 'De vez em quando, copie essa pasta para outro disco, como um HD externo.',
      make: 'Fazer uma cópia agora',
      making: 'Copiando…',
      made: 'Cópia feita em {{time}}.',
      recent: 'Cópias mais recentes',
      none: 'Nenhuma cópia ainda.',
      more_one: 'E mais {{count}} cópia na pasta.',
      more_other: 'E mais {{count}} cópias na pasta.',
      // Why each backup was made.
      kinds: {
        daily: 'Diária',
        update: 'Antes de atualizar',
        manual: 'Feita por você',
      },
      restore: 'Como restaurar uma cópia',
    },
  },
  // The online demo's notice, above every page.
  demo: {
    notice:
      'Demonstração com dados fictícios. O que você mudar fica só nesta aba e some ao recarregar a página.',
    source: 'Código no GitHub',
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
    file_too_large: 'Esse arquivo tem mais de 2 MB.',
    unknown_format: 'O app não lê esse tipo de arquivo. Use um arquivo OFX do seu banco.',
    no_statement: 'Esse arquivo não tem extrato de conta nem de cartão.',
    several_statements:
      'Esse arquivo tem extratos de mais de uma conta. Exporte uma conta por vez.',
    unsupported_currency: 'Esse extrato não está em reais.',
    invalid_row: 'Uma transação do arquivo não pôde ser lida.',
    already_imported:
      'Uma das transações marcadas já foi importada. Escolha o arquivo de novo para ver a prévia atualizada.',
    unknown_pluggy_item: 'O Pluggy não tem uma conexão com esse ID.',
    connection_exists: 'Essa conexão já foi adicionada.',
    account_already_linked: 'Essa conta já sincroniza outra conta do Pluggy.',
    pluggy_not_configured: 'A sincronização com o Pluggy está desligada no servidor.',
    pluggy_unauthorized:
      'O Pluggy recusou as credenciais do servidor. Confira o PLUGGY_CLIENT_ID e o PLUGGY_CLIENT_SECRET.',
    pluggy_unavailable: 'Não foi possível falar com o Pluggy. Tente de novo daqui a pouco.',
    pluggy_rate_limited: 'O Pluggy pediu para esperar. Tente de novo em um minuto.',
    pluggy_unexpected_response: 'O Pluggy respondeu algo que o app não entende.',
    account_not_linked:
      'Essa conta não sincroniza com o Pluggy. Escolha uma conta do Pluggy para ela em Conexões.',
    unknown_pluggy_account:
      'O Pluggy não tem mais a conta ligada a essa. Confira a conexão em Conexões.',
    row_gone: 'O Pluggy não lista mais uma das transações marcadas. Veja a prévia de novo.',
    link_changed: 'A conta passou a sincronizar outra conta do Pluggy. Veja a prévia de novo.',
    backup_failed: 'Não foi possível fazer a cópia. O terminal onde o app roda mostra o motivo.',
    backups_unavailable: 'Este servidor não guarda cópias de segurança.',
  },
  notFound: {
    title: 'Página não encontrada',
    description: 'Este endereço não existe no app.',
    back: 'Voltar para a visão geral',
  },
};

/** Every language must provide exactly these keys. */
export type Messages = typeof ptBR;
