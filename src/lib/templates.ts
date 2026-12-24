export interface NoteTemplate {
  id: string
  name: string
  description: string
  tags: string[]
  title: () => string
  body: () => string
}

function todayBr(): string {
  return new Date().toLocaleDateString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  })
}

export const NOTE_TEMPLATES: NoteTemplate[] = [
  {
    id: 'blank',
    name: 'Nota em branco',
    description: 'Começar uma folha limpa.',
    tags: [],
    title: () => 'Nova nota',
    body: () => `# Nova nota\n\n`,
  },
  {
    id: 'daily',
    name: 'Diário',
    description: 'Registro rápido do dia com foco e tarefas.',
    tags: ['diario'],
    title: () => `Diário — ${todayBr()}`,
    body: () =>
      `# Diário — ${todayBr()}\n\n## Foco do dia\n- [ ] \n\n## Anotações\n\n\n## Para amanhã\n- [ ] \n`,
  },
  {
    id: 'meeting',
    name: 'Reunião',
    description: 'Participantes, pauta, decisões e próximos passos.',
    tags: ['reuniao'],
    title: () => `Reunião — ${todayBr()}`,
    body: () =>
      `# Reunião — ${todayBr()}\n\n- **Participantes:** \n- **Pauta:** \n\n## Notas\n\n\n## Decisões\n- \n\n## Próximos passos\n- [ ] \n`,
  },
  {
    id: 'tasks',
    name: 'Lista de tarefas',
    description: 'Checklist direto com barra de progresso.',
    tags: ['tarefas'],
    title: () => 'Lista de tarefas',
    body: () =>
      `# Lista de tarefas\n\n- [ ] \n- [ ] \n- [ ] \n`,
  },
  {
    id: 'study',
    name: 'Estudo / Leitura',
    description: 'Resumo, pontos-chave, citações e dúvidas.',
    tags: ['estudo'],
    title: () => 'Anotações de leitura',
    body: () =>
      `# Anotações de leitura\n\n- **Fonte:** \n- **Autor:** \n\n## Resumo\n\n\n## Pontos-chave\n- \n\n## Citações\n> \n\n## Dúvidas\n- \n`,
  },
]
