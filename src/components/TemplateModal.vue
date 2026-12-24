<script setup lang="ts">
import { X } from 'lucide-vue-next'
import { NOTE_TEMPLATES, type NoteTemplate } from '../lib/templates'

defineProps<{
  open: boolean
}>()

const emit = defineEmits<{
  (e: 'close'): void
  (e: 'select', template: NoteTemplate): void
}>()
</script>

<template>
  <Teleport to="body">
    <div v-if="open" class="settings-backdrop" @mousedown.self="emit('close')">
      <div
        class="template-modal"
        role="dialog"
        aria-modal="true"
        aria-label="Novo a partir de template"
      >
        <header class="settings-header">
          <div>
            <h2>Templates</h2>
            <p class="settings-subtitle">Escolha um ponto de partida para a nova nota.</p>
          </div>
          <button class="icon-btn" title="Fechar (Esc)" @click="emit('close')">
            <X :size="18" />
          </button>
        </header>

        <div class="template-grid">
          <button
            v-for="tpl in NOTE_TEMPLATES"
            :key="tpl.id"
            type="button"
            class="template-card"
            @click="emit('select', tpl)"
          >
            <span class="template-card-title">{{ tpl.name }}</span>
            <span class="template-card-desc">{{ tpl.description }}</span>
            <div v-if="tpl.tags.length > 0" class="template-card-tags">
              <span v-for="tag in tpl.tags" :key="tag" class="meta-tag">#{{ tag }}</span>
            </div>
          </button>
        </div>
      </div>
    </div>
  </Teleport>
</template>
