<script setup lang="ts">
import { AlertTriangle } from 'lucide-vue-next'

defineProps<{
  open: boolean
  title: string
  message: string
  confirmLabel?: string
  danger?: boolean
}>()

const emit = defineEmits<{
  (e: 'confirm'): void
  (e: 'cancel'): void
}>()
</script>

<template>
  <Teleport to="body">
    <div v-if="open" class="confirm-backdrop" @mousedown.self="emit('cancel')">
      <div class="confirm-modal" role="alertdialog" aria-modal="true" :aria-label="title">
        <div class="confirm-header">
          <span class="confirm-icon" :class="{ danger }">
            <AlertTriangle :size="18" />
          </span>
          <h3>{{ title }}</h3>
        </div>
        <p class="confirm-message">{{ message }}</p>
        <div class="confirm-actions">
          <button type="button" class="btn-ghost" @click="emit('cancel')">
            Cancelar
          </button>
          <button
            type="button"
            class="btn-confirm"
            :class="{ danger }"
            @click="emit('confirm')"
          >
            {{ confirmLabel || 'Confirmar' }}
          </button>
        </div>
      </div>
    </div>
  </Teleport>
</template>
