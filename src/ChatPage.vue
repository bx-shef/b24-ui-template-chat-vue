<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import HamburgerIcon from '@bitrix24/b24icons-vue/outline/HamburgerMenuIcon'
import SearchIcon from '@bitrix24/b24icons-vue/outline/SearchIcon'
import MoreIcon from '@bitrix24/b24icons-vue/outline/MoreMIcon'
import TemplateTools from './components/TemplateTools.vue'
import { dialogs, storageError } from './dialogs'
import { educationReply, getProviderPath } from './assistant'
const route = useRoute()
const router = useRouter()
const chatId = computed(() => String(route.params.id ?? ''))
const go = (path: string) => router.push(path)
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
const dialog = computed(() => dialogs.value.find((item) => item.id === chatId.value))
const messages = computed(() => dialog.value?.messages ?? [])
const input = ref('')
const status = ref<'ready' | 'submitted' | 'error'>('ready')
const navigating = ref(false)
const menuOpen = ref(false)
const collapsed = ref(false)
const failNext = ref(false)
const search = ref('')
const paletteOpen = ref(false)
const searchGroups = computed(() => [
  {
    id: 'history',
    label: 'Переписка в этом браузере',
    items: dialogs.value.map((item) => ({
      id: item.id,
      label: item.title,
      description: item.messages
        .filter((row) => row.role === 'user')
        .map((row) => row.parts[0]?.text)
        .join(' · ')
        .slice(0, 280),
      to: '/chat/' + item.id
    }))
  }
])
const action = ref<'rename' | 'delete' | null>(null)
const newTitle = ref('')
const visibleDialogs = computed(() =>
  dialogs.value.filter((item) =>
    item.title.toLocaleLowerCase().includes(search.value.trim().toLocaleLowerCase())
  )
)
function track(name: string) {
  document.dispatchEvent(new CustomEvent('template-action', { detail: { name } }))
}
const lessonTimes = ['Среда · 17:00', 'Суббота · 11:00']
const slotChoice = ref('')
const canSchedule = computed(() => {
  const latest = messages.value.filter((message) => message.role === 'assistant').at(-1)
  return latest?.schedule ?? scenarios.some((scenario) => scenario.reply === latest?.parts[0]?.text)
})
const providerPath = getProviderPath(import.meta.env.VITE_CHAT_ENDPOINT)
const mode = ref<'local' | 'device' | 'provider'>('local')
const modelChoices = [
  { label: 'Локальная памятка', value: 'local' },
  { label: 'Qwen на устройстве', value: 'device' },
  ...(providerPath ? [{ label: 'Подключённый ИИ', value: 'provider' }] : [])
]
let device: typeof import('./deviceChat') | undefined
const progress = ref('')
const partial = ref('')
const errorMessage = ref('')
watch(mode, (value) => {
  if (value !== 'device') device?.releaseDeviceModel()
})
const editing = ref('')
const editingText = ref('')
const files = ref<File[]>([])
const notice = ref('')
let controller: AbortController | undefined
async function messageText(question: string) {
  const file = files.value[0]
  if (!file) return question.trim()
  if (!/\.(txt|md)$/i.test(file.name) || file.size > 12 * 1024) {
    notice.value = 'Выберите текстовый файл .txt или .md размером до 12 КБ.'
    return ''
  }
  try {
    const text = (await file.text()).trim()
    if (text) return [question.trim(), file.name + '\n' + text].filter(Boolean).join('\n\n')
    notice.value = 'Текстовый файл пуст.'
  } catch {
    notice.value = 'Не удалось прочитать файл.'
  }
  return ''
}
async function copyReply(id: string) {
  const text = messages.value.find((row) => row.id === id)?.parts[0]?.text
  if (!text) return
  try {
    await navigator.clipboard.writeText(text)
    notice.value = 'Ответ скопирован.'
    track('response_copied')
  } catch {
    notice.value = 'Выделите текст ответа и скопируйте его вручную.'
  }
}
function vote(id: string, choice: 'up' | 'down') {
  const row = messages.value.find((item) => item.id === id)
  if (row) row.vote = row.vote === choice ? undefined : choice
}
function startEdit(id: string) {
  const row = messages.value.find((item) => item.id === id)
  if (!row || row.role !== 'user') return
  editingText.value = row.parts[0]?.text ?? ''
  editing.value = id
}
function revise(id: string, replacement?: string) {
  const target = dialog.value
  if (!target || status.value === 'submitted') return
  const index = target.messages.findIndex((item) => item.id === id)
  if (index < 0) return
  if (replacement !== undefined) {
    if (!replacement.trim() || target.messages[index]?.role !== 'user') return
    target.messages[index]!.parts = [{ type: 'text', text: replacement.trim() }]
    target.messages.splice(index + 1)
    if (index === 0) target.title = replacement.trim().slice(0, 48)
  } else {
    if (target.messages[index]?.role !== 'assistant') return
    target.messages.splice(index)
  }
  editing.value = ''
  slotChoice.value = ''
  delete target.lessonSlot
  void respond()
}
function confirmSlot() {
  if (!dialog.value || !lessonTimes.includes(slotChoice.value)) return
  dialog.value.lessonSlot = slotChoice.value
  track('lesson_slot_selected')
}
const history = ref<HTMLElement>()
let timer: ReturnType<typeof setTimeout> | undefined

