// Run against the production build using the same Playwright installation as browser.cjs.
const assert = require('node:assert/strict')
const test = require('node:test')
const { chromium } = require('playwright')

async function waitForStream(response) {
  let timer
  try {
    const failure = await Promise.race([
      response.finished(),
      new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error('Поток ответа не завершился за 30 секунд')), 30000)
      })
    ])
    assert.equal(failure, null)
  } finally {
    clearTimeout(timer)
  }
}

test('Выбор модели, OAuth, диктовка с микрофоном и отправка изображения', { timeout: 90000 }, async t => {
  const { createServerFixture } = await import('./fixtures/server.mjs')
  const url = await createServerFixture(t)
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH,
    args: ['--no-sandbox', '--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream']
  })
  t.after(() => browser.close())
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, permissions: ['microphone'] })

  // Use the real OAuth start/callback, cookies and popup. Replace only the external consent screen.
  await context.route('**/auth/github', async route => {
    const start = await route.fetch({ maxRedirects: 0 })
    const consent = new URL(start.headers().location)
    const callback = new URL(consent.searchParams.get('redirect_uri'))
    callback.searchParams.set('state', consent.searchParams.get('state'))
    callback.searchParams.set('code', 'test-callback')
    await route.fulfill({ status: 302, headers: { ...start.headers(), location: callback.href } })
  })

  let frames = 0
  await context.routeWebSocket(/ai-gateway/, socket => {
    socket.onMessage(data => {
      if (Buffer.isBuffer(data)) {
        frames++
        return
      }
      const { type } = JSON.parse(data)
      if (type === 'transcription-stream.start') {
        socket.send(JSON.stringify({ type: 'stream-start', warnings: [] }))
        socket.send(JSON.stringify({ type: 'transcript-partial', text: 'Проба' }))
      }
      if (type === 'transcription-stream.audio-done') {
        socket.send(JSON.stringify({ type: 'transcript-final', text: 'Проба диктовки' }))
        socket.send(JSON.stringify({ type: 'finish', text: 'Проба диктовки', segments: [] }))
      }
    })
  })

  const page = await context.newPage()
  const requests = []
  page.on('request', request => {
    if (request.method() === 'POST' && /^\/api\/chats\/[^/]+$/.test(new URL(request.url()).pathname)) requests.push(request.postDataJSON())
  })
  const errors = []
  await page.route(/^https:\/\/(?:api\.iconify\.design|api\.simplesvg\.com|api\.unisvg\.com)\//, route => {
    errors.push('Внешняя загрузка иконки: ' + route.request().url())
    return route.abort()
  })
  page.on('pageerror', error => errors.push(error.message))
  await page.goto(url)
  const draft = page.locator('textarea').first()
  await draft.fill('Черновик без доступа')
  await draft.press('Enter')
  await page.getByText('Введите код в окне «Доступ к модели».').waitFor()
  assert.deepEqual(await (await page.request.get(url + '/api/chats')).json(), [])
  assert.equal(await draft.inputValue(), 'Черновик без доступа')
  await draft.fill('')
  await page.getByRole('button', { name: 'Доступ к модели' }).click()
  await page.getByLabel('Код доступа к модели').fill('invalid-code')
  await page.getByRole('button', { name: 'Подключиться' }).click()
  await page.getByText('Не удалось подтвердить код доступа.').waitFor()
  await page.getByLabel('Код доступа к модели').fill('test-access')
  await page.getByRole('button', { name: 'Подключиться' }).click()
  await page.getByRole('dialog').waitFor({ state: 'hidden' })

  await page.getByLabel('Выбрать модель').click()
  assert.equal(await page.getByRole('option').count(), 5)
  await page.getByRole('option', { name: 'second-model' }).click()
  await page.getByRole('button', { name: 'Войти через GitHub' }).click()
  await page.getByRole('button', { name: 'Тест' }).waitFor()

  await page.getByRole('button', { name: 'Диктовка', exact: true }).click()
  await page.getByRole('button', { name: 'Завершить диктовку' }).waitFor()
  await page.waitForFunction(() => document.querySelector('textarea').placeholder === 'Проба')
  for (let i = 0; !frames && i < 100; i++) await new Promise(resolve => setTimeout(resolve, 50))
  assert.ok(frames > 0, 'Микрофон передал PCM-кадры через WebSocket')
  await page.getByRole('button', { name: 'Завершить диктовку' }).click()
  await page.waitForFunction(() => document.querySelector('textarea').value === 'Проба диктовки')
  await page.locator('textarea').press('Enter')
  await page.getByText('second-model Проба диктовки', { exact: true }).waitFor()

  const current = page.locator('a[aria-current="page"]:visible')
  await current.first().waitFor()
  assert.deepEqual(await current.evaluateAll(links => links.map(link => link.pathname)), [new URL(page.url()).pathname])

  await page.getByLabel('Параметры сообщения').click()
  const choosing = page.waitForEvent('filechooser')
  await page.getByText('Прикрепить файлы', { exact: true }).click()
  const file = { name: 'план.gif', mimeType: 'image/gif', buffer: Buffer.from('R0lGODlhAQABAAAAACw=', 'base64') }
  await (await choosing).setFiles(file)
  await page.getByText(file.name, { exact: true }).waitFor()
  await page.locator('textarea').fill('Смотри')
  await page.locator('textarea').press('Enter')
  await page.getByText('second-model image_url Смотри', { exact: true }).waitFor()
  await page.reload()
  await page.getByText(file.name, { exact: true }).waitFor()
  assert.equal((await page.getByLabel('Выбрать модель').innerText()).trim(), 'second-model')
  await page.getByRole('button', { name: 'Изменить сообщение' }).first().click()
  await page.locator('textarea').first().fill('Другой вопрос')
  await page.getByRole('button', { name: 'Сохранить' }).click()
  await page.getByText('second-model Другой вопрос', { exact: true }).waitFor()
  const retry = page.waitForResponse(response => response.request().method() === 'POST' && response.url().endsWith(new URL(page.url()).pathname.replace('/chat/', '/api/chats/')))
  await page.getByRole('button', { name: 'Повторить ответ' }).last().click()
  assert.equal((await retry).status(), 200)
  assert.ok(requests.some(body => body.trigger === 'submit-message' && body.message.role === 'user'))
  assert.equal(requests.at(-1).trigger, 'regenerate-message')
  assert.equal('message' in requests.at(-1), false)
  assert.ok(requests.every(body => !('messages' in body)))
  assert.deepEqual(errors, [])
})

