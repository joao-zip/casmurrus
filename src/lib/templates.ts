export interface NoteTemplate {
  id: string
  name: string
  description: string
  tags: string[]
  titleTemplate: string
  bodyTemplate: string
}

const TEMPLATES_KEY = 'casmurrus.templates.v1'

export function todayBr(): string {
  return new Date().toLocaleDateString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  })
}

export function applyTemplateVariables(text: string): string {
  return text.replace(/\{\{\s*data\s*\}\}/gi, todayBr())
}

export const DEFAULT_TEMPLATES: NoteTemplate[] = [
  {
    id: 'blank',
    name: 'Nota em branco',
    description: 'Começar uma folha limpa.',
    tags: [],
    titleTemplate: 'Nova nota',
    bodyTemplate: '# Nova nota\n\n',
  },
  {
    id: 'daily',
    name: 'Diário',
    description: 'Registro rápido do dia com foco e tarefas.',
    tags: ['diario'],
    titleTemplate: 'Diário — {{data}}',
    bodyTemplate:
      '# Diário — {{data}}\n\n## Foco do dia\n- [ ] \n\n## Anotações\n\n\n## Para amanhã\n- [ ] \n',
  },
  {
    id: 'meeting',
    name: 'Reunião',
    description: 'Participantes, pauta, decisões e próximos passos.',
    tags: ['reuniao'],
    titleTemplate: 'Reunião — {{data}}',
    bodyTemplate:
      '# Reunião — {{data}}\n\n- **Participantes:** \n- **Pauta:** \n\n## Notas\n\n\n## Decisões\n- \n\n## Próximos passos\n- [ ] \n',
  },
  {
    id: 'tasks',
    name: 'Lista de tarefas',
    description: 'Checklist direto com barra de progresso.',
    tags: ['tarefas'],
    titleTemplate: 'Lista de tarefas',
    bodyTemplate: '# Lista de tarefas\n\n- [ ] \n- [ ] \n- [ ] \n',
  },
  {
    id: 'study',
    name: 'Estudo / Leitura',
    description: 'Resumo, pontos-chave, citações e dúvidas.',
    tags: ['estudo'],
    titleTemplate: 'Anotações de leitura',
    bodyTemplate:
      '# Anotações de leitura\n\n- **Fonte:** \n- **Autor:** \n\n## Resumo\n\n\n## Pontos-chave\n- \n\n## Citações\n> \n\n## Dúvidas\n- \n',
  },
]

export function loadTemplates(): NoteTemplate[] {
  try {
    const raw = localStorage.getItem(TEMPLATES_KEY)
    if (raw) {
      const parsed = JSON.parse(raw) as NoteTemplate[]
      if (Array.isArray(parsed)) {
        return parsed.map((t) => ({
          id: String(t.id || `tpl-${Date.now()}`),
          name: String(t.name || 'Sem nome'),
          description: String(t.description || ''),
          tags: Array.isArray(t.tags) ? t.tags.map(String).filter(Boolean) : [],
          titleTemplate: String(t.titleTemplate || 'Nova nota'),
          bodyTemplate: String(t.bodyTemplate || ''),
        }))
      }
    }
  } catch {
    // ignore malformed storage
  }
  return DEFAULT_TEMPLATES.map((t) => ({ ...t, tags: [...t.tags] }))
}

export function saveTemplates(list: NoteTemplate[]): void {
  localStorage.setItem(TEMPLATES_KEY, JSON.stringify(list))
}

export function resetTemplatesStorage(): NoteTemplate[] {
  localStorage.removeItem(TEMPLATES_KEY)
  return DEFAULT_TEMPLATES.map((t) => ({ ...t, tags: [...t.tags] }))
}
