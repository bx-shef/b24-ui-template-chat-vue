<script setup lang="ts">
import ChatsIcon from '@bitrix24/b24icons-vue/outline/ChatsIcon'
import CirclePlusIcon from '@bitrix24/b24icons-vue/outline/CirclePlusIcon'
import DeveloperResourcesIcon from '@bitrix24/b24icons-vue/outline/DeveloperResourcesIcon'
import EditMIcon from '@bitrix24/b24icons-vue/outline/EditMIcon'
import MoreMIcon from '@bitrix24/b24icons-vue/outline/MoreMIcon'
import SearchIcon from '@bitrix24/b24icons-vue/outline/SearchIcon'
import TrashcanIcon from '@bitrix24/b24icons-vue/outline/TrashcanIcon'

import { ref, computed, watch } from 'vue'
import { useRouter, useRoute } from 'vue-router'
import type { DropdownMenuItem } from '@bxshefby/b24ui-nuxt'
import TemplateTools from '../components/TemplateTools.vue'
import UserMenu from '../components/UserMenu.vue'
import { useModels } from '../composables/useModels'
import { useChats } from '../composables/useChats'
import { useUserSession } from '../composables/useUserSession'
import { useChatActions } from '../composables/useChatActions'

const router = useRouter()
const route = useRoute()
const { loggedIn, openInPopup, fetchSession } = useUserSession()
const { groups, fetchChats } = useChats()
const { renameChat, deleteChat } = useChatActions()

const { config, fetchProvider } = useModels()
await Promise.all([fetchSession(), fetchProvider()])
await fetchChats()

const sidebarOpen = ref(false)
const searchOpen = ref(false)

watch(loggedIn, () => {
  fetchChats()

  sidebarOpen.value = false
})

const items = computed(() => groups.value?.flatMap((group) => {
  return [{
    label: group.label,
    type: 'label' as const
  }, ...group.items.map(item => ({
    ...item,
    slot: 'chat' as const,
    icon: undefined,
    class: item.label === 'Без названия' ? 'text-muted' : ''
  }))]
}))

function getChatActions(item: { id: string, label: string }): DropdownMenuItem[][] {
  return [[
    {
      label: 'Переименовать',
      icon: EditMIcon,
      onSelect: () => renameChat(item.id, item.label === 'Без названия' ? '' : item.label)
    }
  ], [
    {
      label: 'Удалить',
      icon: TrashcanIcon,
      color: 'air-primary-alert' as const,
      onSelect: () => deleteChat(item.id)
    }
  ]]
}

defineShortcuts({
  meta_o: () => {
    router.push('/')
  }
})
</script>

<template>
  <B24DashboardGroup>
    <B24DashboardSidebar
      id="default"
      v-model:open="sidebarOpen"
      :min-size="192"
      collapsible
      resizable
      class="border-r-0 py-4"
    >
      <template #header="{ collapsed }">
        <B24Link
          v-if="!collapsed"
          to="/"
          class="flex items-center gap-0.5 outline-primary/25 focus-visible:outline-3 rounded-md"
        >
          <component
            :is="ChatsIcon"
            class="h-5 w-auto shrink-0"
          />
          <span class="text-xl font-bold text-highlighted">Чат</span>
        </B24Link>

        <B24DashboardSidebarCollapse class="ms-auto" />
      </template>

      <template #default="{ collapsed }">
        <B24NavigationMenu
          :items="[{
            label: 'Новый чат',
            to: '/',
            kbds: ['meta', 'o'],
            icon: CirclePlusIcon
          }, {
            label: 'Поиск',
            icon: SearchIcon,
            kbds: ['meta', 'k'],
            onSelect: () => {
              searchOpen = true
            }
          }]"
          :collapsed="collapsed"
          orientation="vertical"
        >
          <template #item-trailing="{ item }">
            <div
              v-if="item.kbds?.length"
              class="flex items-center gap-px opacity-0 group-hover:opacity-100 transition-opacity"
            >
              <B24Kbd
                v-for="kbd in item.kbds"
                :key="kbd"
                :value="kbd"
                size="sm"
                class="bg-accented/50"
              />
            </div>
          </template>
        </B24NavigationMenu>

        <B24NavigationMenu
          v-if="!collapsed"
          :items="items"
          :collapsed="collapsed"
          orientation="vertical"
          :b24ui="{
            link: 'overflow-hidden pr-7.5',
            linkTrailing: 'translate-x-full group-hover:translate-x-0 group-has-data-[state=open]:translate-x-0 transition-transform ms-0 absolute inset-e-px'
          }"
        >
          <template #chat-trailing="{ item }">
            <B24DropdownMenu
              :items="getChatActions(item as { id: string, label: string })"
              :content="{ align: 'end' }"
            >
              <B24Button
                as="div"
                :icon="MoreMIcon"
                color="air-tertiary-no-accent"
                size="sm"
                class="rounded-[5px] hover:bg-accented/50 focus-visible:bg-accented/50 data-[state=open]:bg-accented/50"
                aria-label="Действия с чатом"
                tabindex="-1"
                @click.stop.prevent
              />
            </B24DropdownMenu>
          </template>
        </B24NavigationMenu>
      </template>

      <template #footer="{ collapsed }">
        <UserMenu
          v-if="loggedIn"
          :collapsed="collapsed"
        />
        <B24Button
          v-else-if="config.github"
          :label="collapsed ? '' : 'Войти через GitHub'"
          :icon="DeveloperResourcesIcon"
          color="air-tertiary-no-accent"
          class="w-full"
          @click="openInPopup('/auth/github')"
        />
        <TemplateTools />
      </template>
    </B24DashboardSidebar>

    <B24DashboardSearch
      v-model:open="searchOpen"
      placeholder="Поиск по чатам…"
      :groups="[{
        id: 'links',
        items: [{
          label: 'Новый чат',
          to: '/',
          icon: CirclePlusIcon
        }]
      }, ...groups]"
    />

    <div class="flex-1 flex m-4 lg:ml-0 rounded-lg ring ring-default bg-default/75 shadow-sm min-w-0 overflow-hidden">
      <RouterView :key="route.path" />
    </div>
  </B24DashboardGroup>
</template>