test('В открытом демо можно продолжить текстом после попытки вставить файл', { timeout: 90000 }, async t => {
  const { createServerFixture } = await import('./fixtures/server.mjs')
  const url = await createServerFixture(t, 'deepseek', { env: { CHAT_PUBLIC_ACCESS: '1', AI_GATEWAY_API_KEY: '' } })
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH })
  t.after(() => browser.close())
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } })
  await page.goto(url)
  const input = page.locator('textarea').first()
  await input.fill('Вопрос')
  await input.press('Enter')
  await page.getByText('first-model Вопрос', { exact: true }).waitFor()
  await page.getByLabel('Параметры сообщения', { exact: true }).click()
  const item = page.getByRole('menuitem', { name: /В демо только текст/ })
  await item.waitFor()
  assert.ok(await item.isDisabled())
  await page.keyboard.press('Escape')
  await input.fill('Текст без вложения')
  await input.evaluate(el => {
    const data = new DataTransfer()
    data.items.add(new File(['test'], 'demo.png', { type: 'image/png' }))
    el.dispatchEvent(new ClipboardEvent('paste', { bubbles: true, clipboardData: data, cancelable: true }))
    for (const type of ['dragover', 'drop']) {
      const event = new DragEvent(type, { bubbles: true, dataTransfer: data, cancelable: true })
      el.dispatchEvent(event)
      if (!event.defaultPrevented) throw new Error(type + ' could open a file')
    }
  })
  assert.equal(await input.inputValue(), 'Текст без вложения')
  assert.equal(await page.getByText('demo.png', { exact: true }).count(), 0)
  await input.press('Enter')
  await page.getByText('first-model Текст без вложения', { exact: true }).waitFor()

  // The same public server also accepts sessions with an operator grant.
  const granted = await page.evaluate(async () => {
    const csrf = document.cookie.split('; ').find(value => value.startsWith('csrf-token=')).split('=')[1]
    const response = await fetch('/api/operator', {
      method: 'POST',
      headers: { 'x-csrf-token': csrf, 'content-type': 'application/json' },
      body: JSON.stringify({ token: 'test-access' })
    })
    return response.status
  })
  assert.equal(granted, 200)
  await page.reload()
  await page.getByLabel('Параметры сообщения', { exact: true }).click()
  const attach = page.getByRole('menuitem', { name: /Прикрепить файлы/ })
  await attach.waitFor()
  assert.ok(await attach.isEnabled())
})

