import { timingSafeEqual, createHash } from 'node:crypto'
import { createOpenAI } from '@ai-sdk/openai'
import { HTTPError } from 'nitro'

export function providerConfig() {
  const provider = process.env.CHAT_PROVIDER || 'openai'
  const model = process.env.CHAT_MODEL || (provider === 'deepseek' ? 'deepseek-chat' : 'gpt-4o-mini')
  return {
    provider,
    model,
    webSearch: provider === 'openai',
    configured: Boolean(process.env.CHAT_API_KEY && process.env.CHAT_OPERATOR_TOKEN),
    github: Boolean(process.env.GITHUB_OAUTH_CLIENT_ID && process.env.GITHUB_OAUTH_CLIENT_SECRET)
  }
}

export function verifyOperatorToken(provided: string) {
  const token = process.env.CHAT_OPERATOR_TOKEN
  if (!token || !provided) return false
  const hash = (value: string) => createHash('sha256').update(value).digest()
  return timingSafeEqual(hash(token), hash(provided))
}

export function chatProvider(authorized: boolean) {
  const config = providerConfig()
  if (!config.configured) throw new HTTPError({ statusCode: 503, message: 'Администратор ещё не подключил модель на сервере.' })
  if (!authorized) throw new HTTPError({ statusCode: 403, message: 'Введите код доступа в меню чата.' })
  const client = createOpenAI({
    apiKey: process.env.CHAT_API_KEY,
    baseURL: process.env.CHAT_BASE_URL || (config.provider === 'deepseek' ? 'https://api.deepseek.com/v1' : undefined)
  })
  return {
    model: config.provider === 'openai' ? client.responses(config.model) : client.chat(config.model),
    webSearch: config.webSearch ? client.tools.webSearch() : undefined
  }
}
