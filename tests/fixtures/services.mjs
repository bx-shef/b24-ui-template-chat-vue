// Runs only in the child process started by server.test.mjs.
import assert from 'node:assert/strict'
const requestFetch = globalThis.fetch

globalThis.fetch = async (input, options) => {
  const request = new Request(input, options)
  const url = new URL(request.url)
  if (url.hostname === 'api.github.com' && url.pathname === '/user') {
    assert.equal(request.headers.get('authorization'), 'token test-oauth-token')
    return Response.json({ id: 42, login: 'test-user', name: 'Тест', avatar_url: '' })
  }
  if (url.hostname === 'github.com' && url.pathname === '/login/oauth/access_token') {
    const body = new URLSearchParams(await request.text())
    assert.equal(body.get('code'), 'test-callback')
    assert.equal(body.get('client_secret'), 'test-client-secret')
    return Response.json({ access_token: 'test-oauth-token' })
  }
  if (url.hostname === 'ai-gateway.vercel.sh' && url.pathname === '/v1/realtime/client-secrets') {
    assert.equal(request.headers.get('authorization'), 'Bearer test-gateway-key')
    const body = await request.json()
    assert.equal(JSON.stringify(body).includes('openai/gpt-live-transcribe'), true)
    return Response.json({ token: 'test-temporary-voice-token', expiresAt: Math.floor(Date.now() / 1000) + 300 })
  }
  if (url.hostname === 'provider.test' && url.pathname === '/v1/responses') {
    assert.equal(request.headers.get('authorization'), 'Bearer test-provider-key')
    const body = await request.json()
    const item = { type: 'message', id: 'msg_fixture', role: 'assistant', content: [{ type: 'output_text', text: 'Ответ Responses', annotations: [] }] }
    const response = { id: 'resp_fixture', model: body.model, created_at: 1, output: [item] }
    if (!body.stream) return Response.json(response)
    assert.ok(body.tools.some(tool => tool.type === 'web_search'))
    const events = [
      { type: 'response.created', response },
      { type: 'response.output_item.added', output_index: 0, item },
      { type: 'response.output_text.delta', output_index: 0, item_id: item.id, delta: 'Ответ Responses' },
      { type: 'response.output_item.done', output_index: 0, item },
      { type: 'response.completed', response }
    ]
    return new Response(events.map(event => 'data: ' + JSON.stringify(event) + '\n\n').join(''), { headers: { 'Content-Type': 'text/event-stream' } })
  }
  if (url.hostname === 'provider.test' && url.pathname === '/v1/chat/completions') {
    assert.equal(request.headers.get('authorization'), 'Bearer test-provider-key')
    const body = await request.json()
    if (!body.stream && body.messages.some(message => JSON.stringify(message.content).includes('I should compare the options.'))) {
      assert.equal(body.thinking?.type, 'disabled')
      return Response.json({
        id: 'translation', created: 1, model: body.model, choices: [{ index: 0, finish_reason: 'stop', message: {
          role: 'assistant', content: 'Нужно сравнить варианты.'
        } }]
      })
    }
    if (!body.stream) return Response.json({
      id: 'title', created: 1, model: body.model, choices: [{ index: 0, finish_reason: 'stop', message: { role: 'assistant', content: 'Заголовок из модели' } }]
    })
    const parts = body.messages.at(-1).content
    if (body.max_tokens ?? body.max_completion_tokens) globalThis.__maxTokens = body.max_tokens ?? body.max_completion_tokens
    if (JSON.stringify(parts).includes('ЗАВИСАНИЕ')) return new Promise((_, reject) => {
      request.signal.addEventListener('abort', () => reject(request.signal.reason), { once: true })
    })
    if (JSON.stringify(parts).includes('ПУСТОЙ БАЛАНС')) return Response.json({ error: { message: 'Insufficient Balance' } }, { status: 402 })
    const reply = typeof parts === 'string' ? parts : parts.map(part => part.text || part.type).join(' ')
    const chunk = {
      id: 'completion', model: body.model, created: 1, object: 'chat.completion.chunk',
      choices: [{ index: 0, delta: { role: 'assistant', content: body.model + ' ' + reply,
        ...(reply.includes('Проверь размышление') && body.thinking?.type === 'enabled'
          ? { reasoning_content: 'I should compare the options.' }
          : {})
      }, finish_reason: 'stop' }]
    }
    return new Response('data: ' + JSON.stringify(chunk) + '\n\ndata: [DONE]\n\n', { headers: { 'Content-Type': 'text/event-stream' } })
  }
  if (url.hostname === 'localhost' || url.hostname === '127.0.0.1') return requestFetch(input, options)
  throw new Error('Непредусмотренный внешний запрос к ' + url.origin)
}
