import { createHash, timingSafeEqual } from 'node:crypto'
import { anthropic } from '@ai-sdk/anthropic'
import { createDeepSeek } from '@ai-sdk/deepseek'
import { google } from '@ai-sdk/google'
import { createOpenAI, openai } from '@ai-sdk/openai'
import { createGateway, type LanguageModel, type ToolSet, type streamText } from 'ai'
import { HTTPError } from 'nitro'
import { GATEWAY_MODELS } from '../../shared/utils/models'
import { publicAccess } from './limits'

function supportsOpenAIReasoning(model: string) {
  return /^o[1-9](?:-|$)|^gpt-[5-9](?:[.-]|$)/.test(model)
}

function directModels() {
  const first = process.env.CHAT_MODEL || (process.env.CHAT_PROVIDER === 'deepseek' ? 'deepseek-flash' : 'gpt-4o-mini')
  return [...new Set([first, ...(process.env.CHAT_MODELS || '').split(',').map(model => model.trim()).filter(Boolean)])]
}

export function providerConfig() {
  const provider = process.env.CHAT_PROVIDER || 'openai'
  const direct = directModels()
  const gateway = Boolean(process.env.AI_GATEWAY_API_KEY)
  const github = Boolean(process.env.GITHUB_OAUTH_CLIENT_ID && process.env.GITHUB_OAUTH_CLIENT_SECRET)
  const models = [
    ...(process.env.CHAT_API_KEY || !gateway ? direct.map(value => ({
      label: value, value, webSearch: provider === 'openai',
      reasoning: provider !== 'openai' || supportsOpenAIReasoning(value)
    })) : []),
    ...(gateway ? GATEWAY_MODELS.filter(m => !process.env.CHAT_API_KEY || !direct.includes(m.value)).map(m => ({ ...m, webSearch: true, reasoning: true })) : [])
  ]
  return {
    provider, model: models[0]!.value, models, github, dictation: gateway && github,
    publicAccess: publicAccess(),
    configured: Boolean((process.env.CHAT_API_KEY || gateway) && (process.env.CHAT_OPERATOR_TOKEN || publicAccess()))
  }
}

export function verifyOperatorToken(provided: string) {
  const token = process.env.CHAT_OPERATOR_TOKEN
  if (!token || !provided) return false
  const hash = (value: string) => createHash('sha256').update(value).digest()
  return timingSafeEqual(hash(token), hash(provided))
}

/** Оператор с кодом идёт без лимитов; посетитель открытого демо (CHAT_PUBLIC_ACCESS=1) — в пределах лимитов. */
export function assertProviderAccess(authorized: boolean) {
  if (!providerConfig().configured) throw new HTTPError({ statusCode: 503, message: 'Администратор ещё не подключил модель на сервере.' })
  if (authorized) return 'operator' as const
  if (!publicAccess()) throw new HTTPError({ statusCode: 403, message: 'Введите код доступа к модели.' })
  return 'visitor' as const
}

export function chatProvider(requested: string | undefined, reasoning: boolean): {
  model: LanguageModel
  deepSeek?: boolean
  webSearch?: ToolSet[string]
  providerOptions?: Parameters<typeof streamText>[0]['providerOptions']
} {
  const config = providerConfig()
  const id = requested ?? config.model
  if (!config.models.some(m => m.value === id)) throw new HTTPError({ statusCode: 400, message: 'Модель отсутствует в списке сервера.' })

  if (process.env.CHAT_API_KEY && directModels().includes(id)) {
    const baseURL = process.env.CHAT_BASE_URL?.trim() || undefined
    if (config.provider === 'deepseek') {
      const client = createDeepSeek({
        apiKey: process.env.CHAT_API_KEY,
        baseURL
      })
      return {
        model: client(id),
        deepSeek: true,
        providerOptions: { deepseek: { thinking: { type: reasoning ? 'enabled' : 'disabled' } } }
      }
    }
    const client = createOpenAI({
      apiKey: process.env.CHAT_API_KEY,
      baseURL
    })
    return {
      model: config.provider === 'openai' ? client.responses(id) : client.chat(id),
      webSearch: config.provider === 'openai' ? client.tools.webSearch() : undefined,
      providerOptions: config.provider === 'openai' && supportsOpenAIReasoning(id)
        ? { openai: { reasoningEffort: reasoning ? 'low' : 'none', ...(reasoning && { reasoningSummary: 'detailed' }) } }
        : undefined
    }
  }

  const gateway = createGateway({ apiKey: process.env.AI_GATEWAY_API_KEY })
  const model = gateway(id)
  if (id.startsWith('anthropic/')) return {
    model, webSearch: anthropic.tools.webSearch_20250305(),
    providerOptions: { anthropic: { thinking: reasoning ? { type: 'adaptive', display: 'summarized' } : { type: 'disabled' } } }
  }
  if (id.startsWith('google/')) return {
    model, webSearch: google.tools.googleSearch({}),
    providerOptions: { google: { thinkingConfig: { includeThoughts: reasoning, thinkingLevel: 'low' } } }
  }
  return {
    model, webSearch: openai.tools.webSearch(),
    providerOptions: { openai: { reasoningEffort: reasoning ? 'low' : 'none', ...(reasoning && { reasoningSummary: 'detailed' }) } }
  }
}
