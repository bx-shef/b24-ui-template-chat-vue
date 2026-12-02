import { Wllama, LoggerWithoutDebug } from '@wllama/wllama'
import wasmURL from '@wllama/wllama/esm/wasm/wllama.wasm?url'
import type { Message } from './dialogs'

const ggufURL =
  'https://huggingface.co/Qwen/Qwen2.5-0.5B-Instruct-GGUF/resolve/9217f5db79a29953eb74d5343926648285ec7e67/qwen2.5-0.5b-instruct-q4_0.gguf?download=true'
const contextSize = 1024
const maxReply = 128
const instruction =
  'You are a helpful assistant. Answer the current user in their language. Use the conversation for follow-up questions. Give a short, direct answer.'
let loaded: Wllama | undefined
let turn: Promise<void> = Promise.resolve()

async function load(signal: AbortSignal | undefined, report: (value: string) => void) {
  signal?.throwIfAborted()
  if (loaded) return loaded
  if (!window.isSecureContext || !navigator.storage?.getDirectory || typeof WebAssembly === 'undefined')
    throw new Error('Для модели нужны HTTPS, WebAssembly и локальное хранилище файлов браузера.')
  const engine = new Wllama(
    { default: wasmURL },
    { suppressNativeLog: true, logger: LoggerWithoutDebug, allowOffline: true }
  )
  report('Проверяем кэш и загружаем модель…')
  try {
    await engine.loadModelFromUrl(ggufURL, {
      n_ctx: contextSize,
      n_threads: 1,
      n_gpu_layers: 0,
      signal,
      progressCallback: ({ loaded: bytes, total }) => {
        if (signal?.aborted) return
        report(
          total && bytes >= total
            ? 'Готовим модель к первому ответу…'
            : 'Загрузка модели: ' +
                Math.floor(bytes / 1_000_000) +
                ' из ' +
                (total ? Math.ceil(total / 1_000_000) : 429) +
                ' МБ'
        )
      }
    })
    signal?.throwIfAborted()
    loaded = engine
    return engine
  } catch (error) {
    await engine.exit().catch(() => {})
    if (signal?.aborted) throw error
    throw new Error(
      'Не удалось загрузить модель. Проверьте соединение и свободное место в хранилище браузера, затем повторите.', { cause: error }
    )
  }
}

async function context(engine: Wllama, history: Message[]) {
  const conversation: { role: 'user' | 'assistant'; content: string }[] = []
  let budget = contextSize - maxReply - 96
  for (const item of [...history].reverse()) {
    const text = item.parts.map((part) => part.text).join('\n')
    if (!text.trim()) continue
    const count = (await engine.tokenize(text, { parseSpecial: false })).length + 8
    if (count > budget) {
      if (!conversation.length)
        throw new Error(
          'Сообщение слишком длинное для модели на устройстве. Сократите вопрос или вложение.'
        )
      break
    }
    conversation.unshift({ role: item.role, content: text })
    budget -= count
  }
  if (conversation[0]?.role === 'assistant') conversation.shift()
  return [{ role: 'system' as const, content: instruction }, ...conversation]
}

// Release WASM memory when the operator switches modes. The downloaded file stays in OPFS.
export function releaseDeviceModel() {
  turn = turn
    .then(async () => {
      const engine = loaded
      loaded = undefined
      if (engine) await engine.exit()
    })
    .catch(() => {})
}


export async function deviceReply(history: Message[], signal: AbortSignal, report: (value: string) => void, partial: (value: string) => void) {
  const work = turn.then(async () => {
    const engine = await load(signal, report)
    signal.throwIfAborted()
    report('Модель обрабатывает вопрос на устройстве…')
    const prompt = await context(engine, history)
    signal.throwIfAborted()
    const stream = await engine.createChatCompletion({
      messages: prompt,
      stream: true,
      abortSignal: signal,
      temperature: 0.1,
      max_tokens: maxReply
    })
    let answer = ''
    for await (const chunk of stream) {
      signal.throwIfAborted()
      answer += chunk.choices[0]?.delta.content ?? ''
      partial(answer)
    }
    if (!answer.trim()) throw new Error('Модель вернула пустой ответ.')
    return answer
  })
  turn = work.then(() => {}, () => {})
  return work
}
