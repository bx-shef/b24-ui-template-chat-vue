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
</script>

<template>
  <main class="workspace">
    <aside class="workspace-aside">
      <strong>Диалоги координатора</strong>
      <nav aria-label="Диалоги" class="flex flex-wrap gap-2">
        <B24Button v-for="item in dialogs" :key="item.id" :to="'/chat/' + item.id" :label="item.title" />
        <B24Button label="Создать диалог" @click="createDialog" />
      </nav>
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
    </aside>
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
          <B24Button
            v-if="status === 'submitted'"
            type="button"
            label="Отменить ответ"
            @click="cancel"
          />
          <B24Button v-else type="submit" label="Отправить" :disabled="!input.trim()" />
        </B24ChatPrompt>
      </template>
    </div>
  </main>
</template>
