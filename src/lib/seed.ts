import type { WorkspaceSnapshot } from '../types'

const now = Date.now()

export const DEMO_WORKSPACE: WorkspaceSnapshot = {
  root: 'localStorage (modo navegador)',
  notebooks: ['Projetos', 'Estudos'],
  notes: [
    {
      id: 'bem-vindo-ao-casmurrus.md',
      notebook: '',
      slug: 'bem-vindo-ao-casmurrus',
      modified_ms: now,
      content: `---
title: Bem-vindo ao Casmurrus
status: active
tags: [guia, casmurrus]
createdAt: 2026-12-20T14:00:00.000Z
updatedAt: 2026-12-20T14:00:00.000Z
---

# Bem-vindo ao Casmurrus

> *"Não consultes dicionários. Casmurro não está aqui no sentido que eles lhe dão..."* — Machado de Assis

Seu caderno **Markdown** desktop, leve e *offline-first*, inspirado no **Inkdrop** e construído com **Tauri v2 + Vue 3 + CodeMirror 6**.

## O que você já pode fazer

- [x] Organizar notas em **Notebooks** (pastas reais no disco)
- [x] Marcar notas com **Status** (\`Active\`, \`On Hold\`, \`Completed\`, \`Dropped\`)
- [x] Categorizar com **Tags** via *frontmatter* YAML
- [x] Buscar tudo instantaneamente com \`Ctrl+K\`
- [x] Alternar entre **Editor**, **Split** e **Preview** (\`Ctrl+E\`)
- [x] Trocar entre tema **Escuro** e **Claro**

## Bloco de código com highlight

\`\`\`ts
export function saudacao(nome: string): string {
  return \`Capitu ou não Capitu? Bem-vindo, \${nome}!\`
}
\`\`\`

## Tabela GFM

| Recurso | Atalho | Status |
|---|---|---|
| Busca rápida | \`Ctrl+K\` | Pronto |
| Nova nota | \`Ctrl+N\` | Pronto |
| Alternar Preview | \`Ctrl+E\` | Pronto |
| Salvar | Automático | Pronto |

No modo desktop (Tauri), suas notas ficam salvas como arquivos \`.md\` comuns na pasta \`~/Documentos/Casmurrus\`.
`,
    },
    {
      id: 'Projetos/roadmap-do-mvp.md',
      notebook: 'Projetos',
      slug: 'roadmap-do-mvp',
      modified_ms: now - 1000 * 60 * 25,
      content: `---
title: Roadmap do MVP
status: onHold
tags: [roadmap, tauri, vue]
createdAt: 2026-12-20T13:30:00.000Z
updatedAt: 2026-12-20T13:50:00.000Z
---

# Roadmap do MVP

Ideias para as próximas iterações do **Casmurrus**:

- [x] Estrutura Tauri v2 + Vue 3 + TypeScript
- [x] Editor CodeMirror 6 com syntax highlighting
- [x] Persistência local em arquivos \`.md\`
- [ ] Renderização de diagramas **Mermaid**
- [ ] Suporte a fórmulas **LaTeX / KaTeX**
- [ ] Modo de atalhos **Vim**
- [ ] Escolher pasta de workspace customizada
- [ ] Servidor MCP para agentes de IA
`,
    },
    {
      id: 'Estudos/notas-sobre-codemirror-6.md',
      notebook: 'Estudos',
      slug: 'notas-sobre-codemirror-6',
      modified_ms: now - 1000 * 60 * 80,
      content: `---
title: Notas sobre CodeMirror 6
status: completed
tags: [codemirror, markdown, dev]
createdAt: 2026-12-20T12:00:00.000Z
updatedAt: 2026-12-20T12:40:00.000Z
---

# Notas sobre CodeMirror 6

O **CodeMirror 6** é modular e imutável por design:

- \`EditorState\`: representa o documento, seleção e extensões.
- \`EditorView\`: a camada de DOM eficiente que só renderiza o que está visível.
- \`@codemirror/lang-markdown\`: parser incremental com suporte a GFM e linguagens embutidas dentro de *code fences*.

\`\`\`rust
fn main() {
    println!("Escrevendo Markdown com gosto no Casmurrus!");
}
\`\`\`
`,
    },
  ],
}
