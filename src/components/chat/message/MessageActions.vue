<script setup lang="ts">
import CopyIcon from '@bitrix24/b24icons-vue/outline/CopyIcon'
import DislikeIcon from '@bitrix24/b24icons-vue/outline/DislikeIcon'
import DoubleCheckIcon from '@bitrix24/b24icons-vue/outline/DoubleCheckIcon'
import EditMIcon from '@bitrix24/b24icons-vue/outline/EditMIcon'
import LikeIcon from '@bitrix24/b24icons-vue/outline/LikeIcon'
import RefreshIcon from '@bitrix24/b24icons-vue/outline/RefreshIcon'

import { ref, computed } from 'vue'
import type { UIMessage } from 'ai'
import { isFileUIPart } from 'ai'
import { useClipboard } from '@vueuse/core'
import { getTextFromMessage } from '@bxshefby/b24ui-nuxt/utils/ai'

const props = defineProps<{
  message: UIMessage & { createdAt?: string | Date }
  streaming: boolean
  editing: boolean
  vote: boolean | null
}>()

const formattedDate = computed(() => {
  if (!props.message.createdAt) return null

  const date = new Date(props.message.createdAt)

  return {
    time: date.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' }),
    full: date.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }),
    iso: date.toISOString()
  }
})

const emit = defineEmits<{
  edit: [message: UIMessage]
  regenerate: [message: UIMessage]
  vote: [message: UIMessage, isUpvoted: boolean]
}>()

const hasFiles = computed(() => props.message.parts.some(isFileUIPart))

const clipboard = useClipboard()

const copied = ref(false)

function copy() {
  clipboard.copy(getTextFromMessage(props.message))

  copied.value = true

  setTimeout(() => {
    copied.value = false
  }, 2000)
}
</script>

<template>
  <template v-if="message.role === 'assistant' && !streaming">
    <B24Tooltip text="Скопировать ответ">
      <B24Button
        size="sm"
        :color="copied ? 'air-primary' : 'air-tertiary-no-accent'"
        :icon="copied ? DoubleCheckIcon : CopyIcon"
        aria-label="Скопировать ответ"
        @click="copy"
      />
    </B24Tooltip>

    <B24Tooltip text="Хороший ответ">
      <B24Button
        size="sm"
        :color="vote === true ? 'air-primary-success' : 'air-tertiary-no-accent'"
        :icon="LikeIcon"
        aria-label="Хороший ответ"
        @click="emit('vote', message, true)"
      />
    </B24Tooltip>

    <B24Tooltip text="Плохой ответ">
      <B24Button
        size="sm"
        :color="vote === false ? 'air-primary-alert' : 'air-tertiary-no-accent'"
        :icon="DislikeIcon"
        aria-label="Плохой ответ"
        @click="emit('vote', message, false)"
      />
    </B24Tooltip>

    <B24Tooltip text="Повторить ответ">
      <B24Button
        size="sm"
        color="air-tertiary-no-accent"
        :icon="RefreshIcon"
        aria-label="Повторить ответ"
        @click="emit('regenerate', message)"
      />
    </B24Tooltip>
  </template>

  <template v-if="message.role === 'user' && !streaming && !editing">
    <B24Tooltip
      v-if="formattedDate"
      :text="formattedDate.full"
    >
      <time
        :datetime="formattedDate.iso"
        class="text-xs text-muted mr-1.5"
      >
        {{ formattedDate.time }}
      </time>
    </B24Tooltip>

    <B24Tooltip
      v-if="!hasFiles"
      text="Изменить сообщение"
    >
      <B24Button
        size="sm"
        color="air-tertiary-no-accent"
        :icon="EditMIcon"
        aria-label="Изменить сообщение"
        @click="emit('edit', message)"
      />
    </B24Tooltip>
  </template>
</template>
