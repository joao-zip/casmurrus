use serde::{Deserialize, Serialize};
use std::fs;
use std::path::{Component, Path, PathBuf};
#[cfg(not(target_os = "android"))]
use std::process::Command;
use std::time::{SystemTime, UNIX_EPOCH};
use tauri::{AppHandle, Manager};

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

#[derive(Debug, Serialize, Deserialize, Clone)]
struct WorkspaceConfig {
    root: String,
}

fn default_workspace_dir(app: &AppHandle) -> PathBuf {
    #[cfg(target_os = "android")]
    {
        if let Ok(data_dir) = app.path().app_data_dir() {
            return data_dir.join("notes");
        }
    }
    #[cfg(not(target_os = "android"))]
    {
        let _ = app;
        if let Some(doc_dir) = dirs::document_dir() {
            return doc_dir.join("Casmurrus");
        }
        if let Some(home_dir) = dirs::home_dir() {
            return home_dir.join("Casmurrus");
        }
    }
    PathBuf::from("./casmurrus-notes")
}

fn config_file_path(app: &AppHandle) -> Option<PathBuf> {
    app.path()
        .app_config_dir()
        .ok()
        .map(|d| d.join("workspace.json"))
}

fn active_workspace_dir(app: &AppHandle) -> PathBuf {
    if let Some(cfg_path) = config_file_path(app) {
        if let Ok(raw) = fs::read_to_string(cfg_path) {
            if let Ok(cfg) = serde_json::from_str::<WorkspaceConfig>(&raw) {
                let p = PathBuf::from(cfg.root.trim());
                if !cfg.root.trim().is_empty() && p.is_absolute() {
                    return p;
                }
            }
        }
    }
    default_workspace_dir(app)
}