test('После 413 и 503 повтор сохраняет исправленный вопрос и его идентификатор', { timeout: 90000 }, async t => {
  const { createServerFixture } = await import('./fixtures/server.mjs')
  const origin = await createServerFixture(t, 'deepseek', { env: { CHAT_PUBLIC_ACCESS: '1', AI_GATEWAY_API_KEY: '' } })

  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH })
  t.after(() => browser.close())
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } })
  await page.goto(origin)
  const input = page.locator('textarea').first()
  await input.fill('Первый вопрос')
  await input.press('Enter')
  await page.getByText('first-model Первый вопрос', { exact: true }).first().waitFor()

  const long = 'я'.repeat(2001)
  const submissions = []
  page.on('request', request => {
    if (request.method() === 'POST' && request.url().endsWith(new URL(page.url()).pathname.replace('/chat/', '/api/chats/'))) {
      submissions.push(request.postDataJSON().trigger)
    }
  })
  const rejected = page.waitForResponse(response => response.status() === 413)
  await input.fill(long)
  await input.press('Enter')
  await rejected
  await page.waitForFunction(text => {
    const field = document.querySelector('textarea')
    return field?.value === text && !field.disabled
  }, long)
  const retryDraft = page.getByRole('alert').getByRole('button', { name: 'Повторить', exact: true })
  await retryDraft.waitFor()
  await input.fill('Короткий вопрос')
  const endpoint = new URL(page.url()).pathname.replace('/chat/', '/api/chats/')
  let attempted
  await page.route('**' + endpoint, route => {
    attempted = route.request().postDataJSON().message
    return route.fulfill({ status: 503, json: { message: 'Временный сбой' } })
  }, { times: 1 })
  await retryDraft.click()
  await page.getByText('Временный сбой').waitFor()
  const accepted = page.waitForRequest(request => request.method() === 'POST' && request.url().endsWith(endpoint))
  await retryDraft.click()
  assert.deepEqual((await accepted).postDataJSON().message, attempted)
  await retryDraft.waitFor({ state: 'hidden' })
  await page.getByText('first-model Короткий вопрос', { exact: true }).first().waitFor()
  assert.deepEqual(submissions, ['submit-message', 'submit-message', 'submit-message'])
  await page.reload()
  await page.getByText('Короткий вопрос', { exact: true }).waitFor()
  assert.equal(await page.getByText(long, { exact: true }).count(), 0)
})

test('Отказ в правке сохраняет историю, принятая правка заменяет продолжение', { timeout: 90000 }, async t => {
  const { createServerFixture } = await import('./fixtures/server.mjs')
  const origin = await createServerFixture(t, 'deepseek', { env: { CHAT_PUBLIC_ACCESS: '1', AI_GATEWAY_API_KEY: '' } })

  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH })
  t.after(() => browser.close())
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } })
  await page.goto(origin)
  const input = page.locator('textarea').first()
  await input.fill('Первый вопрос')
  await input.press('Enter')
  await page.getByText('first-model Первый вопрос', { exact: true }).first().waitFor()

  await input.fill('Второй вопрос')
  const posted = page.waitForResponse(r => r.request().method() === 'POST' && r.url().includes('/api/chats/'))
  await input.press('Enter')
  await waitForStream(await posted)
  await page.getByText('first-model Второй вопрос', { exact: true }).first().waitFor()
  const api = new URL(page.url()).pathname.replace('/chat/', '/api/chats/')
  const history = () => page.evaluate(async path => (await (await fetch(path)).json()).messages, api)
  const before = await history()
  assert.equal(before.length, 4)
  const deletes = []
  page.on('request', req => {
    if (req.method() === 'DELETE') deletes.push(req.url())
  })
  const edit = page.getByRole('button', { name: 'Изменить сообщение' }).first()
  const save = page.getByRole('button', { name: 'Сохранить' })
  await edit.click()
  const long = 'я'.repeat(2001)
  await page.locator('textarea').first().fill(long)
  const rejected = page.waitForResponse(response => response.status() === 413)
  await save.click()
  await rejected
  await save.waitFor()
  assert.equal(await page.locator('textarea').first().inputValue(), long)
  assert.deepEqual(await history(), before)
  await page.reload()
  await page.getByText('Второй вопрос', { exact: true }).first().waitFor()
  assert.deepEqual(await history(), before)
  await edit.click()
  await page.locator('textarea').first().fill('Правка')
  const accepted = page.waitForResponse(r => r.request().method() === 'POST' && r.url().endsWith(api))
  await save.click()
  await waitForStream(await accepted)
  await page.getByText('first-model Правка', { exact: true }).first().waitFor()
  await page.reload()
  await page.getByText('Правка', { exact: true }).first().waitFor()
  const after = await history()
  assert.equal(after.length, 2)
  assert.equal(after[0].id, before[0].id)
  assert.equal(after[0].parts[0].text, 'Правка')
  assert.equal(after[1].role, 'assistant')
  assert.notEqual(after[1].id, before[1].id)
  assert.deepEqual(deletes, [])
})

