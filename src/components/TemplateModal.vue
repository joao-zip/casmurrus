<script setup lang="ts">
import { ref, watch } from 'vue'
import { ArrowLeft, Pencil, Plus, RotateCcw, Trash2, X } from 'lucide-vue-next'
import type { NoteTemplate } from '../lib/templates'

const editingSubtitle =
  'Use {{data}} no título ou corpo para inserir a data de hoje.'

const props = defineProps<{
  open: boolean
  templates: NoteTemplate[]
}>()

const emit = defineEmits<{
  (e: 'close'): void
  (e: 'select', template: NoteTemplate): void
  (e: 'save', template: NoteTemplate): void
  (e: 'remove', id: string): void
  (e: 'reset'): void
}>()

const editing = ref(false)
const draftId = ref('')
const draftName = ref('')
const draftDesc = ref('')
const draftTags = ref('')
const draftTitle = ref('')
const draftBody = ref('')

watch(
  () => props.open,
  (isOpen) => {
    if (!isOpen) {
      editing.value = false
    }
  }
)

const startCreate = () => {
  draftId.value = `tpl-${Date.now().toString(36)}`
  draftName.value = ''
  draftDesc.value = ''
  draftTags.value = ''
  draftTitle.value = 'Nova nota'
  draftBody.value = '# Nova nota\n\n'
  editing.value = true
}

const startEdit = (tpl: NoteTemplate) => {
  draftId.value = tpl.id
  draftName.value = tpl.name
  draftDesc.value = tpl.description
  draftTags.value = tpl.tags.join(', ')
  draftTitle.value = tpl.titleTemplate
  draftBody.value = tpl.bodyTemplate
  editing.value = true
}

const cancelEdit = () => {
  editing.value = false
}

const submitForm = () => {
  const name = draftName.value.trim()
  if (!name) return
  const tags = draftTags.value
    .split(',')
    .map((t) => t.trim().replace(/^#/, ''))
    .filter(Boolean)
  emit('save', {
    id: draftId.value || `tpl-${Date.now().toString(36)}`,
    name,
    description: draftDesc.value.trim(),
    tags,
    titleTemplate: draftTitle.value.trim() || name,
    bodyTemplate: draftBody.value,
  })
  editing.value = false
}
</script>

<template>
  <Teleport to="body">
    <div v-if="open" class="settings-backdrop" @mousedown.self="emit('close')">
      <div
        class="template-modal"
        role="dialog"
        aria-modal="true"
        aria-label="Templates de nota"
      >
        <header class="settings-header">
          <div class="template-header-left">
            <button
              v-if="editing"
              type="button"
              class="icon-btn"
              title="Voltar para templates"
              @click="cancelEdit"
            >
              <ArrowLeft :size="16" />
            </button>
            <div>
              <h2>{{ editing ? 'Editar template' : 'Templates' }}</h2>
              <p class="settings-subtitle">
                {{
                  editing
                    ? editingSubtitle
                    : 'Escolha um modelo ou crie os seus próprios.'
                }}
              </p>
            </div>
          </div>
          <button class="icon-btn" title="Fechar (Esc)" @click="emit('close')">
            <X :size="18" />
          </button>
        </header>

        <template v-if="!editing">
          <div v-if="templates.length === 0" class="template-empty">
            Nenhum template salvo. Crie um novo ou restaure o padrão.
          </div>
          <div v-else class="template-grid">
            <div v-for="tpl in templates" :key="tpl.id" class="template-card">
              <button
                type="button"
                class="template-card-main"
                @click="emit('select', tpl)"
              >
                <span class="template-card-title">{{ tpl.name }}</span>
                <span v-if="tpl.description" class="template-card-desc">
                  {{ tpl.description }}
                </span>
                <div v-if="tpl.tags.length > 0" class="template-card-tags">
                  <span v-for="tag in tpl.tags" :key="tag" class="meta-tag">
                    #{{ tag }}
                  </span>
                </div>
              </button>
              <div class="template-card-actions">
                <button
                  type="button"
                  class="icon-btn-xs"
                  title="Editar template"
                  @click.stop="startEdit(tpl)"
                >
                  <Pencil :size="12" />
                </button>
                <button
                  type="button"
                  class="icon-btn-xs danger"
                  title="Excluir template"
                  @click.stop="emit('remove', tpl.id)"
                >
                  <Trash2 :size="12" />
                </button>
              </div>
            </div>
          </div>

          <footer class="template-footer">
            <button type="button" class="btn-ghost-sm" @click="emit('reset')">
              <RotateCcw :size="13" />
              Restaurar padrão
            </button>
            <button type="button" class="btn-ghost-sm primary" @click="startCreate">
              <Plus :size="13" />
              Novo template
            </button>
          </footer>
        </template>

        <form v-else class="template-form" @submit.prevent="submitForm">
          <div class="template-form-row">
            <label class="typo-label" for="tpl-name">Nome</label>
            <input
              id="tpl-name"
              v-model="draftName"
              type="text"
              class="status-label-input"
              placeholder="Ex.: Resumo semanal"
              required
            />
          </div>

          <div class="template-form-row">
            <label class="typo-label" for="tpl-desc">Descrição (opcional)</label>
            <input
              id="tpl-desc"
              v-model="draftDesc"
              type="text"
              class="status-label-input"
              placeholder="Resumo curto do modelo"
            />
          </div>

          <div class="template-form-grid">
            <div class="template-form-row">
              <label class="typo-label" for="tpl-title">Título padrão</label>
              <input
                id="tpl-title"
                v-model="draftTitle"
                type="text"
                class="status-label-input"
                placeholder="Ex.: Semana — {{data}}"
              />
            </div>

            <div class="template-form-row">
              <label class="typo-label" for="tpl-tags">Tags (vírgula)</label>
              <input
                id="tpl-tags"
                v-model="draftTags"
                type="text"
                class="status-label-input"
                placeholder="Ex.: semana, planejamento"
              />
            </div>
          </div>

          <div class="template-form-row">
            <label class="typo-label" for="tpl-body">Conteúdo Markdown</label>
            <textarea
              id="tpl-body"
              v-model="draftBody"
              class="template-textarea"
              rows="7"
              placeholder="# Título&#10;&#10;Comece aqui..."
            ></textarea>
          </div>

          <footer class="template-footer">
            <button type="button" class="btn-ghost-sm" @click="cancelEdit">
              Cancelar
            </button>
            <button type="submit" class="btn-ghost-sm primary">
              Salvar template
            </button>
          </footer>
        </form>
      </div>
    </div>
  </Teleport>
</template>