fn save_workspace_config(app: &AppHandle, root: &Path) -> Result<(), String> {
    let cfg_path = config_file_path(app)
        .ok_or_else(|| "Não foi possível localizar a pasta de configuração".to_string())?;
    if let Some(parent) = cfg_path.parent() {
        fs::create_dir_all(parent)
            .map_err(|e| format!("Falha ao criar pasta de configuração: {e}"))?;
    }
    let cfg = WorkspaceConfig {
        root: root.to_string_lossy().to_string(),
    };
    let json = serde_json::to_string_pretty(&cfg).map_err(|e| e.to_string())?;
    fs::write(cfg_path, json).map_err(|e| format!("Falha ao salvar configuração: {e}"))?;
    Ok(())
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

fn normalize_notebook_name(name: &str) -> Result<String, String> {
    let cleaned = name
        .trim()
        .replace('\\', "/")
        .split('/')
        .map(|seg| seg.trim())
        .filter(|seg| !seg.is_empty() && *seg != ".")
        .collect::<Vec<_>>()
        .join("/");

    if cleaned.is_empty() {
        return Err("Nome do notebook não pode ser vazio".into());
    }
    for seg in cleaned.split('/') {
        if seg == ".." || seg.starts_with('.') {
            return Err("Nome de notebook inválido".into());
        }
    }
    Ok(cleaned)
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
pinned: true
createdAt: 2026-12-20T14:00:00.000Z
updatedAt: 2026-12-20T14:00:00.000Z
---

# Bem-vindo ao Casmurrus

> *"Não consultes dicionários. Casmurro não está aqui no sentido que eles lhe dão..."* — Machado de Assis

Seu caderno **Markdown** desktop, leve e *offline-first*, construído com **Tauri v2 + Vue 3 + CodeMirror 6**.

## O que você já pode fazer

- [x] Organizar notas em **Notebooks** e **Sub-notebooks** (pastas reais no disco)
- [x] Fixar notas importantes (**Pin**) no topo da lista
- [x] Marcar notas com **Status** (`Active`, `On Hold`, `Completed`, `Dropped`)
- [x] Categorizar com **Tags** via *frontmatter* YAML
- [x] Buscar tudo instantaneamente com `Ctrl+K`
- [x] Inserir snippets Markdown com `Ctrl+Espaço`
- [x] Alternar entre **Editor**, **Split** e **Preview** (`Ctrl+E`)
- [x] Usar **Mermaid**, **LaTeX (KaTeX)** e checkboxes clicáveis

## Bloco de código com highlight

```ts
export function saudacao(nome: string): string {
  return `Capitu ou não Capitu? Bem-vindo, ${nome}!`
}
```

Suas notas ficam salvas como arquivos `.md` comuns na pasta do workspace — sem *vendor lock-in*.
"#;

    let projeto_note = r#"---
title: Roadmap do MVP
status: onHold
tags: [roadmap, tauri, vue]
pinned: false
createdAt: 2026-12-20T13:30:00.000Z
updatedAt: 2026-12-20T13:50:00.000Z
---

# Roadmap do MVP

Ideias para as próximas iterações do **Casmurrus**:

- [x] Estrutura Tauri v2 + Vue 3 + TypeScript
- [x] Editor CodeMirror 6 com syntax highlighting e modo Vim
- [x] Persistência local em arquivos `.md`
- [x] Diagramas **Mermaid** e fórmulas **LaTeX / KaTeX**
- [x] Workspace customizável, sub-notebooks e notas fixadas
- [ ] Atalhos de formatação (`Ctrl+B`, `Ctrl+I`)
- [ ] Contador de palavras e tempo de leitura
- [ ] Exportar nota para HTML/PDF
"#;

    let estudo_note = r#"---
title: Notas sobre CodeMirror 6
status: completed
tags: [codemirror, markdown, dev]
pinned: false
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

fn read_snapshot(root: &Path, seed_if_empty: bool) -> Result<WorkspaceSnapshot, String> {
    if seed_if_empty {
        ensure_seed_notes(root)?;
    } else {
        fs::create_dir_all(root).map_err(|e| format!("Falha ao criar pasta do workspace: {e}"))?;
    }

    let mut notebooks = Vec::new();
    let mut notes = Vec::new();
    collect_workspace(root, root, &mut notebooks, &mut notes)?;

    notebooks.sort_by_key(|a| a.to_lowercase());
    notes.sort_by(|a, b| b.modified_ms.cmp(&a.modified_ms));

    Ok(WorkspaceSnapshot {
        root: root.to_string_lossy().to_string(),
        notebooks,
        notes,
    })
}

#[tauri::command]
fn load_workspace(app: AppHandle) -> Result<WorkspaceSnapshot, String> {
    let root = active_workspace_dir(&app);
    read_snapshot(&root, true)
}

#[tauri::command]
fn set_workspace_dir(app: AppHandle, path: String) -> Result<WorkspaceSnapshot, String> {
    let trimmed = path.trim();
    if trimmed.is_empty() {
        return Err("Informe um caminho válido".into());
    }
    let root = PathBuf::from(trimmed);
    if !root.is_absolute() {
        return Err("Use um caminho absoluto (ex.: /home/usuario/Notas)".into());
    }
    fs::create_dir_all(&root).map_err(|e| format!("Não foi possível abrir/criar a pasta: {e}"))?;
    save_workspace_config(&app, &root)?;
    read_snapshot(&root, false)
}

#[tauri::command]
fn reset_workspace_dir(app: AppHandle) -> Result<WorkspaceSnapshot, String> {
    if let Some(cfg_path) = config_file_path(&app) {
        if cfg_path.exists() {
            let _ = fs::remove_file(cfg_path);
        }
    }
    let root = default_workspace_dir(&app);
    read_snapshot(&root, true)
}

#[tauri::command]
fn pick_workspace_dir(app: AppHandle) -> Result<Option<String>, String> {
    let current = active_workspace_dir(&app).to_string_lossy().to_string();

    #[cfg(target_os = "android")]
    {
        let _ = current;
        return Err("No Android, as notas ficam salvas automaticamente na pasta interna do app.".into());
    }

    #[cfg(target_os = "windows")]
    {
        let script = format!(
            "Add-Type -AssemblyName System.Windows.Forms; \
             $d = New-Object System.Windows.Forms.FolderBrowserDialog; \
             $d.SelectedPath = '{}'; \
             $d.Description = 'Escolher pasta do Casmurrus'; \
             if ($d.ShowDialog() -eq [System.Windows.Forms.DialogResult]::OK) {{ Write-Output $d.SelectedPath }}",
            current.replace('\'', "''")
        );
        if let Ok(output) = Command::new("powershell")
            .args(["-NoProfile", "-Command", &script])
            .output()
        {
            if output.status.success() {
                let chosen = String::from_utf8_lossy(&output.stdout).trim().to_string();
                return Ok(if chosen.is_empty() { None } else { Some(chosen) });
            }
        }
        return Err("Não foi possível abrir o seletor de pastas do Windows — digite o caminho manualmente.".into());
    }

    #[cfg(all(not(target_os = "windows"), not(target_os = "android")))]
    {
        // Try KDE's native kdialog first
        if let Ok(output) = Command::new("kdialog")
            .args(["--getexistingdirectory", &current, "--title", "Escolher pasta do Casmurrus"])
            .output()
        {
            if output.status.success() {
                let chosen = String::from_utf8_lossy(&output.stdout).trim().to_string();
                return Ok(if chosen.is_empty() { None } else { Some(chosen) });
            }
            return Ok(None);
        }

        // Fallback to zenity
        if let Ok(output) = Command::new("zenity")
            .args([
                "--file-selection",
                "--directory",
                "--title=Escolher pasta do Casmurrus",
                &format!("--filename={current}/"),
            ])
            .output()
        {
            if output.status.success() {
                let chosen = String::from_utf8_lossy(&output.stdout).trim().to_string();
                return Ok(if chosen.is_empty() { None } else { Some(chosen) });
            }
            return Ok(None);
        }

        Err("Nenhum seletor gráfico (kdialog/zenity) disponível — digite o caminho manualmente.".into())
    }
}

#[tauri::command]
fn save_note(app: AppHandle, id: String, content: String) -> Result<u64, String> {
    let root = active_workspace_dir(&app);
    let target = resolve_safe_path(&root, &id)?;
    if let Some(parent) = target.parent() {
        fs::create_dir_all(parent).map_err(|e| format!("Falha ao criar pasta: {e}"))?;
    }
    fs::write(&target, content).map_err(|e| format!("Falha ao salvar nota: {e}"))?;
    let meta = fs::metadata(&target).map_err(|e| e.to_string())?;
    Ok(modified_ms(&meta))
}

#[tauri::command]
fn delete_note(app: AppHandle, id: String) -> Result<(), String> {
    let root = active_workspace_dir(&app);
    let target = resolve_safe_path(&root, &id)?;
    if target.exists() {
        fs::remove_file(&target).map_err(|e| format!("Falha ao excluir nota: {e}"))?;
    }
    Ok(())
}

#[tauri::command]
fn create_notebook(app: AppHandle, name: String) -> Result<String, String> {
    let clean = normalize_notebook_name(&name)?;
    let root = active_workspace_dir(&app);
    let target = resolve_safe_path(&root, &clean)?;
    fs::create_dir_all(&target).map_err(|e| format!("Falha ao criar notebook: {e}"))?;
    Ok(clean)
}

#[tauri::command]
fn rename_notebook(
    app: AppHandle,
    old_name: String,
    new_name: String,
) -> Result<WorkspaceSnapshot, String> {
    let old_clean = normalize_notebook_name(&old_name)?;
    let new_clean = normalize_notebook_name(&new_name)?;
    if old_clean == new_clean {
        return read_snapshot(&active_workspace_dir(&app), false);
    }

    let root = active_workspace_dir(&app);
    let old_path = resolve_safe_path(&root, &old_clean)?;
    let new_path = resolve_safe_path(&root, &new_clean)?;

    if !old_path.exists() {
        return Err("Notebook original não encontrado".into());
    }
    if new_path.exists() {
        return Err("Já existe um notebook com esse nome".into());
    }
    if let Some(parent) = new_path.parent() {
        fs::create_dir_all(parent).map_err(|e| format!("Falha ao criar pasta pai: {e}"))?;
    }
    fs::rename(&old_path, &new_path).map_err(|e| format!("Falha ao renomear notebook: {e}"))?;

    read_snapshot(&root, false)
}

#[tauri::command]
fn delete_notebook(app: AppHandle, name: String) -> Result<WorkspaceSnapshot, String> {
    let clean = normalize_notebook_name(&name)?;
    let root = active_workspace_dir(&app);
    let target = resolve_safe_path(&root, &clean)?;

    if target.exists() {
        fs::remove_dir_all(&target).map_err(|e| format!("Falha ao excluir notebook: {e}"))?;
    }

    read_snapshot(&root, false)
}

#[tauri::command]
fn move_note(app: AppHandle, old_id: String, new_notebook: String) -> Result<NoteFile, String> {
    let root = active_workspace_dir(&app);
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
        let clean_nb = normalize_notebook_name(nb_trimmed)?;
        resolve_safe_path(&root, &clean_nb)?
    };
    fs::create_dir_all(&new_dir).map_err(|e| e.to_string())?;

    let new_path = new_dir.join(file_name);
    if new_path != old_path {
        fs::rename(&old_path, &new_path).map_err(|e| format!("Falha ao mover nota: {e}"))?;
    }

    let rel = new_path.strip_prefix(&root).map_err(|e| e.to_string())?;
    let id = normalize_rel_path(rel);
    let notebook = rel
        .parent()
        .map(normalize_rel_path)
        .unwrap_or_default();
    let slug = new_path
        .file_stem()
        .and_then(|s| s.to_str())
        .unwrap_or("nota")
        .to_string();
    let content = fs::read_to_string(&new_path).unwrap_or_default();
    let meta = fs::metadata(&new_path).map_err(|e| e.to_string())?;

    Ok(NoteFile {
        id,
        notebook,
        slug,
        content,
        modified_ms: modified_ms(&meta),
    })
}

fn decode_base64(input: &str) -> Result<Vec<u8>, String> {
    fn val(b: u8) -> Option<u8> {
        match b {
            b'A'..=b'Z' => Some(b - b'A'),
            b'a'..=b'z' => Some(b - b'a' + 26),
            b'0'..=b'9' => Some(b - b'0' + 52),
            b'+' => Some(62),
            b'/' => Some(63),
            _ => None,
        }
    }
    let clean: Vec<u8> = input
        .bytes()
        .filter(|b| !b.is_ascii_whitespace())
        .collect();
    if clean.len() % 4 != 0 {
        return Err("Base64 inválido".into());
    }
    let mut out = Vec::with_capacity((clean.len() / 4) * 3);
    for chunk in clean.chunks(4) {
        let a = val(chunk[0]).ok_or("Base64 inválido")?;
        let b = val(chunk[1]).ok_or("Base64 inválido")?;
        out.push((a << 2) | (b >> 4));
        if chunk[2] != b'=' {
            let c = val(chunk[2]).ok_or("Base64 inválido")?;
            out.push((b << 4) | (c >> 2));
            if chunk[3] != b'=' {
                let d = val(chunk[3]).ok_or("Base64 inválido")?;
                out.push((c << 6) | d);
            }
        }
    }
    Ok(out)
}

fn encode_base64(bytes: &[u8]) -> String {
    const TABLE: &[u8; 64] = b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    let mut out = String::with_capacity(bytes.len().div_ceil(3) * 4);
    for chunk in bytes.chunks(3) {
        let b0 = chunk[0] as u32;
        let b1 = if chunk.len() > 1 { chunk[1] as u32 } else { 0 };
        let b2 = if chunk.len() > 2 { chunk[2] as u32 } else { 0 };
        let n = (b0 << 16) | (b1 << 8) | b2;
        out.push(TABLE[((n >> 18) & 0x3f) as usize] as char);
        out.push(TABLE[((n >> 12) & 0x3f) as usize] as char);
        out.push(if chunk.len() > 1 {
            TABLE[((n >> 6) & 0x3f) as usize] as char
        } else {
            '='
        });
        out.push(if chunk.len() > 2 {
            TABLE[(n & 0x3f) as usize] as char
        } else {
            '='
        });
    }
    out
}

#[tauri::command]
fn save_image_asset(
    app: AppHandle,
    data_base64: String,
    ext: String,
) -> Result<String, String> {
    let safe_ext = match ext.trim().trim_start_matches('.').to_ascii_lowercase().as_str() {
        "png" | "jpg" | "jpeg" | "gif" | "webp" | "svg" => {
            ext.trim().trim_start_matches('.').to_ascii_lowercase()
        }
        _ => "png".to_string(),
    };
    let bytes = decode_base64(&data_base64)?;
    let root = active_workspace_dir(&app);
    let assets_dir = root.join("assets");
    fs::create_dir_all(&assets_dir)
        .map_err(|e| format!("Falha ao criar pasta assets: {e}"))?;

    let now_ns = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_nanos())
        .unwrap_or(0);
    let file_name = format!("img-{now_ns}.{safe_ext}");
    let target = assets_dir.join(&file_name);
    fs::write(&target, &bytes).map_err(|e| format!("Falha ao salvar imagem: {e}"))?;
    Ok(format!("assets/{file_name}"))
}

