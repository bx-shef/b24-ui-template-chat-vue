import assert from 'node:assert/strict'
import test from 'node:test'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createServerFixture } from './fixtures/server.mjs'

function browser(url, cookies = new Map()) {
  return async (path, method = 'GET', body, address) => {
    const headers = { cookie: [...cookies].map(([key, value]) => key + '=' + value).join('; ') }
    if (address) headers['x-forwarded-for'] = address
    if (method !== 'GET') {
      headers['x-csrf-token'] = cookies.get('csrf-token') || ''
      headers['content-type'] = 'application/json'
    }
    const response = await fetch(url + path, { method, headers, redirect: 'manual', body: body && JSON.stringify(body) })
    for (const raw of response.headers.getSetCookie()) {
      const pair = raw.split(';')[0]
      const delimiter = pair.indexOf('=')
      cookies.set(pair.slice(0, delimiter), pair.slice(delimiter + 1))
    }
    return response
  }
}

test('Nitro сохраняет файлы и права, вызывает выбранную модель, обменивает OAuth-код и выпускает токен для диктовки', async t => {
  const url = await createServerFixture(t)
  const owner = browser(url)
  const guest = browser(url)
  const settings = await (await owner('/api/provider')).json()
  assert.deepEqual(settings.models.map(m => m.value), [
    'first-model', 'second-model', 'anthropic/claude-haiku-5.5', 'google/gemini-3-flash', 'openai/gpt-5.6-luna'
  ])
  assert.equal(settings.dictation, true)
  assert.doesNotMatch(JSON.stringify(settings), /test-provider-key|test-gateway-key|test-client-secret/)

  const chat = await (await owner('/api/chats', 'POST', { input: 'Мой вопрос' })).json()
  const path = '/api/chats/' + chat.id
  const ask = body => owner(path, 'POST', { model: 'second-model', trigger: 'regenerate-message', ...body })
  assert.equal((await ask()).status, 403)
  assert.equal((await owner('/api/operator', 'POST', { token: 'test-access' })).status, 200)
  assert.equal((await ask({ model: 'not-in-allowlist' })).status, 400)
  const stream = await ask()
  assert.equal(stream.status, 200)
  assert.match(await stream.text(), /second-model/)
  const after = await (await owner(path)).json()
  assert.equal(after.title, 'Заголовок из модели')
  assert.equal(after.messages.at(-1).role, 'assistant')

  const file = { type: 'file', filename: 'план.gif', mediaType: 'image/gif', url: 'data:image/gif;base64,R0lGODlhAQABAAAAACw=' }
  const pdf = { type: 'file', filename: 'договор.pdf', mediaType: 'application/pdf', url: 'data:application/pdf;base64,JVBERi0xLjQK' }
  const message = { id: crypto.randomUUID(), role: 'user', parts: [{ type: 'text', text: 'Посмотри план' }, file, pdf] }
  const reply = await ask({ trigger: 'submit-message', message })
  assert.equal(reply.status, 200)
  assert.match(await reply.text(), /image_url/)
  const stored = await (await owner(path)).json()
  assert.deepEqual(stored.messages.find(m => m.id === message.id).parts.slice(1), [file, pdf])
  assert.equal((await guest(path)).status, 404)
  assert.equal((await owner('/api/chats/visibility/' + chat.id, 'PATCH', { visibility: 'public' })).status, 200)
  assert.equal((await (await guest(path)).json()).isOwner, false)
  assert.equal((await guest(path, 'DELETE')).status, 404)

  assert.equal((await owner('/api/transcription/token', 'POST', {})).status, 401)
  const start = await owner('/auth/github')
  const redirect = new URL(start.headers.get('location'))
  assert.equal(redirect.origin, 'https://github.com')
  assert.equal(redirect.searchParams.get('redirect_uri'), url + '/auth/github')
  const state = redirect.searchParams.get('state')
  assert.ok(state)
  assert.equal((await owner('/auth/github?code=test-callback&state=' + state)).headers.get('location'), '/')
  assert.equal((await (await owner('/api/session')).json()).user.username, 'test-user')
  assert.equal((await (await owner(path)).json()).isOwner, true)
  const voice = await owner('/api/transcription/token', 'POST', {})
  assert.equal(voice.status, 200)
  assert.equal((await voice.json()).token, 'test-temporary-voice-token')
  assert.equal((await owner('/api/session', 'DELETE', {})).status, 200)
  assert.equal((await (await owner('/api/session')).json()).user, undefined)
  assert.equal((await owner('/auth/github?code=test-callback&state=' + state)).status, 400)
})


test('В режиме OpenAI сервер вызывает Responses API и разрешает встроенный поиск', async t => {
  const owner = browser(await createServerFixture(t, 'openai'))
  const config = await (await owner('/api/provider')).json()
  assert.equal(config.models[0].webSearch, true)
  await owner('/api/operator', 'POST', { token: 'test-access' })
  const chat = await (await owner('/api/chats', 'POST', { input: 'Найди источник' })).json()
  const path = '/api/chats/' + chat.id
  const response = await owner(path, 'POST', { trigger: 'regenerate-message', model: 'first-model', webSearch: true })
  assert.equal(response.status, 200)
  const chunks = (await response.text()).split('\n').filter(line => line.startsWith('data: {')).map(line => JSON.parse(line.slice(6)))
  assert.equal(chunks.filter(chunk => chunk.type === 'text-delta').map(chunk => chunk.delta).join(''), 'Ответ Responses')
  const saved = await (await owner(path)).json()
  assert.equal(saved.title, 'Ответ Responses')
})

