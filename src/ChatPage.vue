<script setup lang="ts">
import { computed, onBeforeUnmount, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { dialogs, storageError } from './dialogs'

const route = useRoute()
const router = useRouter()
const dialog = computed(() => dialogs.value.find(item => item.id === route.params.id))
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

function respond() {
  const fail = failNext.value
  failNext.value = false
  status.value = 'submitted'
  timer = setTimeout(() => {
    timer = undefined
    if (fail) {
      status.value = 'error'
      return
    }
    append('assistant', 'Сообщение получено. Это локальный демонстрационный ответ.')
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
  <B24Container class="grid gap-4 py-8 text-(--ui-color-base-0)">
    <h1 class="text-3xl font-bold">
      Демо-чат
    </h1>
    <nav aria-label="Диалоги" class="flex flex-wrap gap-2">
      <B24Button v-for="item in dialogs" :key="item.id" :to="'/chat/' + item.id" :label="item.title" />
      <B24Button label="Создать диалог" @click="createDialog" />
    </nav>
    <p v-if="storageError" role="alert">Историю не удалось сохранить в браузере.</p>
    <p v-if="!dialog">Диалог не найден.</p>
    <template v-else>
    <div class="flex flex-wrap gap-2">
      <B24Button label="Очистить историю" @click="clear" />
      <label class="self-center"><input v-model="failNext" type="checkbox"> Ошибка следующего ответа</label>
    </div>
    <B24ChatMessages :messages="dialog.messages" :status="status">
      <template #actions="{ message }">
        <B24Button
          v-if="message.role === 'user'"
          label="Вставить в поле ввода"
          @click="input = dialog?.messages.find(item => item.id === message.id)?.parts.map(part => part.text).join('') ?? ''"
        />
      </template>
    </B24ChatMessages>
    <p v-if="status === 'submitted'" role="status">
      Подготовка ответа…
    </p>
    <div v-if="status === 'error'" class="grid justify-items-start gap-2">
      <p role="alert">Не удалось получить ответ.</p>
      <B24Button label="Повторить ответ" @click="respond" />
    </div>
    <B24ChatPrompt v-model="input" :status="status" placeholder="Сообщение" @submit="send">
      <B24Button v-if="status === 'submitted'" type="button" label="Отменить ответ" @click="cancel" />
      <B24Button v-else type="submit" label="Отправить" :disabled="!input.trim()" />
    </B24ChatPrompt>
    </template>
  </B24Container>
</template>