function cancel() {
  clearTimeout(timer)
  controller?.abort()
  controller = undefined
  status.value = 'ready'
}
watch(chatId, () => {
  editing.value = ''
  notice.value = ''
  files.value = []
  slotChoice.value = ''
  cancel()
  input.value = ''
  menuOpen.value = false
  action.value = null
})
watch(
  () => messages.value.length,
  () => {
    if (history.value) history.value.scrollTop = history.value.scrollHeight
  },
  { flush: 'post' }
)
onBeforeUnmount(() => {
  cancel()
  device?.releaseDeviceModel()
})

async function respond() {
  const target = dialog.value
  if (!target || status.value === 'submitted') return
  const job = new AbortController()
  controller = job
  status.value = 'submitted'
  notice.value = ''
  progress.value = ''
  partial.value = ''
  errorMessage.value = ''
  const fail = failNext.value
  failNext.value = false
  try {
    let result
    if (mode.value === 'device') {
      device ??= await import('./deviceChat')
      const text = await device.deviceReply(target.messages, job.signal, (value) => { progress.value = value }, (value) => { partial.value = value })
      result = { text, schedule: false }
    } else if (mode.value === 'provider' && providerPath) {
      const response = await fetch(providerPath, {
        method: 'POST',
        credentials: 'same-origin',
        redirect: 'error',
        signal: AbortSignal.any([job.signal, AbortSignal.timeout(30000)]),
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messages: target.messages.map((row) => ({
            role: row.role,
            content: row.parts.map((part) => part.text).join('\n')
          }))
        })
      })
      if (!response.ok) throw new Error('Provider unavailable')
      const payload = await response.json()
      if (typeof payload.reply !== 'string' || !payload.reply.trim()) throw new Error('Empty reply')
      result = { text: payload.reply, schedule: false }
    } else {
      await new Promise<void>((resolve) => {
        timer = setTimeout(resolve, 650)
        job.signal.addEventListener('abort', () => resolve(), { once: true })
      })
      result = educationReply(
        target.messages.filter((row) => row.role === 'user').map((row) => row.parts[0]?.text ?? '')
      )
    }
    if (job.signal.aborted) return
    if (fail) throw new Error('Simulated failure')
    target.messages.push({
      id: crypto.randomUUID(),
      role: 'assistant',
      parts: [{ type: 'text', text: result.text }],
      schedule: result.schedule
    })
    status.value = 'ready'
  } catch (error) {
    if (!job.signal.aborted) {
      errorMessage.value = mode.value === 'device' && error instanceof Error ? error.message : ''
      status.value = 'error'
    }
  } finally {
    if (controller === job) controller = undefined
  }
}
async function send(question = input.value, preset = false) {
  if (navigating.value || status.value === 'submitted') return
  navigating.value = true
  const sourceId = chatId.value
  try {
    const text = await messageText(question)
    if (!text || chatId.value !== sourceId) return
    if (!chatId.value) {
      const id = crypto.randomUUID()
      dialogs.value.unshift({ id, title: text.slice(0, 48), messages: [] })
      await go('/chat/' + id)
    }
    if (!dialog.value) return
    dialog.value.messages.push({
      id: crypto.randomUUID(),
      role: 'user',
      parts: [{ type: 'text', text }]
    })
    if (preset) track('prompt_preset_selected')
    input.value = ''
    files.value = []
    void respond()
  } finally {
    navigating.value = false
  }
}
function clear() {
  editing.value = ''
  files.value = []
  notice.value = ''
  slotChoice.value = ''
  if (dialog.value) delete dialog.value.lessonSlot
  cancel()
  if (dialog.value) dialog.value.messages = []
  input.value = ''
}
async function applyAction() {
  const target = dialog.value
  if (!target) return
  if (action.value === 'delete') {
    cancel()
    await go('/')
    dialogs.value = dialogs.value.filter((item) => item.id !== target.id)
  } else if (newTitle.value.trim()) target.title = newTitle.value.trim()
  action.value = null
}
function rename() {
  newTitle.value = dialog.value?.title ?? ''
  action.value = 'rename'
}
</script>

