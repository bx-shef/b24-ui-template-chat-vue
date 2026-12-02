<script setup lang="ts">
import AiReflectionIcon from '@bitrix24/b24icons-vue/outline/AiReflectionIcon'
import AttachIcon from '@bitrix24/b24icons-vue/outline/AttachIcon'
import EarthIcon from '@bitrix24/b24icons-vue/outline/EarthIcon'
import PlusMIcon from '@bitrix24/b24icons-vue/outline/PlusMIcon'

import { useModels } from '../../composables/useModels'
import { computed } from 'vue'
import type { DropdownMenuItem } from '@bxshefby/b24ui-nuxt'
import { useChatSettings } from '../../composables/useChatSettings'

const props = defineProps<{
  /** Opens the file picker, the menu offers to add files when it is set. */
  open?: () => void
}>()

const { config } = useModels()
const { webSearch, reasoning } = useChatSettings()

const items = computed<DropdownMenuItem[][]>(() => [props.open
  ? [{
      label: 'Прикрепить файлы',
      icon: AttachIcon,
      onSelect: () => props.open?.()
    }]
  : [], [{
  label: 'Поиск в интернете',
  disabled: !config.value.webSearch,
  icon: EarthIcon,
  type: 'checkbox',
  checked: webSearch.value,
  onUpdateChecked: (checked: boolean) => {
    webSearch.value = checked
  },
  onSelect: (e: Event) => e.preventDefault()
}, {
  label: 'Рассуждения',
  icon: AiReflectionIcon,
  type: 'checkbox',
  checked: reasoning.value,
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
      :icon="PlusMIcon"
      color="air-tertiary-no-accent"
      size="sm"
      aria-label="Параметры сообщения"
      class="data-[state=open]:bg-elevated"
    />
  </B24DropdownMenu>
</template>
