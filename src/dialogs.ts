import { ref, watch } from 'vue'

export interface Message {
  vote?: 'up' | 'down'
  schedule?: boolean
  id: string
  role: 'user' | 'assistant'
  parts: { type: 'text'; text: string }[]
}

interface Dialog {
  lessonSlot?: string
  id: string
  title: string
  messages: Message[]
}

const key = 'b24-chat-vue-dialogs-v1'
function readDialogs(): Dialog[] {
  try {
    const saved = JSON.parse(localStorage.getItem(key) ?? 'null')
    if (
      Array.isArray(saved) &&
      saved.every(
        (item) =>
          item &&
          typeof item.id === 'string' &&
          typeof item.title === 'string' &&
          Array.isArray(item.messages) &&
          item.messages.every(
            (message: Message) =>
              message &&
              ['user', 'assistant'].includes(message.role) &&
              Array.isArray(message.parts) &&
              message.parts.every((part) => part?.type === 'text' && typeof part.text === 'string')
          )
      )
    )
      return saved
  } catch {
    // Start with a local conversation when storage is unavailable.
  }
  return []
}

export const dialogs = ref(readDialogs())
export const storageError = ref(false)
watch(
  dialogs,
  (value) => {
    try {
      localStorage.setItem(key, JSON.stringify(value))
      storageError.value = false
    } catch {
      storageError.value = true
    }
  },
  { deep: true }
)
