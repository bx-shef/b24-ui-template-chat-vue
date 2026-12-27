<script setup lang="ts">
import { useModels } from '../../composables/useModels'
import { computed } from 'vue'
import type { DropdownMenuItem } from '@bxshefby/b24ui-nuxt'
import { useChatSettings } from '../../composables/useChatSettings'

const props = defineProps<{
  textOnly: boolean
  /** Opens the file picker, the menu offers to add files when it is set. */
  open?: () => void
}>()

const { selected } = useModels()
const { webSearch, reasoning } = useChatSettings()

const items = computed<DropdownMenuItem[][]>(() => [props.open
  ? [{
      label: props.textOnly ? 'В демо только текст' : 'Прикрепить файлы',
      disabled: props.textOnly,
      icon: 'i-bx24-outline-attach',
      onSelect: () => props.open?.()
    }]
  : [], [{
  label: 'Поиск в интернете',
  disabled: !selected.value?.webSearch,
  icon: 'i-bx24-outline-earth',
  type: 'checkbox',
  checked: Boolean(selected.value?.webSearch && webSearch.value),
  onUpdateChecked: (checked: boolean) => {
    webSearch.value = checked
  },
  onSelect: (e: Event) => e.preventDefault()
}, {
  label: 'Рассуждения',
  disabled: !selected.value?.reasoning,
  icon: 'i-bx24-outline-ai-reflection',
  type: 'checkbox',
  checked: Boolean(selected.value?.reasoning && reasoning.value),
  onUpdateChecked: (checked: boolean) => {
    reasoning.value = checked
  },
  onSelect: (e: Event) => e.preventDefault()
}]])
</script>

<template>
  <B24DropdownMenu
    :items="items"
    :content="{ side: 'top', align: 'start', alignOffset: -4 }"
    :b24ui="{ content: 'w-52' }"
    size="sm"
  >
    <B24Button
      icon="i-bx24-outline-plus-l"
      color="air-tertiary-no-accent"
      size="sm"
      aria-label="Параметры сообщения"
      class="data-[state=open]:bg-elevated"
    />
  </B24DropdownMenu>
</template>
