<script setup lang="ts">
import { ref, watch } from 'vue'
import { Check, Columns2, Download, Eye, Folder, FolderOpen, Keyboard, Minus, PenLine, Plus, RefreshCw, RotateCcw, Tag, Terminal, Trash2, X } from 'lucide-vue-next'
import type { EditorMode, FontMode, StatusDefinition, ThemeMode } from '../types'
import { FONT_OPTIONS, THEME_OPTIONS } from '../store/useNotes'
import { isFsAccessSupported, isTauri } from '../lib/storage'

const props = defineProps<{
  open: boolean
  isMobile?: boolean
  theme: ThemeMode
  fontFamily: FontMode
  customFont: string
  systemFonts: string[]
  fontSize: number
  zoom: number
  editorMode: EditorMode
  vimMode: boolean
  useStatuses: boolean
  statusOptions: StatusDefinition[]
  workspaceRoot: string
  workspaceError?: string | null
}>()

const emit = defineEmits<{
  (e: 'close'): void
  (e: 'set-theme', theme: ThemeMode): void
  (e: 'set-font', font: FontMode): void
  (e: 'set-custom-font', name: string): void
  (e: 'set-font-size', size: number): void
  (e: 'set-zoom', pct: number): void
  (e: 'set-mode', mode: EditorMode): void
  (e: 'set-vim', enabled: boolean): void
  (e: 'set-use-statuses', enabled: boolean): void
  (e: 'add-status', label: string, color: string): void
  (e: 'update-status', value: string, patch: { label?: string; color?: string }): void
  (e: 'remove-status', value: string): void
  (e: 'reset-statuses'): void
  (e: 'set-workspace', path: string): void
  (e: 'pick-workspace'): void
  (e: 'reset-workspace'): void
}>()

const pathDraft = ref(props.workspaceRoot)
const customFontDraft = ref(props.customFont)
const newStatusLabel = ref('')
const newStatusColor = ref('#C49A6C')
const desktopMode = isTauri()
const webFsSupported = !desktopMode && isFsAccessSupported()

const updateStatus = ref<'idle' | 'checking' | 'uptodate' | 'available' | 'downloading' | 'error'>('idle')
const updateVersion = ref('')
const updateMessage = ref('')
let pendingUpdate: { downloadAndInstall: () => Promise<void> } | null = null

const checkForUpdates = async () => {
  if (!desktopMode) return
  updateStatus.value = 'checking'
  updateMessage.value = ''
  try {
    const { check } = await import('@tauri-apps/plugin-updater')
    const update = await check()
    if (update) {
      pendingUpdate = update
      updateVersion.value = update.version
      updateStatus.value = 'available'
    } else {
      pendingUpdate = null
      updateStatus.value = 'uptodate'
    }
  } catch (err) {
    updateStatus.value = 'error'
    updateMessage.value =
      err instanceof Error ? err.message : 'Não foi possível verificar atualizações.'
  }
}

const installUpdate = async () => {
  if (!pendingUpdate) return
  updateStatus.value = 'downloading'
  updateMessage.value = ''
  try {
    await pendingUpdate.downloadAndInstall()
    const { relaunch } = await import('@tauri-apps/plugin-process')
    await relaunch()
  } catch (err) {
    updateStatus.value = 'error'
    updateMessage.value =
      err instanceof Error ? err.message : 'Falha ao instalar atualização.'
  }
}

const applyCustomFont = () => {
  emit('set-custom-font', customFontDraft.value)
}

const clearCustomFont = () => {
  customFontDraft.value = ''
  emit('set-custom-font', '')
}

const submitNewStatus = () => {
  if (!newStatusLabel.value.trim()) return
  emit('add-status', newStatusLabel.value, newStatusColor.value)
  newStatusLabel.value = ''
}

watch(
  () => [props.open, props.workspaceRoot, props.customFont],
  () => {
    pathDraft.value = props.workspaceRoot
    customFontDraft.value = props.customFont
  }
)

const applyPath = () => {
  const trimmed = pathDraft.value.trim()
  if (trimmed) {
    emit('set-workspace', trimmed)
  }
}

