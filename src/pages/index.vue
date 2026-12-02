<script setup lang="ts">
import ChatsIcon from '@bitrix24/b24icons-vue/outline/ChatsIcon'
import CrmIcon from '@bitrix24/b24icons-vue/outline/CrmIcon'
import GraphsDiagramIcon from '@bitrix24/b24icons-vue/outline/GraphsDiagramIcon'
import SmartProcessIcon from '@bitrix24/b24icons-vue/outline/SmartProcessIcon'
import SunIcon from '@bitrix24/b24icons-vue/outline/SunIcon'
import TaskIcon from '@bitrix24/b24icons-vue/outline/TaskIcon'

import { ref, computed } from 'vue'
import { useRouter } from 'vue-router'
import { $fetch } from 'ofetch'
import { useChats } from '../composables/useChats'
import { useCsrf } from '../composables/useCsrf'
import { useUserSession } from '../composables/useUserSession'
import Navbar from '../components/Navbar.vue'
import ChatPrompt from '../components/chat/Prompt.vue'

const { fetchChats } = useChats()
const { csrf, headerName } = useCsrf()
const { user } = useUserSession()
const input = ref('')
const loading = ref(false)
const toast = useToast()
const router = useRouter()

const greeting = computed(() => {
  const hour = new Date().getHours()
  let timeGreeting = 'Добрый вечер'
  if (hour < 12) timeGreeting = 'Доброе утро'
  else if (hour < 18) timeGreeting = 'Добрый день'

  const name = user.value?.name?.split(' ')[0] || user.value?.username

  return name ? `${timeGreeting}, ${name}` : `${timeGreeting}`
})

async function createChat(prompt: string) {
  input.value = prompt
  loading.value = true
  try {
    const chat = await $fetch('/api/chats', {
      method: 'POST',
      headers: { [headerName]: csrf() },
      body: { input: prompt }
    })

    await fetchChats()
    await router.push(`/chat/${chat?.id}`)
  } catch {
    toast.add({ description: 'Не удалось создать чат. Повторите отправку.', color: 'air-primary-alert' })
  } finally {
    loading.value = false
  }
}

function onSubmit() {
  createChat(input.value)
}

const quickChats = [
  {
    label: 'Как Битрикс24 помогает отделу продаж?',
    icon: CrmIcon
  },
  {
    label: 'Помоги составить план встречи',
    icon: ChatsIcon
  },
  {
    label: 'Расскажи об автоматизации CRM',
    icon: SmartProcessIcon
  },
  {
    label: 'Как составить отчёт по сделкам?',
    icon: GraphsDiagramIcon
  },
  {
    label: 'Как организовать задачи отдела?',
    icon: TaskIcon
  },
  {
    label: 'Какая погода в Минске?',
    icon: SunIcon
  },
  {
    label: 'Построй график продаж',
    icon: GraphsDiagramIcon
  }
]
</script>

<template>
  <B24DashboardPanel
    id="home"
    class="min-h-0"
    :b24ui="{ body: 'p-0 sm:p-0' }"
  >
    <template #header>
      <Navbar />
    </template>

    <template #body>
      <B24Container class="conversation-width flex-1 flex flex-col justify-center gap-4 sm:gap-6 py-8">
        <h1 class="text-3xl sm:text-4xl text-highlighted font-bold">
          {{ greeting }}
        </h1>

        <ChatPrompt
          v-model="input"
          :disabled="loading"
          class="[view-transition-name:chat-prompt]"
          @submit="onSubmit"
        />

        <div class="flex flex-wrap gap-2">
          <B24Button
            v-for="quickChat in quickChats"
            :key="quickChat.label"
            :icon="quickChat.icon"
            :label="quickChat.label"
            size="sm"
            color="air-tertiary-no-accent"
            class="rounded-full ring-1 ring-inset ring-(--ui-color-divider-default) hover:ring-(--ui-color-accent-main-primary)"
            @click="createChat(quickChat.label)"
          />
        </div>
      </B24Container>
    </template>
  </B24DashboardPanel>
</template>
