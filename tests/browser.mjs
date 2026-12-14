import assert from 'node:assert/strict'
import { chromium } from 'playwright'

const url = process.argv[2] || 'http://localhost:5173/'
const key = 'pomido.tasks.v1'
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] })
const errors = []

async function check(width, height, name, seed, test) {
  const label = `${width}×${height} / ${name}`
  const mobile = width < 600
  const tasks = seed.map((title, i) => ({ id: String(i), title, done: false }))
  const page = await browser.newPage({
    viewport: { width, height },
    isMobile: mobile,
    hasTouch: mobile,
    storageState: {
      cookies: [],
      origins: [
        { origin: new URL(url).origin, localStorage: [{ name: key, value: JSON.stringify(tasks) }] },
      ],
    },
  })
  page.setDefaultTimeout(6000)
  page.on('pageerror', (error) => errors.push(`${label}: ${error.stack || error}`))
  const input = page.locator('#create #title')
  const rows = page.locator('ul#tasks > li')
  const row = (title) => rows.filter({ hasText: title })
  const press = (button) => (mobile ? button.tap() : button.click())
  const saved = () => page.evaluate((k) => JSON.parse(localStorage.getItem(k)), key)
  const verify = async (entries) => {
    await input.waitFor()
    if (!entries.length) await rows.first().waitFor({ state: 'detached' })
    for (const [title, done] of entries) {
      await row(title).locator(`[role="checkbox"][aria-checked="${done}"]`).waitFor()
    }
    assert.equal(await rows.count(), entries.length)
    const data = await saved()
    assert.deepEqual(data.map((t) => [t.title, t.done]).sort(), [...entries].sort())
    assert.equal(new Set(data.map((t) => t.id)).size, entries.length)
    const overflow = await page.evaluate(async () => {
      await document.fonts.ready
      return document.documentElement.scrollWidth - document.documentElement.clientWidth
    })
    assert.ok(overflow <= 1, `Horizontal overflow: ${overflow}px`)
  }
  const reload = async (entries) => {
    await page.reload()
    await verify(entries)
  }
  try {
    await page.goto(url)
    assert.equal(await page.evaluate(() => innerWidth), width, 'Unexpected viewport width')
    await verify(seed.map((t) => [t, false]))
    await test({ page, input, row, rows, press, verify, reload })
    console.log('OK', label)
  } catch (error) {
    errors.push(`${label}: ${error.stack || error}`)
  } finally {
    await page.close()
  }
}

try {
  for (const [w, h] of [
    [1440, 900],
    [360, 800],
  ]) {
    await check(w, h, 'добавление', [], async ({ page, input, press, verify, reload }) => {
      await input.fill('    ')
      await input.press('Enter')
      await verify([])
      const literal = '<b>Тест</b> & "кавычки"'
      const long = 'Щ'.repeat(180)
      await input.fill('  ' + literal + '  ')
      await input.press('Enter')
      await verify([[literal, false]])
      assert.equal(await input.inputValue(), '')
      await input.fill(long)
      await press(page.locator('#create button[type="submit"]'))
      const both = [
        [literal, false],
        [long, false],
      ]
      await verify(both)
      await reload(both)
    })

    await check(w, h, 'отметка и возврат', ['Тест'], async ({ row, press, reload }) => {
      const box = row('Тест').getByRole('checkbox')
      await press(box)
      await reload([['Тест', true]])
      await press(box)
      await reload([['Тест', false]])
    })

    await check(w, h, 'удаление и отмена', ['Раз'], async ({ page, row, press, verify, reload }) => {
      async function remove() {
        if (w >= 600) await row('Раз').hover()
        await press(row('Раз').locator('button.delete'))
        await verify([])
      }
      await remove()
      await press(page.locator('#undo'))
      await reload([['Раз', false]])
      await remove()
      await reload([])
    })

    await check(w, h, 'быстрые действия', ['Первая', 'Вторая'], async ({ row, input, reload }) => {
      const box = row('Первая').getByRole('checkbox')
      for (let i = 0; i < 7; i++) await box.dispatchEvent('click')
      const added = ['Раз', 'Два', 'Три']
      for (const title of added) {
        await input.fill(title)
        await input.press('Enter')
      }
      await row('Вторая').locator('button.delete').dispatchEvent('click')
      await reload([['Первая', true], ...added.map((t) => [t, false])])
    })
  }
  await check(1280, 800, '3D, настройки и клавиатура', ['Финиш'], async ({ page, row, verify }) => {
    await page.waitForSelector('#friend.live')
    await page.locator('#sound').click()
    await page.locator('#theme').click()
    await page.locator('#friend').click()
    await page.getByText('Обнимаю!').waitFor()
    await row('Финиш').getByRole('checkbox').press('Space')
    await verify([['Финиш', true]])
    await page.getByText('Всё готово!').waitFor()
    await row('Финиш').locator('button.delete').press('Enter')
    assert.equal(await page.evaluate(() => document.activeElement.id), 'undo')
    await page.keyboard.press('Enter')
    await verify([['Финиш', true]])
    await page.reload()
    await page.locator('html[data-theme="dark"] #sound[aria-pressed="true"]').waitFor()
  })

  await check(320, 640, 'без WebGL и с ограничением анимаций', [], async ({ page, input, verify }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.addInitScript(() => {
      const get = HTMLCanvasElement.prototype.getContext
      HTMLCanvasElement.prototype.getContext = function (type, options) {
        return type === 'webgl2' ? null : get.call(this, type, options)
      }
    })
    await page.reload()
    await page.waitForSelector('canvas[hidden]', { state: 'attached' })
    assert.ok(await page.locator('#poster').evaluate((e) => e.naturalWidth > 0))
    await input.fill('Прогулка')
    await input.press('Enter')
    await verify([['Прогулка', false]])
  })
} finally {
  await browser.close()
}
if (errors.length) {
  console.error(errors.join('\n'))
  process.exitCode = 1
}