#[tauri::command]
fn read_image_asset(app: AppHandle, rel_path: String) -> Result<String, String> {
    let cleaned = rel_path.trim().trim_start_matches("./");
    let root = active_workspace_dir(&app);
    let target = resolve_safe_path(&root, cleaned)?;
    let bytes = fs::read(&target).map_err(|e| format!("Imagem não encontrada: {e}"))?;
    let mime = match target
        .extension()
        .and_then(|e| e.to_str())
        .map(|s| s.to_ascii_lowercase())
        .as_deref()
    {
        Some("jpg") | Some("jpeg") => "image/jpeg",
        Some("gif") => "image/gif",
        Some("webp") => "image/webp",
        Some("svg") => "image/svg+xml",
        _ => "image/png",
    };
    let b64 = encode_base64(&bytes);
    Ok(format!("data:{mime};base64,{b64}"))
}

#[tauri::command]
fn list_system_fonts() -> Vec<String> {
    #[cfg(not(target_os = "android"))]
    {
        if let Ok(output) = Command::new("fc-list").args([":", "family"]).output() {
            if output.status.success() {
                let text = String::from_utf8_lossy(&output.stdout);
                let mut set = std::collections::BTreeSet::new();
                for line in text.lines() {
                    for part in line.split(',') {
                        let name = part.trim();
                        if !name.is_empty() {
                            set.insert(name.to_string());
                        }
                    }
                }
                return set.into_iter().collect();
            }
        }
    }
    Vec::new()
}

#[cfg(not(target_os = "android"))]
#[tauri::command]
fn set_zoom(window: tauri::WebviewWindow, factor: f64) -> Result<(), String> {
    let clamped = factor.clamp(0.8, 1.5);
    window
        .set_zoom(clamped)
        .map_err(|e| format!("Falha ao aplicar zoom: {e}"))
}

#[cfg(target_os = "android")]
#[tauri::command]
fn set_zoom(_factor: f64) -> Result<(), String> {
    Ok(())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let builder = tauri::Builder::default();
    #[cfg(not(any(target_os = "android", target_os = "ios")))]
    let builder = builder
        .plugin(tauri_plugin_updater::Builder::new().build())
        .plugin(tauri_plugin_process::init());

    builder
        .invoke_handler(tauri::generate_handler![
            load_workspace,
            set_workspace_dir,
            reset_workspace_dir,
            pick_workspace_dir,
            list_system_fonts,
            set_zoom,
            save_image_asset,
            read_image_asset,
            save_note,
            delete_note,
            create_notebook,
            rename_notebook,
            delete_notebook,
            move_note
        ])
        .run(tauri::generate_context!())
        .expect("erro ao executar o Casmurrus");
}