const themePreviews: Record<
  ThemeMode,
  { bg: string; sidebar: string; text: string; accent: string; desc: string; serif?: boolean }
> = {
  light: {
    bg: '#FAF8F4',
    sidebar: '#F1ECE4',
    text: '#2A2622',
    accent: '#6E3B3B',
    desc: 'Papel quente & tinta bordô',
    serif: true,
  },
  dark: {
    bg: '#1C1A18',
    sidebar: '#161412',
    text: '#E6E0D6',
    accent: '#C49A6C',
    desc: 'Grafite quente & latão suave',
    serif: true,
  },
  nord: {
    bg: '#2E3440',
    sidebar: '#272C36',
    text: '#ECEFF4',
    accent: '#88C0D0',
    desc: 'Tons árticos em azul e cinza',
  },
  'tokyo-night': {
    bg: '#1A1B26',
    sidebar: '#16161E',
    text: '#C0CAF5',
    accent: '#7AA2F7',
    desc: 'Índigo noturno clássico',
  },
  gruvbox: {
    bg: '#282828',
    sidebar: '#1D2021',
    text: '#EBDBB2',
    accent: '#D79921',
    desc: 'Retro quente em âmbar e terra',
    serif: true,
  },
  darcula: {
    bg: '#282A36',
    sidebar: '#21222C',
    text: '#F8F8F2',
    accent: '#BD93F9',
    desc: 'Clássico escuro com destaque lilás',
  },
}

const shortcuts = [
  { keys: 'Ctrl + K', label: 'Busca rápida e comandos' },
  { keys: 'Ctrl + F', label: 'Buscar e substituir na nota' },
  { keys: 'Ctrl + N', label: 'Criar nova nota' },
  { keys: 'Ctrl + Espaço', label: 'Inserir snippet Markdown (tabela, título, etc.)' },
  { keys: 'Ctrl + B / I', label: 'Negrito / Itálico no editor' },
  { keys: 'Ctrl + Shift + S', label: 'Texto riscado (~~texto~~)' },
  { keys: 'Ctrl + Shift + C', label: 'Código inline (`código`)' },
  { keys: 'Ctrl + L', label: 'Inserir link Markdown' },
  { keys: 'Ctrl + E', label: 'Alternar Editor / Split / Preview' },
  { keys: 'Ctrl + \\', label: 'Mostrar / ocultar menu lateral' },
  { keys: 'Ctrl + Shift + F', label: 'Ativar / sair do Modo Foco' },
  { keys: 'Ctrl + 1 / 2 / 3', label: 'Focar Sidebar / Lista / Editor' },
  { keys: 'Alt + J / K', label: 'Próxima / nota anterior' },
  { keys: 'Delete', label: 'Excluir nota ativa (fora do editor)' },
  { keys: 'Ctrl + + / − / 0', label: 'Zoom da tela (aumentar / diminuir / 100%)' },
  { keys: 'Ctrl + ,', label: 'Abrir configurações' },
]
</script>

