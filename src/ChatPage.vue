<script setup lang="ts">
import { computed, onBeforeUnmount, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { dialogs, storageError } from './dialogs'

const route = useRoute()
const router = useRouter()
const dialog = computed(() => dialogs.value.find((item) => item.id === route.params.id))
function createDialog() {
  const id = crypto.randomUUID()
  dialogs.value.push({ id, title: 'Новый диалог', messages: [] })
  router.push('/chat/' + id)
}

const input = ref('')
const status = ref<'ready' | 'submitted' | 'error'>('ready')
const failNext = ref(false)
let timer: ReturnType<typeof setTimeout> | undefined

function append(role: 'user' | 'assistant', text: string) {
  if (!dialog.value) return
  if (!dialog.value.messages.length && role === 'user') dialog.value.title = text.slice(0, 48)
  dialog.value.messages.push({ id: crypto.randomUUID(), role, parts: [{ type: 'text', text }] })
}

const scenarios = [
  {
    title: 'Пробный урок',
    reply: 'Согласуйте уровень, возраст и два удобных окна. Затем закрепите пробное занятие в календаре.'
  },
  {
    title: 'Перенос занятия',
    reply: 'Уточните группу и прежнее время. Предложите свободный слот и сообщите преподавателю.'
  },
  {
    title: 'Подбор группы',
    reply: 'Уточните уровень и цель ученика. Предложите группу с подходящим расписанием.'
  }
]
function respond() {
  const last = dialog.value?.messages?.at(-1)?.parts.find((part) => part.type === 'text')
  const text = last?.type === 'text' ? last.text.toLowerCase() : ''
  const answer =
    scenarios.find((item) => text.includes(item.title.toLowerCase()))?.reply ??
    'Выберите сценарий: пробный урок, перенос занятия, подбор группы.'

  const fail = failNext.value
  failNext.value = false
  status.value = 'submitted'
  timer = setTimeout(() => {
    timer = undefined
    if (fail) {
      status.value = 'error'
      return
    }
    append('assistant', answer)
    status.value = 'ready'
  }, 650)
}

function send() {
  const text = input.value.trim()
  if (!text || status.value === 'submitted') return
  append('user', text)
  input.value = ''
  respond()
}

function cancel() {
  clearTimeout(timer)
  timer = undefined
  status.value = 'ready'
}

function clear() {
  cancel()
  if (dialog.value) dialog.value.messages = []
  input.value = ''
  failNext.value = false
}

onBeforeUnmount(cancel)
const menuOpen = ref(false)
const collapsed = ref(false)
</script>

<template>
  <B24DashboardGroup
    as="main"
    :persistent="false"
    class="relative inset-auto overflow-visible min-h-[72vh]"
  >
    <B24DashboardSidebar
      v-model:open="menuOpen"
      v-model:collapsed="collapsed"
      collapsible
      :collapsed-size="64"
      :b24ui="{ root: 'min-h-0', body: 'min-w-0' }"
    >
      <template #header
        ><B24DashboardSidebarCollapse
          class="hidden lg:inline-flex"
          aria-label="Свернуть или развернуть панель"
      /></template>
      <template #default="{ collapsed: compact }">
        <nav v-if="!compact" aria-label="Диалоги" class="grid gap-2">
          <strong>Диалоги координатора</strong>
          <div class="flex flex-wrap gap-2">
            <B24Button
              v-for="item in dialogs"
              :key="item.id"
              :to="'/chat/' + item.id"
              :label="item.title"
              :aria-current="item.id === route.params.id ? 'page' : undefined"
              :color="item.id === route.params.id ? 'air-secondary-accent' : 'air-secondary'"
            />
            <B24Button color="air-primary" label="Создать диалог" @click="createDialog" />
          </div>
          <details>
            <summary>Настройки демо</summary>
            <template v-if="dialog">
              <div class="flex flex-wrap gap-2">
                <B24Button label="Очистить историю" @click="clear" />
                <label class="self-center"
                  ><input v-model="failNext" type="checkbox" > Ошибка следующего ответа</label
                >
              </div>
            </template>
          </details>
        </nav></template
      >
    </B24DashboardSidebar>
    <B24DashboardPanel :b24ui="{ root: 'min-h-0' }">
      <div class="lg:hidden px-4 pt-3">
        <B24Button label="История диалогов" :aria-expanded="menuOpen" @click="menuOpen = !menuOpen" />
      </div>
      <div class="workspace-main conversation">
        <p v-if="storageError" role="alert">Историю не удалось сохранить в браузере.</p>
        <p v-if="!dialog">Диалог не найден.</p>
        <template v-else>
          <h1>Диалоги учебного центра</h1>
          <p class="chat-intro">
            Выберите тему или введите вопрос. Ответы воспроизводят локальный учебный сценарий.
          </p>
          <div class="suggestions">
            <B24Button
              v-for="item in scenarios"
              :key="item.title"
              :label="item.title"
              @click="input = item.title"
            />
          </div>
          <B24ChatMessages :messages="dialog.messages" :status="status">
            <template #actions="{ message }">
              <B24Button
                v-if="message.role === 'user'"
                label="Вставить в поле ввода"
                @click="
                  input =
                    dialog?.messages
                      .find((item) => item.id === message.id)
                      ?.parts.map((part) => part.text)
                      .join('') ?? ''
                "
              />
            </template>
          </B24ChatMessages>
          <p v-if="status === 'submitted'" role="status">Подготовка ответа…</p>
          <div v-if="status === 'error'" class="grid justify-items-start gap-2">
            <p role="alert">Не удалось получить ответ.</p>
            <B24Button label="Повторить ответ" @click="respond" />
          </div>
          <B24ChatPrompt v-model="input" :status="status" placeholder="Сообщение" @submit="send">
            <B24ChatPromptSubmit
              :status="status"
              color="air-primary"
              :disabled="status === 'ready' && !input.trim()"
              :aria-label="
                status === 'submitted'
                  ? 'Отменить ответ'
                  : status === 'error'
                    ? 'Повторить'
                    : 'Отправить'
              "
              @stop="cancel"
              @reload="respond"
            />
          </B24ChatPrompt>
        </template>
      </div> </B24DashboardPanel
  ></B24DashboardGroup>
</template>
