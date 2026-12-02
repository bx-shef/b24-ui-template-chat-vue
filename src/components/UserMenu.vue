<script setup lang="ts">
import ChevronDownMIcon from '@bitrix24/b24icons-vue/outline/ChevronDownMIcon'
import ContrastIcon from '@bitrix24/b24icons-vue/outline/ContrastIcon'
import DeveloperResourcesIcon from '@bitrix24/b24icons-vue/outline/DeveloperResourcesIcon'
import KnowledgeBaseIcon from '@bitrix24/b24icons-vue/outline/KnowledgeBaseIcon'
import LogOutIcon from '@bitrix24/b24icons-vue/outline/LogOutIcon'
import MoonIcon from '@bitrix24/b24icons-vue/outline/MoonIcon'
import SunIcon from '@bitrix24/b24icons-vue/outline/SunIcon'
import TemplateTaskIcon from '@bitrix24/b24icons-vue/outline/TemplateTaskIcon'

import { computed } from 'vue'
import { useColorMode } from '@vueuse/core'
import { useRouter } from 'vue-router'
import type { DropdownMenuItem } from '@bxshefby/b24ui-nuxt'
import { useUserSession } from '../composables/useUserSession'

defineProps<{
  collapsed?: boolean
}>()

const router = useRouter()
const colorMode = useColorMode()
const { user, clearSession } = useUserSession()

const items = computed<DropdownMenuItem[][]>(() => ([[{
  label: 'Оформление',
  icon: ContrastIcon,
  children: [{
    label: 'Светлая',
    icon: SunIcon,
    type: 'checkbox',
    checked: colorMode.value === 'light',
    onSelect(e: Event) {
      e.preventDefault()

      colorMode.value = 'light'
    }
  }, {
    label: 'Тёмная',
    icon: MoonIcon,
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
  icon: TemplateTaskIcon,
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
  icon: KnowledgeBaseIcon,
  to: 'https://b24-ui.bx-shef.by/',
  target: '_blank'
}, {
  label: 'Репозиторий GitHub',
  icon: DeveloperResourcesIcon,
  to: 'https://github.com/bx-shef/b24-ui-template-chat-vue',
  target: '_blank'
}, {
  label: 'Все шаблоны',
  to: 'https://b24-ui.bx-shef.by/templates/'
}], [{
  label: 'Выйти',
  icon: LogOutIcon,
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
        trailingIcon: collapsed ? undefined : ChevronDownMIcon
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
