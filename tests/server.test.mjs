import assert from 'node:assert/strict'
import test from 'node:test'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createServerFixture } from './fixtures/server.mjs'

function browser(url, cookies = new Map()) {
  return async (path, method = 'GET', body) => {
    const headers = { cookie: [...cookies].map(([key, value]) => key + '=' + value).join('; ') }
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