test('Ротация кода отзывает генерацию и диктовку в уже открытой сессии', async t => {
  const dataDir = await mkdtemp(join(tmpdir(), 'chat-rotation-'))
  try {
    const cookies = new Map()
    const owner = browser(await createServerFixture(t, 'deepseek', { dataDir }), cookies)
    await owner('/api/provider')
    await owner('/api/operator', 'POST', { token: 'test-access' })
    const login = await owner('/auth/github')
    const state = new URL(login.headers.get('location')).searchParams.get('state')
    await owner('/auth/github?code=test-callback&state=' + state)
    const session = await (await owner('/api/session')).json()
    assert.deepEqual(Object.keys(session).sort(), ['operator', 'user'])
    assert.equal(session.operator, true)
    const chat = await (await owner('/api/chats', 'POST', { input: 'Проверка сессии' })).json()
    const path = '/api/chats/' + chat.id
    const url = await createServerFixture(t, 'deepseek', { dataDir, token: 'updated-code' })
    const resumed = browser(url, cookies)
    assert.deepEqual(await (await resumed('/api/session')).json(), { ...session, operator: false })
    const history = { messages: [] }
    assert.equal((await resumed(path, 'POST', history)).status, 403)
    assert.equal((await resumed('/api/transcription/token', 'POST', {})).status, 403)
    const other = browser(url)
    await other('/api/provider')
    assert.equal((await other(path, 'POST', history)).status, 404)
    assert.equal((await resumed('/api/operator', 'POST', { token: 'updated-code' })).status, 200)
    assert.equal((await resumed(path, 'POST', history)).status, 400)
    assert.equal((await resumed(path, 'POST', { text: 'я'.repeat(3_150_000) })).status, 413)
    assert.equal((await resumed('/api/transcription/token', 'POST', {})).status, 200)
  } finally {
    await rm(dataDir, { recursive: true, force: true })
  }
})

test('открытое демо отвечает без кода и ограничивает запросы, длину и сбои модели', async t => {
  const url = await createServerFixture(t, 'deepseek', {
    token: '',
    env: {
      CHAT_PUBLIC_ACCESS: '1', AI_GATEWAY_API_KEY: '', CHAT_LIMIT_VISITOR_PER_HOUR: '3', CHAT_LIMIT_STAND_PER_DAY: '6',
      CHAT_LIMIT_PROMPT_CHARS: '50', CHAT_LIMIT_CHAT_MESSAGES: '6'
    }
  })
  const visitor = address => {
    const call = browser(url)
    const ready = call('/api/provider')
    return async (path, method, body) => { await ready; return call(path, method, body, address) }
  }
  const settings = await (await browser(url)('/api/provider')).json()
  assert.equal(settings.configured, true)
  assert.equal(settings.publicAccess, true)
  assert.doesNotMatch(JSON.stringify(settings), /test-provider-key/)
  async function ask(call, input, status = 200) {
    const created = await call('/api/chats', 'POST', { input })
    if (created.status !== 200) return created
    const chat = await created.json()
    const response = await call('/api/chats/' + chat.id, 'POST', { model: 'first-model', trigger: 'regenerate-message' })
    assert.equal(response.status, status, input)
    response.chatId = chat.id
    return response
  }
  const first = visitor('203.0.113.1')
  const answered = await ask(first, 'Вопрос без кода')
  assert.match(await answered.text(), /text-delta/)
  const stored = await (await first('/api/chats/' + answered.chatId)).json()
  assert.match(JSON.stringify(stored.messages.at(-1).parts), /first-model Вопрос без кода/)
  assert.equal((await ask(first, 'я'.repeat(51))).status, 413)
  assert.equal((await first('/api/chats', 'POST', { input: 'я'.repeat(51) })).status, 413)
  // Вложение посетителю не принимается: оно пишется в базу и уходит провайдеру мимо лимита длины.
  const own = await (await first('/api/chats', 'POST', { input: 'Для вложения' })).json()
  const gif = { type: 'file', filename: 'a.gif', mediaType: 'image/gif', url: 'data:image/gif;base64,R0lGODlhAQABAAAAACw=' }
  const withFile = await first('/api/chats/' + own.id, 'POST', { model: 'first-model', trigger: 'submit-message', message: { id: crypto.randomUUID(), role: 'user', parts: [{ type: 'text', text: 'Смотри' }, gif] } })
  assert.equal(withFile.status, 400)
  await ask(first, 'Второй')
  await ask(first, 'Третий')
  const denied = await ask(first, 'Четвёртый', 429)
  assert.match((await denied.json()).message, /предел демо/)
  assert.ok(Number(denied.headers.get('retry-after')) > 0)
  await ask(visitor('203.0.113.2'), 'Другой посетитель')
  const failed = await (await ask(visitor('203.0.113.3'), 'ПУСТОЙ БАЛАНС')).text()
  assert.match(failed, /Баланс ключа провайдера исчерпан/)
  assert.doesNotMatch(failed, /Insufficient|test-provider-key/)
  await ask(visitor('203.0.113.4'), 'Шестой за сутки')
  assert.match((await (await ask(visitor('203.0.113.5'), 'Седьмой', 429)).json()).message, /Дневной лимит/)
})