<template>
  <Teleport to="body">
    <div v-if="open" class="settings-backdrop" @mousedown.self="emit('close')">
      <div class="settings-modal" role="dialog" aria-modal="true" aria-label="Configurações">
        <header class="settings-header">
          <div>
            <h2>Configurações</h2>
            <p class="settings-subtitle">Personalize a aparência e o fluxo do Casmurrus.</p>
          </div>
          <button class="icon-btn" title="Fechar (Esc)" @click="emit('close')">
            <X :size="18" />
          </button>
        </header>

        <div class="settings-body">
          <section class="settings-section">
            <h3>Tema</h3>
            <div class="theme-grid">
              <button
                v-for="opt in THEME_OPTIONS"
                :key="opt.value"
                class="theme-card"
                :class="{ active: theme === opt.value }"
                @click="emit('set-theme', opt.value)"
              >
                <div
                  class="theme-preview"
                  :style="{ backgroundColor: themePreviews[opt.value].bg }"
                >
                  <div
                    class="theme-preview-side"
                    :style="{ backgroundColor: themePreviews[opt.value].sidebar }"
                  >
                    <span
                      class="theme-preview-pill"
                      :style="{ backgroundColor: themePreviews[opt.value].accent }"
                    ></span>
                    <span class="theme-preview-line"></span>
                    <span class="theme-preview-line short"></span>
                  </div>
                  <div class="theme-preview-main">
                    <span
                      class="theme-preview-aa"
                      :style="{
                        color: themePreviews[opt.value].text,
                        fontFamily: themePreviews[opt.value].serif
                          ? 'Newsreader, Georgia, Palatino, serif'
                          : 'JetBrains Mono, monospace',
                      }"
                    >
                      Aa
                    </span>
                    <span
                      class="theme-preview-bar"
                      :style="{ backgroundColor: themePreviews[opt.value].accent }"
                    ></span>
                  </div>
                  <span v-if="theme === opt.value" class="theme-check">
                    <Check :size="12" />
                  </span>
                </div>

                <div class="theme-card-info">
                  <span class="theme-card-name">{{ opt.label }}</span>
                  <span class="theme-card-desc">{{ themePreviews[opt.value].desc }}</span>
                </div>
              </button>
            </div>
          </section>

          <section v-if="!isMobile" class="settings-section">
            <h3>Tipografia &amp; Zoom</h3>
            <div class="font-chips">
              <button
                v-for="f in FONT_OPTIONS"
                :key="f.value"
                type="button"
                class="font-chip"
                :class="{ active: !customFont && fontFamily === f.value }"
                :style="{ fontFamily: f.css }"
                @click="emit('set-font', f.value)"
              >
                {{ f.label }}
              </button>
            </div>

            <form class="font-custom-row" @submit.prevent="applyCustomFont">
              <label class="typo-label" for="custom-font-input">Selecione a fonte</label>
              <div class="font-custom-input-wrap">
                <input
                  id="custom-font-input"
                  v-model="customFontDraft"
                  type="text"
                  list="casmurrus-system-fonts"
                  class="status-label-input"
                  placeholder="Ex.: IBM Plex Serif, Fira Code..."
                  @change="applyCustomFont"
                />
                <datalist id="casmurrus-system-fonts">
                  <option v-for="sf in systemFonts" :key="sf" :value="sf" />
                </datalist>
                <button
                  v-if="customFont || customFontDraft"
                  type="button"
                  class="icon-btn-xs"
                  title="Limpar fonte personalizada"
                  @click="clearCustomFont"
                >
                  <X :size="13" />
                </button>
              </div>
            </form>

            <div class="typo-controls-row">
              <div class="typo-control">
                <span class="typo-label">Tamanho do texto</span>
                <div class="stepper">
                  <button
                    type="button"
                    class="stepper-btn"
                    :disabled="fontSize <= 12"
                    title="Diminuir fonte"
                    @click="emit('set-font-size', fontSize - 1)"
                  >
                    <Minus :size="13" />
                  </button>
                  <span class="stepper-value">{{ fontSize }}px</span>
                  <button
                    type="button"
                    class="stepper-btn"
                    :disabled="fontSize >= 28"
                    title="Aumentar fonte"
                    @click="emit('set-font-size', fontSize + 1)"
                  >
                    <Plus :size="13" />
                  </button>
                </div>
              </div>

              <div class="typo-control">
                <span class="typo-label">Zoom da tela</span>
                <div class="stepper">
                  <button
                    type="button"
                    class="stepper-btn"
                    :disabled="zoom <= 80"
                    title="Reduzir zoom (Ctrl+-)"
                    @click="emit('set-zoom', zoom - 10)"
                  >
                    <Minus :size="13" />
                  </button>
                  <button
                    type="button"
                    class="stepper-value reset"
                    title="Voltar para 100% (Ctrl+0)"
                    @click="emit('set-zoom', 100)"
                  >
                    {{ zoom }}%
                  </button>
                  <button
                    type="button"
                    class="stepper-btn"
                    :disabled="zoom >= 150"
                    title="Aumentar zoom (Ctrl++)"
                    @click="emit('set-zoom', zoom + 10)"
                  >
                    <Plus :size="13" />
                  </button>
                </div>
              </div>
            </div>
          </section>

          <section v-if="!isMobile" class="settings-section">
            <h3>Modo de visualização</h3>
            <div class="settings-mode-row">
              <button
                class="settings-mode-btn"
                :class="{ active: editorMode === 'edit' }"
                @click="emit('set-mode', 'edit')"
              >
                <PenLine :size="15" />
                <span>Editor</span>
              </button>
              <button
                class="settings-mode-btn"
                :class="{ active: editorMode === 'split' }"
                @click="emit('set-mode', 'split')"
              >
                <Columns2 :size="15" />
                <span>Dividido</span>
              </button>
              <button
                class="settings-mode-btn"
                :class="{ active: editorMode === 'preview' }"
                @click="emit('set-mode', 'preview')"
              >
                <Eye :size="15" />
                <span>Preview</span>
              </button>
            </div>
          </section>

          <section v-if="!isMobile" class="settings-section">
            <h3>Editor</h3>
            <div class="settings-toggle-row">
              <div class="settings-toggle-info">
                <span class="settings-toggle-title">
                  <Terminal :size="14" style="vertical-align: -2px; margin-right: 6px" />
                  Modo Vim
                </span>
                <span class="settings-toggle-desc">
                  Habilita navegação e edição estilo Vim dentro do editor (<code>hjkl</code>, <code>i</code>, <code>v</code>, <code>/</code>, <code>:</code>).
                </span>
              </div>
              <button
                type="button"
                role="switch"
                :aria-checked="vimMode"
                class="toggle-switch"
                :class="{ on: vimMode }"
                @click="emit('set-vim', !vimMode)"
              >
                <span class="toggle-thumb"></span>
              </button>
            </div>
          </section>

          <section class="settings-section">
            <h3>Status das notas</h3>
            <div class="settings-toggle-row">
              <div class="settings-toggle-info">
                <span class="settings-toggle-title">
                  <Tag :size="14" style="vertical-align: -2px; margin-right: 6px" />
                  Usar status nas notas
                </span>
                <span class="settings-toggle-desc">
                  Desligado por padrão para um visual mais limpo. Se ativar, seus dados de status existentes continuam intactos.
                </span>
              </div>
              <button
                type="button"
                role="switch"
                :aria-checked="useStatuses"
                class="toggle-switch"
                :class="{ on: useStatuses }"
                @click="emit('set-use-statuses', !useStatuses)"
              >
                <span class="toggle-thumb"></span>
              </button>
            </div>

            <div v-if="useStatuses" class="status-editor-box">
              <div
                v-for="st in statusOptions"
                :key="st.value"
                class="status-editor-row"
              >
                <input
                  type="color"
                  class="status-color-picker"
                  :value="st.color"
                  title="Escolher cor"
                  @input="
                    emit('update-status', st.value, {
                      color: ($event.target as HTMLInputElement).value,
                    })
                  "
                />
                <input
                  type="text"
                  class="status-label-input"
                  :value="st.label"
                  @change="
                    emit('update-status', st.value, {
                      label: ($event.target as HTMLInputElement).value,
                    })
                  "
                />
                <button
                  v-if="st.value !== 'none'"
                  type="button"
                  class="icon-btn-xs danger"
                  title="Remover status"
                  @click="emit('remove-status', st.value)"
                >
                  <Trash2 :size="13" />
                </button>
              </div>

              <form class="status-add-form" @submit.prevent="submitNewStatus">
                <input
                  v-model="newStatusColor"
                  type="color"
                  class="status-color-picker"
                  title="Cor do novo status"
                />
                <input
                  v-model="newStatusLabel"
                  type="text"
                  class="status-label-input"
                  placeholder="Novo status (ex.: Revisão)..."
                />
                <button type="submit" class="btn-ghost-sm primary">
                  <Plus :size="13" />
                  Adicionar
                </button>
              </form>

              <button
                type="button"
                class="btn-ghost-sm status-reset-btn"
                @click="emit('reset-statuses')"
              >
                <RotateCcw :size="12" />
                Restaurar padrão
              </button>
            </div>
          </section>

          <section v-if="!isMobile" class="settings-section">
            <h3>Workspace local</h3>
            <form v-if="desktopMode" class="settings-workspace-form" @submit.prevent="applyPath">
              <div class="settings-path-row">
                <Folder :size="15" class="settings-path-icon" />
                <input
                  v-model="pathDraft"
                  type="text"
                  class="settings-path-input"
                  placeholder="/home/usuario/Documentos/Casmurrus"
                />
              </div>
              <div class="settings-workspace-actions">
                <button
                  type="button"
                  class="btn-ghost-sm"
                  @click="emit('pick-workspace')"
                >
                  <FolderOpen :size="14" />
                  Escolher pasta…
                </button>
                <button type="submit" class="btn-ghost-sm primary">
                  Aplicar
                </button>
                <button
                  type="button"
                  class="btn-ghost-sm"
                  title="Voltar para ~/Documentos/Casmurrus"
                  @click="emit('reset-workspace')"
                >
                  <RotateCcw :size="13" />
                  Padrão
                </button>
              </div>
              <p v-if="workspaceError" class="settings-error">{{ workspaceError }}</p>
            </form>
            <div v-else-if="webFsSupported" class="settings-workspace-form">
              <div class="settings-path">
                <Folder :size="15" class="settings-path-icon" />
                <code>{{ workspaceRoot || 'localStorage (modo navegador)' }}</code>
              </div>
              <div class="settings-workspace-actions">
                <button
                  type="button"
                  class="btn-ghost-sm primary"
                  @click="emit('pick-workspace')"
                >
                  <FolderOpen :size="14" />
                  Escolher pasta do PC…
                </button>
                <button
                  v-if="workspaceRoot"
                  type="button"
                  class="btn-ghost-sm"
                  title="Voltar para o modo navegador (localStorage)"
                  @click="emit('reset-workspace')"
                >
                  <RotateCcw :size="13" />
                  Desconectar
                </button>
              </div>
              <p v-if="workspaceError" class="settings-error">{{ workspaceError }}</p>
            </div>
            <div v-else class="settings-path">
              <Folder :size="15" class="settings-path-icon" />
              <code>{{ workspaceRoot || 'localStorage (modo navegador)' }}</code>
            </div>
          </section>

          <section v-if="desktopMode && !isMobile" class="settings-section">
            <h3>Atualizações</h3>
            <div class="settings-toggle-row">
              <div class="settings-toggle-info">
                <span class="settings-toggle-title">
                  <template v-if="updateStatus === 'available'">
                    Nova versão disponível: v{{ updateVersion }}
                  </template>
                  <template v-else-if="updateStatus === 'uptodate'">
                    Você já está na versão mais recente.
                  </template>
                  <template v-else-if="updateStatus === 'downloading'">
                    Baixando e instalando v{{ updateVersion }}...
                  </template>
                  <template v-else-if="updateStatus === 'checking'">
                    Verificando atualizações...
                  </template>
                  <template v-else>
                    Verificar novas versões
                  </template>
                </span>
                <span v-if="updateStatus === 'error'" class="settings-error">
                  {{ updateMessage }}
                </span>
              </div>

              <button
                v-if="updateStatus === 'available'"
                type="button"
                class="btn-ghost-sm primary"
                @click="installUpdate"
              >
                <Download :size="13" />
                Atualizar
              </button>
              <button
                v-else
                type="button"
                class="btn-ghost-sm"
                :disabled="updateStatus === 'checking' || updateStatus === 'downloading'"
                @click="checkForUpdates"
              >
                <RefreshCw :size="13" />
                Verificar
              </button>
            </div>
          </section>

          <section v-if="!isMobile" class="settings-section">
            <h3>
              <Keyboard :size="14" style="vertical-align: -2px; margin-right: 6px" />
              Atalhos
            </h3>
            <div class="shortcut-list">
              <div v-for="sc in shortcuts" :key="sc.keys" class="shortcut-row">
                <span>{{ sc.label }}</span>
                <kbd class="kbd">{{ sc.keys }}</kbd>
              </div>
            </div>
          </section>
        </div>
      </div>
    </div>
  </Teleport>
</template>
