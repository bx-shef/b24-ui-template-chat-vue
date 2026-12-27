<script setup lang="ts">
import { ref, computed, watch, onMounted } from 'vue'
import { $fetch } from 'ofetch'
import { useChat } from '@ai-sdk/vue'
import { APICallError, DefaultChatTransport } from 'ai'
import { toFileUIParts } from '@bxshefby/b24ui-nuxt/utils/ai'
import type { UIMessage } from 'ai'
import type { ChatPromptQueueItem } from '@bxshefby/b24ui-nuxt'
import { useModels } from '../../composables/useModels'
import { useChats } from '../../composables/useChats'
import { useCsrf } from '../../composables/useCsrf'
import { useRoute } from 'vue-router'
import ChatMessageContent from '../../components/chat/message/MessageContent.vue'
import ChatMessageActions from '../../components/chat/message/MessageActions.vue'
import ChatVisibility from '../../components/chat/ChatVisibility.vue'
import ChatTitle from '../../components/chat/ChatTitle.vue'
import ChatIndicator from '../../components/chat/Indicator.vue'
import Navbar from '../../components/Navbar.vue'
import ChatPrompt from '../../components/chat/Prompt.vue'
import { useChatSettings } from '../../composables/useChatSettings'
import type { Vote } from '../../../server/utils/drizzle'

const route = useRoute<'/chat/[id]'>()
const toast = useToast()
const { model } = useModels()
const { webSearch, reasoning } = useChatSettings()
const { fetchChats, chats } = useChats()
const { csrf, headerName } = useCsrf()

const data = await $fetch(`/api/chats/${route.params.id}`).catch(() => null)

const isOwner = computed(() => data?.isOwner ?? false)
const visibility = ref<'public' | 'private'>(data?.visibility ?? 'private')
const title = ref<string | null>(data?.title ?? null)

watch(() => chats.value.find(c => c.id === data?.id)?.label, (label) => {
  if (label && label !== 'Без названия') {
    title.value = label
  }
})

const votes = ref<Vote[]>([])
if (isOwner.value) {
  $fetch(`/api/chats/votes/${route.params.id}`).then((v) => {
    votes.value = v
  }).catch(() => {})
}

const input = ref('')

// Последний вид запроса: отказ сервера до сохранения нового вопроса нужно отличать от сбоя повтора
let lastTrigger = ''
let pendingRetry: { id: string, saved: boolean } | undefined
let pendingEdit: { history: typeof messages.value, id: string, text: string } | undefined
const editDraft = ref<string>()

const { messages, status, error, sendMessage, regenerate, stop, clearError } = useChat({
  id: data?.id,
  messages: data?.messages,
  transport: new DefaultChatTransport({
    api: `/api/chats/${data?.id}`,
    headers: { [headerName]: csrf() },
    prepareSendMessagesRequest: ({ body, messages, trigger }) => ({ body: {
      ...body,
      trigger: (lastTrigger = trigger),
      ...(trigger === 'submit-message' && { message: messages[messages.length - 1] }),
      model: model.value,
      webSearch: webSearch.value,
      reasoning: reasoning.value
    } })
  }),
  onData: (dataPart) => {
    if (dataPart.type === 'data-replaced' && pendingRetry && dataPart.data === pendingRetry.id) pendingRetry.saved = true
    if (dataPart.type === 'data-chat-title') {
      fetchChats()
    }
  }
})

// AI SDK устанавливает статус error только после вызова onError.
// В этот момент clearError уже может вернуть поле в состояние ready.
let queuePaused = false
const failure = ref<{ description: string, restore: string, retry: 'draft' | 'answer' | null }>()
function restoreQuestion() {
  if (!failure.value?.restore) return
  input.value = [input.value, failure.value.restore].filter(Boolean).join('\n')
  failure.value = undefined
}

watch(error, (cause) => {
  if (!cause) return
  const http = APICallError.isInstance(cause) ? cause : undefined
  let description = cause.message
  if (http?.responseBody) {
    try {
      const body = JSON.parse(http.responseBody)
      if (typeof body?.message === 'string') description = body.message
    } catch {
      // Ответ прокси может быть обычным текстом.
    }
  }

  const last = messages.value[messages.value.length - 1]
  let restore = ''
  let retry: 'draft' | 'answer' | null = pendingRetry || pendingEdit ? null : 'answer'
  if (pendingEdit && http) {
    messages.value = pendingEdit.history
    editDraft.value = pendingEdit.text
    editingMessageId.value = pendingEdit.id
    pendingEdit = undefined
    queuePaused = true
    clearError()
  } else if (http?.statusCode && http.statusCode >= 400 && http.statusCode < 500
    && lastTrigger === 'submit-message' && last?.role === 'user') {
    const text = last.parts.flatMap(part => part.type === 'text' ? [part.text] : []).join('\n')
    if (input.value || files.value.length) restore = text
    else {
      input.value = text
      retry = 'draft'
    }
    messages.value = messages.value.slice(0, -1)
    queuePaused = true
    clearError()
  }

  failure.value = {
    description: /[а-яё]/i.test(description) ? description : 'Не удалось получить ответ. Попробуйте ещё раз.',
    restore,
    retry: restore ? null : retry
  }
})