test('открытое демо: длина разговора, ключи адреса и сеанса, обход оператором, тайм-аут провайдера', async t => {
  const url = await createServerFixture(t, 'deepseek', {
    token: 'operator-code',
    env: {
      CHAT_PUBLIC_ACCESS: '1', AI_GATEWAY_API_KEY: '', CHAT_LIMIT_VISITOR_PER_HOUR: '2', CHAT_LIMIT_STAND_PER_DAY: '100',
      CHAT_LIMIT_CHAT_MESSAGES: '4', CHAT_LIMIT_MODEL_TIMEOUT_MS: '1500'
    }
  })
  const visitor = address => {
    const call = browser(url)
    const ready = call('/api/provider')
    return async (path, method, body) => { await ready; return call(path, method, body, address) }
  }
  async function ask(call, input, status = 200) {
    const { id } = await (await call('/api/chats', 'POST', { input })).json()
    const response = await call('/api/chats/' + id, 'POST', { model: 'first-model', trigger: 'regenerate-message' })
    assert.equal(response.status, status, input)
    // Ответ дочитываем: сообщение модели сохраняется, когда поток закончился
    if (status === 200) await response.clone().text()
    return { id, response }
  }
  const submit = async (call, id, text, status) => {
    const message = { id: crypto.randomUUID(), role: 'user', parts: [{ type: 'text', text }] }
    const response = await call('/api/chats/' + id, 'POST', { model: 'first-model', trigger: 'submit-message', message })
    assert.equal(response.status, status, text)
    if (status === 200) await response.clone().text()
    return response
  }
  // Длина разговора: второй вопрос помещается (4 сообщения), третий — 409, и квота на него не списывается.
  const first = visitor('203.0.113.1')
  const { id } = await ask(first, 'Первый')
  await submit(first, id, 'Второй', 200)
  const full = await submit(first, id, 'Третий', 409)
  assert.match((await full.json()).message, /не больше 4 сообщений/)
  // Тот же адрес с новым сеансом лимит не обходит: два ответа уже потрачены.
  assert.match((await (await ask(visitor('203.0.113.1'), 'Новый сеанс', 429)).response.json()).message, /предел демо/)
  // Без адреса действует ключ сеанса.
  const bare = visitor()
  await ask(bare, 'Раз')
  await ask(bare, 'Два')
  await ask(bare, 'Три', 429)
  // Стирание ответа перед повтором не проходит при исчерпанном лимите, и ответ остаётся.
  const stored = await (await first('/api/chats/' + id)).json()
  const answer = stored.messages.find(m => m.role === 'assistant')
  assert.equal((await first('/api/chats/messages/' + id, 'DELETE', { messageId: answer.id, type: 'regenerate' })).status, 429)
  assert.equal((await (await first('/api/chats/' + id)).json()).messages.length, stored.messages.length)
  // Оператор с кодом идёт без лимитов даже в открытом режиме.
  const operator = visitor('203.0.113.1')
  assert.equal((await operator('/api/operator', 'POST', { token: 'operator-code' })).status, 200)
  for (const text of ['О1', 'О2', 'О3']) await ask(operator, text)
  // Провайдер молчит дольше предела: поток сообщает об ошибке.
  const silent = await ask(visitor('203.0.113.9'), 'ЗАВИСАНИЕ')
  const text = await silent.response.text()
  assert.match(text, /"type":"error"/)
  assert.match(text, /Модель не ответила вовремя/)
})

test('DeepSeek передаёт русское размышление и учитывает выключатель', async t => {
  const url = await createServerFixture(t, 'deepseek', { token: '', env: { CHAT_PUBLIC_ACCESS: '1' } })
  const call = browser(url)
  await call('/api/provider')
  for (const reasoning of [true, false]) {
    const created = await call('/api/chats', 'POST', { input: 'Проверь размышление' })
    assert.equal(created.status, 200)
    const { id } = await created.json()
    const result = await call('/api/chats/' + id, 'POST', { model: 'first-model', trigger: 'regenerate-message', reasoning })
    assert.equal(result.status, 200)
    const stream = await result.text()
    assert.equal(stream.includes('Нужно сравнить варианты.'), reasoning)
    assert.doesNotMatch(stream, /I should compare the options/)
    const answer = stream.split('\n')
      .filter(line => line.startsWith('data: {'))
      .map(line => JSON.parse(line.slice(6)))
      .filter(part => part.type === 'text-delta')
      .map(part => part.delta).join('')
    assert.equal(answer, 'first-model Проверь размышление')
  }
})
