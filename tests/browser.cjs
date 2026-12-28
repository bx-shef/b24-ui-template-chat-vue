const assert = require('node:assert/strict')
const { chromium } = require('playwright')
const base = process.env.TEST_BASE_URL || 'http://127.0.0.1:4173'

async function verify(browser, width, colorScheme) {
  const context = await browser.newContext({
    viewport: { width, height: width === 320 ? 740 : width === 390 ? 844 : 900 },
    isMobile: width === 320,
    hasTouch: width === 320,
    colorScheme,
    permissions: ['clipboard-read', 'clipboard-write']
  })
  try {
    const page = await context.newPage()
    const errors = []
    await page.route(/^https:\/\/(?:api\.iconify\.design|api\.simplesvg\.com|api\.unisvg\.com)\//, route => {
      errors.push('Внешняя загрузка иконки: ' + route.request().url())
      return route.abort()
    })
    page.on('pageerror', error => errors.push(error.message))
    page.on('console', message => {
      if (message.type() === 'error') errors.push(message.text())
    })
    async function visit(path) {
      const response = await page.goto(base + path)
      assert.equal(response.status(), 200, path)
      await page.locator('#app:has(*)').waitFor({ state: 'attached' })
    }
    await visit('/')
    const air = await page.locator('.chat-suggestions .ui-btn').first().evaluate((button) => {
      const style = getComputedStyle(button)
      return [style.getPropertyValue('--ui-btn-color').trim(), style.getPropertyValue('--ui-color-design-outline-na-content').trim()]
    })
    assert.ok(air[1])
    assert.equal(air[0], air[1], 'Подсказки используют цвет текста Air без локальной перекраски')
    await page.getByRole('button', { name: 'Доступ к модели' }).locator('svg').waitFor()
    await page.getByRole('button', { name: 'Отправить', exact: true }).waitFor()
    assert.equal(await page.getByRole('button', { name: 'Диктовка', exact: true }).count(), 0)
    assert.equal(await page.locator('html').getAttribute('lang'), 'ru')
    assert.ok(await page.title())
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1))
    if (width === 320) {
      const suggestion = page.getByRole('button', { name: 'Как Битрикс24 помогает отделу продаж?', exact: true })
      // Measuring the untouched page matters: locator.tap() would silently scroll the overflow into view.
      const bounds = await suggestion.evaluate(el => {
        const box = el.getBoundingClientRect()
        const x = box.right - 6
        const y = box.top + box.height / 2
        const label = document.createRange()
        label.selectNodeContents(el.querySelector('[data-slot="labelInner"]'))
        const clipped = [...label.getClientRects()].some(line =>
          line.left < box.left || line.right > box.right || line.top < box.top || line.bottom > box.bottom
        )
        return { x, y, right: box.right, hit: el.contains(document.elementFromPoint(x, y)), clipped }
      })
      assert.ok(bounds.right <= width && bounds.hit && !bounds.clipped, JSON.stringify(bounds))
      assert.deepEqual(errors, [])
      await page.route('**/api/provider', async (route) => {
        const response = await route.fetch()
        await route.fulfill({ response, json: { ...(await response.json()), configured: true, publicAccess: true } })
      })
      const created = page.waitForResponse(response => response.request().method() === 'POST' && new URL(response.url()).pathname === '/api/chats')
      await page.touchscreen.tap(bounds.x, bounds.y)
      const response = await created
      assert.equal(response.status(), 200)
      const chat = await response.json()
      await page.waitForURL(url => url.pathname === '/chat/' + chat.id)
      console.log('PASS', width, colorScheme)
      return
    }
    await page.keyboard.press('Tab')
    assert.ok(await page.evaluate(() => document.activeElement !== document.body))
    const input = page.locator('textarea').first()
    await page.getByText(/Модель не подключена\. Отправка/).waitFor()
    await input.fill('Помоги составить план встречи')
    assert.equal(await input.inputValue(), 'Помоги составить план встречи')
    await input.press('Enter')
    await page.getByText('Администратору нужно подключить ИИ-провайдера в настройках Docker.').first().waitFor()
    assert.equal(new URL(page.url()).pathname, '/')
    const history = await page.request.get(base + '/api/chats')
    assert.equal(history.status(), 200)
    assert.deepEqual(await history.json(), [])
    await page.keyboard.press('Control+k')
    await page.getByRole('dialog').first().waitFor()
    await page.keyboard.press('Escape')
    if (width === 1440 && colorScheme === 'light') {
      const id = 'weather-icon-check'
      const conditions = ['cloud-sun', 'cloud-rain', 'cloud-fog']
      const output = {
        location: 'Минск', temperature: 10, temperatureHigh: 12, temperatureLow: 7,
        humidity: 85, windSpeed: 12, condition: { icon: 'i-lucide-cloud', text: 'Облачно' },
        dailyForecast: conditions.map((name, day) => ({ day: String(day + 1), high: 12, low: 7, condition: { icon: 'i-lucide-' + name } }))
      }
      await page.route('**/api/chats/' + id, route => route.fulfill({ json: {
        id, title: 'Архивный прогноз', isOwner: false, visibility: 'public',
        messages: [{ id: 'forecast', role: 'assistant', parts: [{ type: 'tool-weather', toolCallId: 'weather', state: 'output-available', input: {}, output }] }]
      } }))
      await visit('/chat/' + id)
      await page.getByText('Облачно', { exact: true }).waitFor()
      const card = page.getByText('Облачно', { exact: true }).locator('xpath=ancestor::div[contains(@class,"bg-gradient")][1]')
      const fallbacks = card.locator('svg.iconify--lucide')
      await fallbacks.nth(4).waitFor()
      const drawings = await fallbacks.evaluateAll(icons => icons.map(svg => svg.innerHTML))
      assert.equal(new Set(drawings).size, 5, 'Разные SVG для влажности, ветра и трёх состояний прогноза')
      assert.equal(await card.locator('svg.iconify--bx24').count(), 1, 'Архивное облако отображается знаком BX24')
    }
    assert.deepEqual(errors, [])
    console.log('PASS', width, colorScheme)
  } finally {
    await context.close()
  }
}

async function run() {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH })
  try {
    for (const width of [320, 390, 1440]) {
      for (const theme of ['light', 'dark']) await verify(browser, width, theme)
    }
  } finally {
    await browser.close()
  }
}

run().catch(error => { console.error(error); process.exitCode = 1 })