const files = ref<File[]>([])

// Set while the files of a message are read, `status` only leaves `ready` once `sendMessage` runs
const sending = ref(false)

async function send(text: string, attached: File[] = []) {
  sending.value = true
  try {
    // Inlined as data URLs, an app with large files would upload them first and send their URLs
    if (attached.length + Number(Boolean(text.trim())) > 8 || attached.reduce((total, file) => total + file.size, 0) > 4_490_000) {
      throw new Error('До восьми частей сообщения, до 4,49 МБ вложений суммарно.')
    }
    const parts = await toFileUIParts(attached)
    sendMessage(text.trim() ? { text, files: parts } : { files: parts })
  } finally {
    sending.value = false
  }
}

async function retryAnswer() {
  if (status.value === 'submitted' || status.value === 'streaming' || pendingRetry || pendingEdit) return
  const last = messages.value[messages.value.length - 1]
  if (!last) return
  // A transport error can occur before the server has stored this question.
  // Reuse its ID and parts instead of regenerating the previous exchange.
  if (lastTrigger === 'submit-message' && last.role === 'user') {
    await sendMessage({ messageId: last.id, parts: last.parts })
  } else {
    await regenerate()
  }
}

async function handleSubmit(e?: Event) {
  e?.preventDefault()

  const text = input.value
  const submitted = files.value
  if ((!text.trim() && !submitted.length) || sending.value) return

  // Cleared before the files are read, so a second submit meanwhile has nothing to send
  input.value = ''
  files.value = []

  try {
    queuePaused = false
    await send(text, submitted)
  } catch (cause) {
    input.value = text
    files.value = submitted
    failure.value = { description: cause instanceof Error ? cause.message : 'Не удалось прочитать вложения', restore: '', retry: 'draft' }
  }
}

// Messages sent while a response streams wait here, `UChatPrompt` queues a submit while the chat is busy
const queue = ref<ChatPromptQueueItem[]>([])

async function sendNext() {
  if (sending.value) return

  const next = queue.value.shift()
  if (!next) return

  try {
    await send(next.text, next.files)
  } catch {
    // Back at the front of the queue, sending it again is up to the user
    queue.value.unshift(next)
    toast.add({
      description: 'Не удалось прочитать вложения',
      icon: 'i-bx24-outline-alert',
      color: 'air-primary-alert'
    })
  }
}

watch(status, (value) => {
  if (value === 'submitted' || value === 'streaming') failure.value = undefined
  if (value === 'ready' && !queuePaused) {
    sendNext()
  }
})

// A queued message picked to be sent now is at the front of the queue, it goes out once the current response stops
function onSend() {
  if (status.value === 'submitted' || status.value === 'streaming') {
    stop()
  } else {
    queuePaused = false
    sendNext()
  }
}

const editingMessageId = ref<string | null>(null)

function startEdit(message: UIMessage) {
  if (editingMessageId.value) return

  editDraft.value = undefined
  editingMessageId.value = message.id
}

function cancelEdit() {
  editingMessageId.value = null
}

async function saveEdit(message: UIMessage, text: string) {
  if (status.value === 'submitted' || status.value === 'streaming' || pendingEdit) return
  if (status.value === 'error') clearError()
  pendingEdit = { history: messages.value.slice(), id: message.id, text }
  editingMessageId.value = null
  try {
    await sendMessage({ text, messageId: message.id }, { body: { edit: true } })
  } finally {
    pendingEdit = undefined
  }
}

async function regenerateMessage(message: UIMessage) {
  if (pendingRetry || status.value === 'submitted' || status.value === 'streaming') return
  const history = messages.value.slice()
  const last = history[history.length - 1]
  if (!last) return
  pendingRetry = { id: message.id, saved: false }
  queuePaused = true
  try {
    await regenerate({ messageId: message.id, body: { retry: { answer: message.id, last: last.id } } })
  } finally {
    const saved = pendingRetry.saved
    pendingRetry = undefined
    if (saved) {
      queuePaused = false
      sendNext()
    } else {
      messages.value = history
      clearError()
    }
  }
}

function getVote(messageId: string) {
  const vote = votes.value.find(v => v.messageId === messageId)
  if (!vote) return null
  return !!vote.isUpvoted
}

