<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { Check, ChevronDown, Folder } from 'lucide-vue-next'

export interface SelectOption {
  value: string
  label: string
  color?: string
  icon?: 'folder'
}

const props = defineProps<{
  modelValue: string
  options: SelectOption[]
  placeholder?: string
  title?: string
}>()

const emit = defineEmits<{
  (e: 'update:modelValue', value: string): void
}>()

const open = ref(false)
const rootEl = ref<HTMLDivElement | null>(null)

const selected = computed(() =>
  props.options.find((o) => o.value === props.modelValue) || null
)

const choose = (val: string) => {
  emit('update:modelValue', val)
  open.value = false
}

const onDocPointerDown = (e: MouseEvent) => {
  if (!open.value) return
  if (rootEl.value && !rootEl.value.contains(e.target as Node)) {
    open.value = false
  }
}

const onKeydown = (e: KeyboardEvent) => {
  if (e.key === 'Escape' && open.value) {
    e.stopPropagation()
    open.value = false
  }
}

onMounted(() => {
  document.addEventListener('mousedown', onDocPointerDown)
})

onBeforeUnmount(() => {
  document.removeEventListener('mousedown', onDocPointerDown)
})
</script>

<template>
  <div ref="rootEl" class="tselect" :class="{ open }" @keydown="onKeydown">
    <button
      type="button"
      class="tselect-trigger"
      :title="title"
      :aria-expanded="open"
      aria-haspopup="listbox"
      @click="open = !open"
    >
      <span
        v-if="selected?.color"
        class="status-dot"
        :style="{ backgroundColor: selected.color }"
      ></span>
      <Folder v-else-if="selected?.icon === 'folder'" :size="13" class="tselect-icon" />
      <span class="tselect-label">{{ selected?.label || placeholder || 'Selecionar' }}</span>
      <ChevronDown :size="13" class="tselect-chevron" />
    </button>

    <div v-if="open" class="tselect-menu" role="listbox">
      <button
        v-for="opt in options"
        :key="opt.value"
        type="button"
        class="tselect-option"
        :class="{ active: opt.value === modelValue }"
        role="option"
        :aria-selected="opt.value === modelValue"
        @click="choose(opt.value)"
      >
        <span
          v-if="opt.color"
          class="status-dot"
          :style="{ backgroundColor: opt.color }"
        ></span>
        <Folder v-else-if="opt.icon === 'folder'" :size="13" class="tselect-icon" />
        <span class="tselect-opt-label">{{ opt.label }}</span>
        <Check v-if="opt.value === modelValue" :size="13" class="tselect-check" />
      </button>
    </div>
  </div>
</template>
