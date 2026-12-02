<script setup lang="ts">
import { computed } from 'vue'
import { useColorMode } from '@vueuse/core'
import { useRouter } from 'vue-router'
import type { DropdownMenuItem } from '@bxshefby/b24ui-nuxt'
import { accent, neutral, accents, neutrals } from '../composables/useChatTheme'
import type { Ref } from 'vue'
import { useUserSession } from '../composables/useUserSession'

defineProps<{
  collapsed?: boolean
}>()

const router = useRouter()
const colorMode = useColorMode()
const { user, clearSession } = useUserSession()

function colorItems(options: Record<string, string>, selected: Ref<string>): DropdownMenuItem[] {
  return Object.entries(options).map(([value, label]) => ({
    label, type: 'checkbox', checked: selected.value === value,
    onSelect(event: Event) { event.preventDefault(); selected.value = value }
  }))
}

const items = computed<DropdownMenuItem[][]>(() => ([[{
  type: 'label', label: user.value?.name,
  avatar: { src: user.value?.avatar, alt: user.value?.name }
}], [{
  label: 'Палитра', icon: 'i-bx24-outline-palette',
  children: [
    { label: 'Акцентный цвет', children: colorItems(accents, accent) },
    { label: 'Нейтральный цвет', children: colorItems(neutrals, neutral) }
  ]
}, {
  label: 'Оформление',
  icon: 'i-bx24-outline-contrast',
  children: [{
    label: 'Светлая',
    icon: 'i-bx24-outline-sun',
    type: 'checkbox',
    checked: colorMode.value === 'light',
    onSelect(e: Event) {
      e.preventDefault()

      colorMode.value = 'light'
    }
  }, {
    label: 'Тёмная',
    icon: 'i-bx24-outline-moon',
    type: 'checkbox',
    checked: colorMode.value === 'dark',
    onUpdateChecked(checked: boolean) {
      if (checked) {
        colorMode.value = 'dark'
      }
    },
    onSelect(e: Event) {
      e.preventDefault()
    }
  }]
}], [{
  label: 'Шаблоны',
  icon: 'i-bx24-outline-template-task',
  children: [{
    label: 'Starter',
    to: 'https://starter-vue.templates.bx-shef.by/'
  }, {
    label: 'Dashboard',
    to: 'https://dashboard-vue.templates.bx-shef.by/'
  }, {
    label: 'Чат',
    to: 'https://chat-vue.templates.bx-shef.by/',
    color: 'primary',
    checked: true,
    type: 'checkbox'
  }]
}], [{
  label: 'Документация',
  icon: 'i-bx24-outline-knowledge-base',
  to: 'https://b24-ui.bx-shef.by/',
  target: '_blank'
}, {
  label: 'Репозиторий GitHub',
  icon: 'i-bx24-outline-developer-resources',
  to: 'https://github.com/bx-shef/b24-ui-template-chat-vue',
  target: '_blank'
}, {
  label: 'Все шаблоны',
  to: 'https://b24-ui.bx-shef.by/templates/'
}], [{
  label: 'Выйти',
  icon: 'i-bx24-outline-log-out',
  onSelect() {
    clearSession()
    router.push('/')
  }
}]]))
</script>

<template>
  <B24DropdownMenu
    :items="items"
    :content="{ align: 'center', collisionPadding: 12 }"
    :b24ui="{ content: collapsed ? 'w-48' : 'w-(--reka-dropdown-menu-trigger-width)' }"
  >
    <B24Button
      v-bind="{
        label: collapsed ? undefined : (user?.name || user?.username),
        trailingIcon: collapsed ? undefined : 'i-bx24-outline-chevron-down-m'
      }"
      :avatar="{
        src: user?.avatar || undefined,
        alt: user?.name || user?.username
      }"
      color="air-tertiary-no-accent"
      block
      :square="collapsed"
      class="data-[state=open]:bg-elevated"
      :b24ui="{
        trailingIcon: 'text-dimmed'
      }"
    />

  </B24DropdownMenu>
</template>