async function vote(message: UIMessage, isUpvoted: boolean) {
  const snapshot = votes.value.map(v => ({ ...v }))
  const toggling = getVote(message.id) === isUpvoted
  const next = toggling ? null : isUpvoted

  votes.value = next === null
    ? votes.value.filter(v => v.messageId !== message.id)
    : [
        ...votes.value.filter(v => v.messageId !== message.id),
        { chatId: data!.id, messageId: message.id, isUpvoted: next }
      ]

  try {
    await $fetch(`/api/chats/votes/${data!.id}`, {
      method: 'POST',
      headers: { [headerName]: csrf() },
      body: next === null ? { messageId: message.id } : { messageId: message.id, isUpvoted: next }
    })
  } catch {
    votes.value = snapshot
    toast.add({
      description: 'Не удалось сохранить оценку',
      icon: 'i-bx24-outline-alert',
      color: 'air-primary-alert'
    })
  }
}

onMounted(() => {
  if (isOwner.value && data?.messages?.length === 1) {
    regenerate()
  }
})
</script>

<template>
  <B24DashboardPanel
    v-if="data?.id"
    id="chat"
    class="relative min-h-0"
    :b24ui="{ body: 'p-0 sm:p-0 overscroll-none scroll-pt-(--ui-header-height)' }"
  >
    <template #header>
      <Navbar>
        <template #title>
          <ChatTitle
            :chat-id="data!.id"
            :title="title"
            :is-owner="isOwner"
            @update:title="title = $event"
          />
        </template>

        <ChatVisibility
          v-if="isOwner"
          :chat-id="data!.id"
          :visibility="visibility"
          @update:visibility="visibility = $event"
        />
      </Navbar>
    </template>

    <template #body>
      <B24Container class="conversation-width flex-1 flex flex-col gap-4 sm:gap-6">
        <B24ChatMessages
          should-auto-scroll
          :messages="messages"
          :status="status"
          :class="['pt-(--ui-header-height)', !isOwner && 'pb-4 sm:pb-6']"
          :b24ui="{ footer: 'pt-4 sm:pt-6' }"
        >
          <template #indicator>
            <div class="flex items-center gap-1.5">
              <ChatIndicator />

              <B24ChatShimmer
                text="Думаю…"
                class="text-sm"
              />
            </div>
          </template>

          <template #files="{ message, parts }">
            <B24ChatAttachment
              v-for="(part, index) in parts"
              :key="`${message.id}-${index}`"
              :name="part.filename"
              :type="part.mediaType"
              :url="part.url"
            />
          </template>

          <template #content="{ message, streaming }">
            <ChatMessageContent
              :message="message"
              :streaming="streaming"
              :editing="isOwner && editingMessageId === message.id"
              :edit-draft="editingMessageId === message.id ? editDraft : undefined"
              :edit-busy="status === 'submitted' || status === 'streaming'"
              @save="saveEdit"
              @cancel-edit="cancelEdit"
            />
          </template>

          <template
            v-if="isOwner"
            #actions="{ message }"
          >
            <ChatMessageActions
              :message="message"
              :streaming="status === 'streaming' && message.id === messages[messages.length - 1]?.id"
              :editing="editingMessageId === message.id"
              :vote="getVote(message.id)"
              @edit="startEdit"
              @regenerate="regenerateMessage"
              @vote="vote"
            />
          </template>

          <template
            v-if="isOwner"
            #footer
          >
            <div v-if="failure" role="alert" class="flex flex-wrap items-center gap-2 rounded-lg bg-default p-3 text-sm text-highlighted">
              <span class="min-w-0 break-words">{{ failure.description }}</span>
              <B24Button v-if="failure.restore" label="Добавить отклонённый вопрос в поле" @click="restoreQuestion" />
              <B24Button
                v-else-if="failure.retry === 'draft'"
                label="Повторить"
                :disabled="sending || (!input.trim() && !files.length)"
                @click="handleSubmit()"
              />
              <B24Button v-else-if="failure.retry === 'answer'" label="Повторить" @click="retryAnswer" />
            </div>
            <ChatPrompt
              v-model="input"
              v-model:files="files"
              v-model:queue="queue"
              :status="status"
              :error="error"
              class="[view-transition-name:chat-prompt] rounded-b-none backdrop-blur-sm"
              @submit="handleSubmit"
              @send="onSend"
              @stop="stop()"
              @reload="retryAnswer"
            />
          </template>
        </B24ChatMessages>
      </B24Container>
    </template>
  </B24DashboardPanel>

  <B24Container
    v-else
    class="flex-1 flex flex-col gap-4 sm:gap-6"
  >
    <B24Error
      :error="{ statusMessage: 'Чат не найден', statusCode: 404 }"
      class="min-h-full"
    >
      <template #links>
        <B24Button
          to="/"
          size="lg"
          label="На главную"
        />
      </template>
    </B24Error>
  </B24Container>
</template>
