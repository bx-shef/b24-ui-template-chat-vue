<script setup lang="ts">
import { ref, computed, watch } from 'vue'
import { useRouter } from 'vue-router'
import { $fetch } from 'ofetch'
import { useChats } from '../composables/useChats'
import { useModels } from '../composables/useModels'
import { useCsrf } from '../composables/useCsrf'
import { useUserSession } from '../composables/useUserSession'
import Navbar from '../components/Navbar.vue'
import ChatPrompt from '../components/chat/Prompt.vue'

const { fetchChats } = useChats()
const { config, fetchProvider } = useModels()
const { csrf, headerName } = useCsrf()
const { user, session } = useUserSession()
const input = ref('')
const loading = ref(false)
const sendError = ref('')
watch(() => session.value?.operator, (allowed) => {
  if (allowed) sendError.value = ''
})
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
  if (loading.value) return
  sendError.value = ''
  input.value = prompt
  loading.value = true
  try {
    await fetchProvider()
    if (!config.value.configured) {
      sendError.value = 'Администратору нужно подключить ИИ-провайдера в настройках Docker.'
      return
    }

    if (!config.value.publicAccess && !session.value?.operator) {
      sendError.value = 'Введите код в окне «Доступ к модели».'
      return
    }

    const chat = await $fetch('/api/chats', {
      method: 'POST',
      headers: { [headerName]: csrf() },
      body: { input: prompt }
    })

    await fetchChats()
    await router.push(`/chat/${chat?.id}`)
  } catch (error) {
    // Текст отказа сервера (длина) полезнее общей фразы: повтор того же запроса не поможет
    const reason = (error as { data?: { message?: string } }).data?.message
    sendError.value = reason || 'Не удалось создать чат. Попробуйте ещё раз.'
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
    icon: 'i-bx24-outline-crm'
  },
  {
    label: 'Помоги составить план встречи',
    icon: 'i-bx24-outline-chats'
  },
  {
    label: 'Расскажи об автоматизации CRM',
    icon: 'i-bx24-outline-smart-process'
  },
  {
    label: 'Как составить отчёт по сделкам?',
    icon: 'i-bx24-outline-graphs-diagram'
  },
  {
    label: 'Как организовать задачи отдела?',
    icon: 'i-bx24-outline-task'
  },
  {
    label: 'Какая погода в Минске?',
    icon: 'i-bx24-outline-sun'
  },
  {
    label: 'Построй график продаж',
    icon: 'i-bx24-outline-trend-up'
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

        <p v-if="!config.configured" role="status" class="text-sm text-highlighted">
          Модель не подключена. Отправка станет доступна после настройки сервера.
        </p>

        <ChatPrompt
          v-model="input"
          :disabled="loading"
          class="[view-transition-name:chat-prompt]"
          @submit="onSubmit"
        />

        <div v-if="sendError" role="alert" class="flex flex-wrap items-center gap-2 text-sm text-highlighted">
          <span class="break-words">{{ sendError }}</span>
          <B24Button label="Повторить" :disabled="loading || !input.trim()" @click="createChat(input)" />
        </div>

        <div class="chat-suggestions flex flex-wrap gap-2">
          <B24Button
            v-for="quickChat in quickChats"
            :key="quickChat.label"
            :icon="quickChat.icon"
            :label="quickChat.label"
            size="sm"
            color="air-secondary-no-accent"
            :b24ui="{
              base: 'h-auto',
              baseLine: 'min-h-(--ui-btn-height) h-auto py-1',
              label: 'min-w-0 h-auto',
              labelInner: 'whitespace-normal leading-tight text-start'
            }"
            class="max-w-full rounded-full ring-1 ring-inset ring-(--ui-color-divider-default) hover:ring-(--ui-color-accent-main-primary)"
            @click="createChat(quickChat.label)"
          />
        </div>
      </B24Container>
    </template>
  </B24DashboardPanel>
</template>