<template>
  <B24DashboardGroup as="main" :persistent="false">
    <B24DashboardSidebar v-model:open="menuOpen" v-model:collapsed="collapsed" collapsible>
      <template #header="{ collapsed: compact }">
        <B24Button v-if="!compact" to="/" label="Методическая" color="air-tertiary-no-accent" />
        <B24DashboardSidebarCollapse
          aria-label="Свернуть или развернуть историю"
          class="hidden lg:inline-flex"
        />
      </template>
      <template #default="{ collapsed: compact }">
        <nav v-if="!compact" class="grid gap-3" aria-label="История диалогов">
          <B24Button label="Создать диалог" color="air-primary" to="/" @click="menuOpen = false" />
          <B24Input v-model="search" placeholder="Найти диалог" aria-label="Найти диалог" />
          <B24Button
            v-for="item in visibleDialogs"
            :key="item.id"
            :to="'/chat/' + item.id"
            :label="item.title"
            :aria-current="chatId === item.id ? 'page' : undefined"
            :color="chatId === item.id ? 'air-selection' : 'air-tertiary-no-accent'"
          />
          <p v-if="search && !visibleDialogs.length">Диалог не найден.</p>
        </nav>
      </template>
      <template #footer="{ collapsed: compact }"
        ><div v-if="!compact" class="grid gap-2">
          <TemplateTools />
          <details>
            <summary>Настройки демо</summary>
            <B24Switch v-model="failNext" label="Ошибка следующего ответа" />
            <B24Button v-if="dialog" label="Очистить историю" @click="clear" />
          </details>
          <B24Button
            color="air-tertiary-no-accent"
            to="https://www.bitrix24.ru/features/company/chat/"
            label="Возможности Битрикс24"
          />
          <B24Button
            color="air-tertiary-no-accent"
            to="https://calendar.templates.bx-shef.by/"
            label="Пример календаря: замеры и монтаж"
          /></div
      ></template>
    </B24DashboardSidebar>
    <B24DashboardPanel class="bg-(--ui-color-bg-content-primary)">
      <B24DashboardNavbar :as="{ title: 'span' }" :title="dialog?.title" :toggle="false">
        <template #toggle
          ><B24Button
            class="lg:hidden"
            aria-label="История диалогов"
            :icon="HamburgerIcon"
            :aria-expanded="menuOpen"
            @click="menuOpen = !menuOpen"
        /></template>
        <template #right
          ><B24Button
            size="sm"
            color="air-tertiary-no-accent"
            aria-label="Найти в переписке"
            title="Найти в переписке"
            :icon="SearchIcon"
            @click="paletteOpen = true" /><B24Button
            v-if="chatId"
            to="/"
            class="lg:hidden"
            size="sm"
            label="Новый"
            aria-label="Новый диалог" /><B24ColorModeButton /><B24DropdownMenu
            v-if="dialog"
            :items="[
              { label: 'Переименовать', onSelect: rename },
              { label: 'Удалить', onSelect: () => (action = 'delete') }
            ]"
          >
            <B24Button
              :icon="MoreIcon"
              aria-label="Действия с диалогом"
            /> </B24DropdownMenu
        ></template>
      </B24DashboardNavbar>
      <B24Container
        class="flex min-h-0 flex-1 flex-col w-full max-w-3xl py-5 gap-4"
        :class="messages.length ? '' : 'pt-[clamp(2rem,12svh,7rem)] lg:pt-[clamp(4rem,16vh,11rem)]'"
      >
        <p v-if="storageError" role="alert">Историю не удалось сохранить в браузере.</p>
        <template v-if="chatId && !dialog"
          ><h1>Диалог не найден.</h1>
          <B24Button to="/" label="Начать диалог"
        /></template>
        <template v-else>
          <h1 :class="messages.length ? 'sr-only' : 'text-3xl sm:text-4xl font-bold'">
            {{ messages.length ? dialog?.title : 'Диалоги учебного центра' }}
          </h1>
          <p v-if="!messages.length" class="max-w-xl text-pretty">
            Какой вопрос поступил в учебный центр? Опишите обращение своими словами или начните с
            примера.
          </p>
          <div v-if="messages.length" ref="history" class="flex-1 min-h-0 overflow-y-auto">
            <B24ChatMessages :messages="messages" :status="status"
              ><template #actions="{ message }">
                <template v-if="message.role === 'user'">
                  <div v-if="editing === message.id" class="grid gap-2 w-full">
                    <B24Textarea v-model="editingText" aria-label="Исправленный вопрос" />
                    <p class="text-sm">После сохранения ответы ниже будут построены заново.</p>
                    <div class="flex gap-2">
                      <B24Button
                        label="Сохранить вопрос"
                        size="xs"
                        :disabled="!editingText.trim()"
                        @click="revise(message.id, editingText)"
                      />
                      <B24Button label="Отмена" size="xs" color="air-secondary" @click="editing = ''" />
                    </div>
                  </div>
                  <B24Button
                    v-else
                    label="Изменить вопрос"
                    size="xs"
                    color="air-tertiary-no-accent"
                    :disabled="status === 'submitted'"
                    @click="startEdit(message.id)"
                  />
                </template>
                <div v-else class="flex flex-wrap gap-1">
                  <B24Button
                    label="Копировать"
                    size="xs"
                    color="air-tertiary-no-accent"
                    @click="copyReply(message.id)"
                  />
                  <B24Button
                    label="Полезно"
                    size="xs"
                    :aria-pressed="messages.find((row) => row.id === message.id)?.vote === 'up'"
                    color="air-tertiary-no-accent"
                    @click="vote(message.id, 'up')"
                  />
                  <B24Button
                    label="Не помогло"
                    size="xs"
                    :aria-pressed="messages.find((row) => row.id === message.id)?.vote === 'down'"
                    color="air-tertiary-no-accent"
                    @click="vote(message.id, 'down')"
                  />
                  <B24Button
                    v-if="messages.at(-1)?.id === message.id"
                    label="Повторить ответ"
                    size="xs"
                    color="air-tertiary-no-accent"
                    :disabled="status === 'submitted'"
                    @click="revise(message.id)"
                  />
                </div> </template
            ></B24ChatMessages>
            <B24PageCard
              v-if="dialog && (dialog.lessonSlot || canSchedule)"
              title="Учебный слот"
              class="chat-result mt-4"
            >
              <p v-if="dialog.lessonSlot" role="status">Занятие согласовано: {{ dialog.lessonSlot }}.</p>
              <template v-else>
                <B24RadioGroup v-model="slotChoice" :items="lessonTimes" legend="Время занятия в демо" />
                <B24Button
                  label="Закрепить время"
                  size="sm"
                  :disabled="!slotChoice"
                  @click="confirmSlot"
                />
              </template>
            </B24PageCard>
          </div>
          <p v-if="status === 'submitted'" role="status">{{ progress || 'Подготовка ответа…' }}</p>
          <p v-if="status === 'submitted' && partial" class="whitespace-pre-wrap">{{ partial }}</p>
          <B24Button
            v-if="status === 'ready' && messages.at(-1)?.role === 'user'"
            size="sm"
            label="Продолжить ответ"
            @click="respond"
          />
          <p v-if="status === 'error'" role="alert">Не удалось получить ответ. {{ errorMessage }}</p>
          <p v-if="notice" role="status">{{ notice }}</p>
          <B24ChatPrompt
            v-model="input"
            v-model:files="files"
            accept=".txt,.md"
            :multiple="false"
            :status="status"
            placeholder="Сообщение"
            @submit="send()"
          >
            <template #footer="{ open: openFile }">
              <div class="flex flex-wrap items-center gap-2">
                <B24Button
                  size="xs"
                  color="air-tertiary-no-accent"
                  label="Текстовый файл"
                  @click="openFile"
                />
                <B24Select
                  v-model="mode"
                  :items="modelChoices"
                  aria-label="Режим ответа"
                  :disabled="status === 'submitted'"
                />
                <span v-if="mode === 'device'" class="text-xs">При первой отправке браузер загрузит модель Qwen (429 МБ). Ответ формируется на устройстве.</span>
              </div>
            </template>
            <B24ChatPromptSubmit
              :status="status"
              color="air-primary"
              :disabled="navigating || (status === 'ready' && !input.trim() && !files.length)"
              :aria-label="
                status === 'submitted'
                  ? 'Отменить ответ'
                  : status === 'error'
                    ? 'Повторить ответ'
                    : 'Отправить'
              "
              @stop="cancel"
              @reload="respond"
            />
          </B24ChatPrompt>
          <div v-if="!messages.length" class="flex flex-wrap gap-2">
            <B24Button
              v-for="item in scenarios"
              :key="item.title"
              :label="item.title"
              size="sm"
              rounded
              color="air-secondary"
              @click="send(item.title, true)"
            />
          </div>
        </template>
      </B24Container>
    </B24DashboardPanel>
    <B24DashboardSearch
      v-model:open="paletteOpen"
      :groups="searchGroups"
      :color-mode="false"
      title="Поиск в переписке"
      placeholder="Название или вопрос ученика"
    />
    <B24Modal
      :open="!!action"
      :title="action === 'rename' ? 'Переименовать диалог' : 'Удалить диалог?'"
      @update:open="
        (open: boolean) => {
          if (!open) action = null
        }
      "
    >
      <template #body
        ><form class="grid gap-3" @submit.prevent="applyAction">
          <B24FormField v-if="action === 'rename'" label="Название диалога"
            ><B24Input v-model="newTitle" required
          /></B24FormField>
          <p v-else>Переписка исчезнет из истории этого браузера.</p>
          <B24Button
            :label="action === 'rename' ? 'Сохранить название' : 'Удалить переписку'"
            type="submit"
            :color="action === 'rename' ? 'air-primary' : 'air-primary-alert'"
          /></form
      ></template>
    </B24Modal>
  </B24DashboardGroup>
</template>

<style scoped>
@media (prefers-reduced-motion: no-preference) {
  .chat-result {
    animation: reveal-reply 180ms ease-out;
  }

  @keyframes reveal-reply {
    from {
      opacity: 0;
      transform: translateY(4px);
    }
    to {
      opacity: 1;
      transform: translateY(0);
    }
  }
}
</style>
