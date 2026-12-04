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
    await page.getByRole('button', { name: 'Доступ к модели' }).locator('svg').waitFor()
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
    await input.fill('Помоги составить план встречи')
    assert.equal(await input.inputValue(), 'Помоги составить план встречи')
    const history = await page.request.get(base + '/api/chats')
    assert.equal(history.status(), 200)
    assert.deepEqual(await history.json(), [])
    await page.keyboard.press('Control+k')
    await page.getByRole('dialog').first().waitFor()
    await page.keyboard.press('Escape')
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
