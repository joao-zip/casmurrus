<script setup lang="ts">
import { ref, watch } from 'vue'
import { Check, Columns2, Eye, Folder, FolderOpen, Keyboard, PenLine, RotateCcw, Terminal, X } from 'lucide-vue-next'
import type { EditorMode, ThemeMode } from '../types'
import { THEME_OPTIONS } from '../store/useNotes'
import { isTauri } from '../lib/storage'

const props = defineProps<{
  open: boolean
  theme: ThemeMode
  editorMode: EditorMode
  vimMode: boolean
  workspaceRoot: string
  workspaceError?: string | null
}>()

const emit = defineEmits<{
  (e: 'close'): void
  (e: 'set-theme', theme: ThemeMode): void
  (e: 'set-mode', mode: EditorMode): void
  (e: 'set-vim', enabled: boolean): void
  (e: 'set-workspace', path: string): void
  (e: 'pick-workspace'): void
  (e: 'reset-workspace'): void
}>()

const pathDraft = ref(props.workspaceRoot)
const desktopMode = isTauri()

watch(
  () => [props.open, props.workspaceRoot],
  () => {
    pathDraft.value = props.workspaceRoot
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
  dark: {
    bg: '#1d1f26',
    sidebar: '#14151a',
    text: '#eceef2',
    accent: '#d9a962',
    desc: 'Grafite suave com destaque âmbar',
  },
  light: {
    bg: '#fbfaf7',
    sidebar: '#efede7',
    text: '#1f2128',
    accent: '#a66c18',
    desc: 'Claro e limpo com tom quente',
  },
  nord: {
    bg: '#2e3440',
    sidebar: '#272c36',
    text: '#eceff4',
    accent: '#88c0d0',
    desc: 'Tons árticos em azul e cinza',
  },
  'tokyo-night': {
    bg: '#1a1b26',
    sidebar: '#16161e',
    text: '#c0caf5',
    accent: '#7aa2f7',
    desc: 'Índigo noturno com azul suave',
  },
  pergaminho: {
    bg: '#f4ead4',
    sidebar: '#e5d8bc',
    text: '#2c2015',
    accent: '#8c3b2b',
    desc: 'Papel antigo com fonte serifada',
    serif: true,
  },
}

const shortcuts = [
  { keys: 'Ctrl + K', label: 'Busca rápida e comandos' },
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
                          ? 'Georgia, Palatino, serif'
                          : 'inherit',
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

          <section class="settings-section">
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

          <section class="settings-section">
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
            <div v-else class="settings-path">
              <Folder :size="15" class="settings-path-icon" />
              <code>{{ workspaceRoot || 'localStorage (modo navegador)' }}</code>
            </div>
          </section>

          <section class="settings-section">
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
