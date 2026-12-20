<script setup lang="ts">
import { ref } from 'vue'
import {
  ChevronDown,
  ChevronRight,
  Folder,
  FolderOpen,
  FolderPlus,
  Pencil,
  Trash2,
} from 'lucide-vue-next'
import type { NotebookTreeNode } from '../types'

defineOptions({
  name: 'NotebookTree',
})

const props = defineProps<{
  nodes: NotebookTreeNode[]
  activeNotebook: string | null
  expandedMap: Record<string, boolean>
}>()

const emit = defineEmits<{
  (e: 'select', fullPath: string): void
  (e: 'toggle-expand', fullPath: string): void
  (e: 'create-sub', parentPath: string, name: string): void
  (e: 'rename', oldPath: string, newPath: string): void
  (e: 'request-delete', fullPath: string): void
}>()

const renamingPath = ref<string | null>(null)
const renameText = ref('')
const creatingUnderPath = ref<string | null>(null)
const newSubName = ref('')

const isExpanded = (path: string) => props.expandedMap[path] !== false

const startRename = (node: NotebookTreeNode) => {
  creatingUnderPath.value = null
  renamingPath.value = node.fullPath
  renameText.value = node.name
}

const submitRename = (node: NotebookTreeNode) => {
  const short = renameText.value.trim().replace(/\//g, '-')
  if (short && short !== node.name) {
    const parts = node.fullPath.split('/')
    parts[parts.length - 1] = short
    emit('rename', node.fullPath, parts.join('/'))
  }
  renamingPath.value = null
  renameText.value = ''
}

const startCreateSub = (node: NotebookTreeNode) => {
  renamingPath.value = null
  creatingUnderPath.value = node.fullPath
  newSubName.value = ''
  if (!isExpanded(node.fullPath)) {
    emit('toggle-expand', node.fullPath)
  }
}

const submitCreateSub = (parentPath: string) => {
  const short = newSubName.value.trim().replace(/\//g, '-')
  if (short) {
    emit('create-sub', parentPath, short)
  }
  creatingUnderPath.value = null
  newSubName.value = ''
}
</script>

<template>
  <div class="nb-tree">
    <div v-for="node in nodes" :key="node.fullPath" class="nb-branch">
      <div
        v-if="renamingPath === node.fullPath"
        class="inline-form"
        :style="{ paddingLeft: `${8 + node.depth * 14}px` }"
      >
        <input
          v-model="renameText"
          type="text"
          class="inline-input"
          autofocus
          @keydown.enter.prevent="submitRename(node)"
          @keydown.esc.prevent="renamingPath = null"
          @blur="submitRename(node)"
        />
      </div>

      <div
        v-else
        class="nb-row"
        :class="{ active: activeNotebook === node.fullPath }"
        :style="{ paddingLeft: `${6 + node.depth * 14}px` }"
      >
        <button
          v-if="node.children.length > 0"
          type="button"
          class="nb-chevron"
          :title="isExpanded(node.fullPath) ? 'Recolher' : 'Expandir'"
          @click.stop="emit('toggle-expand', node.fullPath)"
        >
          <ChevronDown v-if="isExpanded(node.fullPath)" :size="12" />
          <ChevronRight v-else :size="12" />
        </button>
        <span v-else class="nb-chevron-spacer"></span>

        <button
          type="button"
          class="nav-item nb-main"
          :class="{ active: activeNotebook === node.fullPath }"
          @click="emit('select', node.fullPath)"
        >
          <FolderOpen
            v-if="node.children.length > 0 && isExpanded(node.fullPath)"
            :size="14"
          />
          <Folder v-else :size="14" />
          <span class="nav-label">{{ node.name }}</span>
          <span class="nav-count">{{ node.count }}</span>
        </button>

        <div class="nb-actions">
          <button
            type="button"
            class="icon-btn-xs"
            title="Novo sub-notebook"
            @click.stop="startCreateSub(node)"
          >
            <FolderPlus :size="12" />
          </button>
          <button
            type="button"
            class="icon-btn-xs"
            title="Renomear notebook"
            @click.stop="startRename(node)"
          >
            <Pencil :size="11" />
          </button>
          <button
            type="button"
            class="icon-btn-xs danger"
            title="Excluir notebook"
            @click.stop="emit('request-delete', node.fullPath)"
          >
            <Trash2 :size="11" />
          </button>
        </div>
      </div>

      <form
        v-if="creatingUnderPath === node.fullPath"
        class="inline-form"
        :style="{ paddingLeft: `${22 + node.depth * 14}px` }"
        @submit.prevent="submitCreateSub(node.fullPath)"
      >
        <input
          v-model="newSubName"
          type="text"
          class="inline-input"
          placeholder="Sub-notebook..."
          autofocus
          @keydown.esc.prevent="creatingUnderPath = null"
          @blur="creatingUnderPath = null"
        />
      </form>

      <NotebookTree
        v-if="node.children.length > 0 && isExpanded(node.fullPath)"
        :nodes="node.children"
        :active-notebook="activeNotebook"
        :expanded-map="expandedMap"
        @select="(p) => emit('select', p)"
        @toggle-expand="(p) => emit('toggle-expand', p)"
        @create-sub="(p, name) => emit('create-sub', p, name)"
        @rename="(o, n) => emit('rename', o, n)"
        @request-delete="(p) => emit('request-delete', p)"
      />
    </div>
  </div>
</template>
