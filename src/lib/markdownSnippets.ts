import {
  snippetCompletion,
  type Completion,
  type CompletionContext,
  type CompletionResult,
} from '@codemirror/autocomplete'

function todayIso(): string {
  const d = new Date()
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

const SNIPPETS: Completion[] = [
  snippetCompletion('# ${Título}', {
    label: 'h1',
    detail: 'Título H1',
    type: 'keyword',
    info: 'Insere um título principal (# Título)',
  }),
  snippetCompletion('## ${Seção}', {
    label: 'h2',
    detail: 'Título H2',
    type: 'keyword',
    info: 'Insere um título de seção (## Seção)',
  }),
  snippetCompletion('### ${Subseção}', {
    label: 'h3',
    detail: 'Título H3',
    type: 'keyword',
    info: 'Insere um subtítulo (### Subseção)',
  }),
  snippetCompletion('- ${Item 1}\n- ${Item 2}\n- ${Item 3}', {
    label: 'lista',
    detail: 'Lista com marcadores',
    type: 'text',
  }),
  snippetCompletion('1. ${Primeiro item}\n2. ${Segundo item}\n3. ${Terceiro item}', {
    label: 'numerada',
    detail: 'Lista numerada',
    type: 'text',
  }),
  snippetCompletion('- [ ] ${Tarefa}', {
    label: 'tarefa',
    detail: 'Checkbox / TODO',
    type: 'text',
    info: 'Insere um item de lista de tarefas',
  }),
  snippetCompletion('- [x] ${Tarefa concluída}', {
    label: 'feita',
    detail: 'Checkbox concluída',
    type: 'text',
  }),
  snippetCompletion(
    '| ${Coluna 1} | ${Coluna 2} | ${Coluna 3} |\n| --- | --- | --- |\n| ${Valor 1} | ${Valor 2} | ${Valor 3} |\n| ${Valor 4} | ${Valor 5} | ${Valor 6} |',
    {
      label: 'tabela',
      detail: 'Tabela GFM (3×2)',
      type: 'class',
      info: 'Insere uma tabela Markdown pronta (use Tab para navegar)',
    }
  ),
  snippetCompletion('> ${Citação}', {
    label: 'citacao',
    detail: 'Bloco de citação',
    type: 'text',
  }),
  snippetCompletion('---\n', {
    label: 'divisor',
    detail: 'Linha horizontal',
    type: 'text',
  }),
  snippetCompletion('```${ts}\n${// código aqui}\n```', {
    label: 'codigo',
    detail: 'Bloco de código',
    type: 'function',
    info: 'Insere um bloco de código com highlight de linguagem',
  }),
  snippetCompletion(
    '```mermaid\nflowchart LR\n  ${A} --> ${B} --> ${C}\n```',
    {
      label: 'mermaid',
      detail: 'Diagrama Mermaid',
      type: 'function',
      info: 'Insere um fluxograma Mermaid renderizado no preview',
    }
  ),
  snippetCompletion('$$\n${E = mc^2}\n$$', {
    label: 'latex',
    detail: 'Fórmula LaTeX (bloco)',
    type: 'function',
    info: 'Insere um bloco matemático KaTeX',
  }),
  snippetCompletion('$${x^2 + y^2 = z^2}$', {
    label: 'math',
    detail: 'Fórmula LaTeX (inline)',
    type: 'function',
  }),
  snippetCompletion('[${texto do link}](${https://})', {
    label: 'link',
    detail: 'Link Markdown',
    type: 'property',
  }),
  snippetCompletion('![${descrição}](${url-da-imagem})', {
    label: 'imagem',
    detail: 'Imagem Markdown',
    type: 'property',
  }),
  snippetCompletion('**${texto em negrito}**', {
    label: 'negrito',
    detail: 'Negrito (**texto**)',
    type: 'text',
  }),
  snippetCompletion('*${texto em itálico}*', {
    label: 'italico',
    detail: 'Itálico (*texto*)',
    type: 'text',
  }),
  snippetCompletion('~~${texto riscado}~~', {
    label: 'riscado',
    detail: 'Riscado (~~texto~~)',
    type: 'text',
  }),
  snippetCompletion(
    '<details>\n<summary>${Título expansível}</summary>\n\n${Conteúdo oculto}\n\n</details>',
    {
      label: 'detalhes',
      detail: 'Bloco expansível (details)',
      type: 'class',
    }
  ),
]

export function markdownCompletionSource(
  context: CompletionContext
): CompletionResult | null {
  const word = context.matchBefore(/[\w-]*/)
  if (!context.explicit && (!word || word.from === word.to)) {
    return null
  }

  const today = todayIso()
  const dynamicOptions: Completion[] = [
    ...SNIPPETS,
    {
      label: 'data',
      detail: today,
      type: 'constant',
      apply: today,
    },
  ]

  return {
    from: word ? word.from : context.pos,
    options: dynamicOptions,
    validFor: /^[\w-]*$/,
  }
}