test('Повтор ответа сохраняет историю при отказе и заменяет продолжение только после успеха', { timeout: 90000 }, async t => {
  const { createServerFixture } = await import('./fixtures/server.mjs')
  const origin = await createServerFixture(t, 'deepseek', { env: { CHAT_PUBLIC_ACCESS: '1', AI_GATEWAY_API_KEY: '' } })

  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH })
  t.after(() => browser.close())
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } })
  await page.goto(origin)
  const input = page.locator('textarea').first()
  await input.fill('Первый вопрос')
  await input.press('Enter')
  await page.getByText('first-model Первый вопрос', { exact: true }).first().waitFor()

  await input.fill('Второй вопрос')
  const posted = page.waitForResponse(r => r.request().method() === 'POST' && r.url().includes('/api/chats/'))
  await input.press('Enter')
  await waitForStream(await posted)
  await page.getByText('first-model Второй вопрос', { exact: true }).first().waitFor()
  const api = new URL(page.url()).pathname.replace('/chat/', '/api/chats/')
  const history = () => page.evaluate(async path => (await (await fetch(path)).json()).messages, api)
  const before = await history()
  assert.equal(before.length, 4)
  const deletes = []
  page.on('request', req => {
    if (req.method() === 'DELETE') deletes.push(req.url())
  })

  const retry = page.getByRole('button', { name: 'Повторить ответ' }).first()
  await page.route('**' + api, route => route.fulfill({ status: 503, json: { message: 'Тестовый сбой' } }), { times: 1 })
  const rejected = page.waitForResponse(response => response.status() === 503)
  await retry.click()
  await rejected
  await page.getByText('Второй вопрос', { exact: true }).first().waitFor()
  assert.deepEqual(await history(), before)
  await page.reload()
  await page.getByText('Второй вопрос', { exact: true }).first().waitFor()
  assert.deepEqual(await history(), before)

  // Chromium can discard an SSE body before CDP reads it. Observe a clone
  // of this retry in the page and let the chat consume the original stream.
  await page.evaluate(path => {
    const original = window.fetch
    window.fetch = async (input, init) => {
      const response = await original.call(window, input, init)
      const method = init?.method ?? (input instanceof Request ? input.method : 'GET')
      if (method === 'POST' && response.url === new URL(path, location.origin).href) {
        window.fetch = original
        window.retryStream = response.clone().text()
      }
      return response
    }
  }, api)
  const accepted = page.waitForResponse(r => r.request().method() === 'POST' && r.url().endsWith(api))
  await retry.click()
  const response = await accepted
  assert.equal(response.status(), 200)
  assert.deepEqual(response.request().postDataJSON().retry, { answer: before[1].id, last: before[3].id })
  await page.waitForFunction(() => Boolean(window.retryStream), null, { timeout: 5000 })
  assert.match(await page.evaluate(() => window.retryStream), /data-replaced/)
  await retry.waitFor()
  assert.equal(await page.getByText('Второй вопрос', { exact: true }).count(), 0)
  await page.reload()
  await retry.waitFor()
  const after = await history()
  assert.equal(after.length, 2)
  assert.deepEqual(after[0], before[0])
  assert.equal(after[1].role, 'assistant')
  assert.notEqual(after[1].id, before[1].id)
  assert.deepEqual(deletes, [])
})
