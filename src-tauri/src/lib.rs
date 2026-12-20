use serde::{Deserialize, Serialize};
use std::fs;
use std::path::{Component, Path, PathBuf};
use std::time::{SystemTime, UNIX_EPOCH};

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct NoteFile {
    /// Relative path inside the workspace, e.g. "estudos/rust.md" or "bem-vindo.md"
    pub id: String,
    /// Notebook (folder) relative path, "" for root
    pub notebook: String,
    /// File name without .md extension
    pub slug: String,
    /// Raw Markdown content (including YAML frontmatter if present)
    pub content: String,
    /// Last modified timestamp in milliseconds
    pub modified_ms: u64,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct WorkspaceSnapshot {
    pub root: String,
    pub notebooks: Vec<String>,
    pub notes: Vec<NoteFile>,
}

fn default_workspace_dir() -> PathBuf {
    if let Some(doc_dir) = dirs::document_dir() {
        return doc_dir.join("Casmurrus");
    }
    if let Some(home_dir) = dirs::home_dir() {
        return home_dir.join("Casmurrus");
    }
    PathBuf::from("./casmurrus-notes")
}

/// Validates that a relative path stays strictly inside the workspace root.
fn resolve_safe_path(root: &Path, rel: &str) -> Result<PathBuf, String> {
    let rel_path = Path::new(rel);
    if rel_path.is_absolute() {
        return Err("Caminho absoluto não é permitido".into());
    }
    for comp in rel_path.components() {
        match comp {
            Component::Normal(_) | Component::CurDir => {}
            _ => return Err("Caminho inválido".into()),
        }
    }
    Ok(root.join(rel_path))
}

fn ensure_seed_notes(root: &Path) -> Result<(), String> {
    fs::create_dir_all(root).map_err(|e| format!("Falha ao criar pasta do workspace: {e}"))?;

    let is_empty = fs::read_dir(root)
        .map_err(|e| e.to_string())?
        .next()
        .is_none();

    if !is_empty {
        return Ok(());
    }

    let projetos_dir = root.join("Projetos");
    let estudos_dir = root.join("Estudos");
    fs::create_dir_all(&projetos_dir).map_err(|e| e.to_string())?;
    fs::create_dir_all(&estudos_dir).map_err(|e| e.to_string())?;

    let welcome = r#"---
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
- [x] Marcar notas com **Status** (`Active`, `On Hold`, `Completed`, `Dropped`)
- [x] Categorizar com **Tags** via *frontmatter* YAML
- [x] Buscar tudo instantaneamente com `Ctrl+K`
- [x] Alternar entre **Editor**, **Split** e **Preview** (`Ctrl+E`)
- [x] Trocar entre tema **Escuro** e **Claro**

## Bloco de código com highlight

```ts
export function saudacao(nome: string): string {
  return `Capitu ou não Capitu? Bem-vindo, ${nome}!`
}
```

## Tabela GFM

| Recurso | Atalho | Status |
|---|---|---|
| Busca rápida | `Ctrl+K` | Pronto |
| Nova nota | `Ctrl+N` | Pronto |
| Alternar Preview | `Ctrl+E` | Pronto |
| Salvar | Automático | Pronto |

Suas notas ficam salvas como arquivos `.md` comuns na pasta do workspace — sem *vendor lock-in*.
"#;

    let projeto_note = r#"---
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
- [x] Persistência local em arquivos `.md`
- [ ] Renderização de diagramas **Mermaid**
- [ ] Suporte a fórmulas **LaTeX / KaTeX**
- [ ] Modo de atalhos **Vim**
- [ ] Escolher pasta de workspace customizada
- [ ] Servidor MCP para agentes de IA
"#;

    let estudo_note = r#"---
title: Notas sobre CodeMirror 6
status: completed
tags: [codemirror, markdown, dev]
createdAt: 2026-12-20T12:00:00.000Z
updatedAt: 2026-12-20T12:40:00.000Z
---

# Notas sobre CodeMirror 6

O **CodeMirror 6** é modular e imutável por design:

- `EditorState`: representa o documento, seleção e extensões.
- `EditorView`: a camada de DOM eficiente que só renderiza o que está visível.
- `@codemirror/lang-markdown`: parser incremental com suporte a GFM e linguagens embutidas dentro de *code fences*.

```rust
fn main() {
    println!("Escrevendo Markdown com gosto no Casmurrus!");
}
```
"#;

    fs::write(root.join("bem-vindo-ao-casmurrus.md"), welcome).map_err(|e| e.to_string())?;
    fs::write(projetos_dir.join("roadmap-do-mvp.md"), projeto_note).map_err(|e| e.to_string())?;
    fs::write(estudos_dir.join("notas-sobre-codemirror-6.md"), estudo_note)
        .map_err(|e| e.to_string())?;

    Ok(())
}

fn normalize_rel_path(path: &Path) -> String {
    path.components()
        .filter_map(|c| c.as_os_str().to_str())
        .collect::<Vec<_>>()
        .join("/")
}

fn modified_ms(meta: &fs::Metadata) -> u64 {
    meta.modified()
        .ok()
        .and_then(|t| t.duration_since(UNIX_EPOCH).ok())
        .map(|d| d.as_millis() as u64)
        .unwrap_or_else(|| {
            SystemTime::now()
                .duration_since(UNIX_EPOCH)
                .map(|d| d.as_millis() as u64)
                .unwrap_or(0)
        })
}

fn collect_workspace(
    root: &Path,
    dir: &Path,
    notebooks: &mut Vec<String>,
    notes: &mut Vec<NoteFile>,
) -> Result<(), String> {
    let entries = fs::read_dir(dir).map_err(|e| format!("Falha ao ler diretório: {e}"))?;

    for entry in entries.flatten() {
        let path = entry.path();
        let file_name = entry.file_name();
        let name = file_name.to_string_lossy();
        if name.starts_with('.') {
            continue;
        }

        let meta = match entry.metadata() {
            Ok(m) => m,
            Err(_) => continue,
        };

        if meta.is_dir() {
            if let Ok(rel) = path.strip_prefix(root) {
                let nb = normalize_rel_path(rel);
                if !nb.is_empty() {
                    notebooks.push(nb);
                }
            }
            collect_workspace(root, &path, notebooks, notes)?;
        } else if meta.is_file() {
            let is_md = path
                .extension()
                .and_then(|e| e.to_str())
                .map(|e| e.eq_ignore_ascii_case("md"))
                .unwrap_or(false);
            if !is_md {
                continue;
            }
            let rel = match path.strip_prefix(root) {
                Ok(r) => r,
                Err(_) => continue,
            };
            let id = normalize_rel_path(rel);
            let notebook = rel
                .parent()
                .map(normalize_rel_path)
                .unwrap_or_default();
            let slug = path
                .file_stem()
                .and_then(|s| s.to_str())
                .unwrap_or("nota")
                .to_string();
            let content = fs::read_to_string(&path).unwrap_or_default();

            notes.push(NoteFile {
                id,
                notebook,
                slug,
                content,
                modified_ms: modified_ms(&meta),
            });
        }
    }

    Ok(())
}

#[tauri::command]
fn load_workspace() -> Result<WorkspaceSnapshot, String> {
    let root = default_workspace_dir();
    ensure_seed_notes(&root)?;

    let mut notebooks = Vec::new();
    let mut notes = Vec::new();
    collect_workspace(&root, &root, &mut notebooks, &mut notes)?;

    notebooks.sort_by_key(|a| a.to_lowercase());
    notes.sort_by(|a, b| b.modified_ms.cmp(&a.modified_ms));

    Ok(WorkspaceSnapshot {
        root: root.to_string_lossy().to_string(),
        notebooks,
        notes,
    })
}

#[tauri::command]
fn save_note(id: String, content: String) -> Result<u64, String> {
    let root = default_workspace_dir();
    let target = resolve_safe_path(&root, &id)?;
    if let Some(parent) = target.parent() {
        fs::create_dir_all(parent).map_err(|e| format!("Falha ao criar pasta: {e}"))?;
    }
    fs::write(&target, content).map_err(|e| format!("Falha ao salvar nota: {e}"))?;
    let meta = fs::metadata(&target).map_err(|e| e.to_string())?;
    Ok(modified_ms(&meta))
}

#[tauri::command]
fn delete_note(id: String) -> Result<(), String> {
    let root = default_workspace_dir();
    let target = resolve_safe_path(&root, &id)?;
    if target.exists() {
        fs::remove_file(&target).map_err(|e| format!("Falha ao excluir nota: {e}"))?;
    }
    Ok(())
}

#[tauri::command]
fn create_notebook(name: String) -> Result<String, String> {
    let trimmed = name.trim();
    if trimmed.is_empty() {
        return Err("Nome do notebook não pode ser vazio".into());
    }
    let root = default_workspace_dir();
    let target = resolve_safe_path(&root, trimmed)?;
    fs::create_dir_all(&target).map_err(|e| format!("Falha ao criar notebook: {e}"))?;
    Ok(trimmed.to_string())
}

#[tauri::command]
fn move_note(old_id: String, new_notebook: String) -> Result<NoteFile, String> {
    let root = default_workspace_dir();
    let old_path = resolve_safe_path(&root, &old_id)?;
    if !old_path.exists() {
        return Err("Nota original não encontrada".into());
    }
    let file_name = old_path
        .file_name()
        .ok_or_else(|| "Nome de arquivo inválido".to_string())?;

    let nb_trimmed = new_notebook.trim();
    let new_dir = if nb_trimmed.is_empty() {
        root.clone()
    } else {
        resolve_safe_path(&root, nb_trimmed)?
    };
    fs::create_dir_all(&new_dir).map_err(|e| e.to_string())?;

    let new_path = new_dir.join(file_name);
    if new_path != old_path {
        fs::rename(&old_path, &new_path).map_err(|e| format!("Falha ao mover nota: {e}"))?;
    }

    let rel = new_path.strip_prefix(&root).map_err(|e| e.to_string())?;
    let id = normalize_rel_path(rel);
    let slug = new_path
        .file_stem()
        .and_then(|s| s.to_str())
        .unwrap_or("nota")
        .to_string();
    let content = fs::read_to_string(&new_path).unwrap_or_default();
    let meta = fs::metadata(&new_path).map_err(|e| e.to_string())?;

    Ok(NoteFile {
        id,
        notebook: nb_trimmed.to_string(),
        slug,
        content,
        modified_ms: modified_ms(&meta),
    })
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![
            load_workspace,
            save_note,
            delete_note,
            create_notebook,
            move_note
        ])
        .run(tauri::generate_context!())
        .expect("erro ao executar o Casmurrus");
}
