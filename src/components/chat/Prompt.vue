<script setup lang="ts">
import { useEventListener } from '@vueuse/core'
import { ref, computed } from 'vue'
import type { ChatStatus } from 'ai'
import type { ChatPromptQueueItem } from '@bxshefby/b24ui-nuxt'
import { useUserSession } from '../../composables/useUserSession'
import { useModels } from '../../composables/useModels'
import ModelSelect from '../ModelSelect.vue'
import ChatPromptMenu from './PromptMenu.vue'
import ChatDictateButton from './DictateButton.vue'

const props = withDefaults(defineProps<{
  status?: ChatStatus
  error?: Error
  disabled?: boolean
}>(), {
  status: 'ready',
  error: undefined
})

const emit = defineEmits<{
  submit: [event: Event]
  send: []
  stop: []
  reload: []
}>()

const input = defineModel<string>({ default: '' })
// Attachments are only enabled where the parent binds `v-model:files`
const files = defineModel<File[]>('files')
// Messages sent during a response wait in a queue where the parent binds `v-model:queue`
const queue = defineModel<ChatPromptQueueItem[]>('queue')

const { config } = useModels()
const { session } = useUserSession()
const textOnly = computed(() => config.value.publicAccess && !session.value?.operator)

// Without a file model ChatPrompt ignores files, but the browser could still open a dropped file.
useEventListener(['dragover', 'drop'], (event: DragEvent) => {
  if (textOnly.value && event.dataTransfer?.types.includes('Files')) event.preventDefault()
})

const dictation = ref<'idle' | 'recording' | 'transcribing'>('idle')
const dictationPreview = ref('')
const placeholder = computed(() => {
  if (dictation.value !== 'idle') {
    return dictationPreview.value || (dictation.value === 'recording' ? 'Слушаю…' : 'Распознаю…')
  }
  if (queue.value && (props.status === 'submitted' || props.status === 'streaming')) {
    return 'Добавить вопрос в очередь…'
  }
  return 'Напишите сообщение…'
})

const canDictate = computed(() => dictation.value !== 'idle' || (props.status === 'ready' && !input.value.trim() && !files.value?.length))

function appendTranscript(text: string) {
  input.value = input.value.trim() ? `${input.value.trimEnd()} ${text}` : text
}
</script>

<template>
  <B24ChatPrompt
    v-model="input"
    v-model:queue="queue"
    :files="textOnly ? undefined : files"
    accept="image/*,application/pdf"
    :status="status"
    :error="error"
    :disabled="disabled"
    :placeholder="placeholder"
    color="air-tertiary-no-accent"
    :b24ui="{ base: ['px-1.5', dictation !== 'idle' && 'placeholder:italic'] }"
    @update:files="files = $event"
    @submit="emit('submit', $event)"
    @send="emit('send')"
  >
    <template #footer="{ open }">
      <ChatPromptMenu :text-only="textOnly" :open="files ? open : undefined" />

      <div class="flex items-center gap-1">
        <ModelSelect />

        <ChatDictateButton
          v-if="config.dictation && canDictate"
          v-model:state="dictation"
          v-model:preview="dictationPreview"
          :disabled="disabled"
          @transcript="appendTranscript"
        />
        <B24ChatPromptSubmit
          v-else
          :status="status"
          :disabled="disabled"
          color="air-primary"
          size="sm"
          @stop="emit('stop')"
          @reload="emit('reload')"
        />
      </div>
    </template>
  </B24ChatPrompt>
</template>
