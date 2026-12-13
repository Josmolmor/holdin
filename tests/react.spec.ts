import { readFileSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'


async function press(page: Page, selector: string, ms: number) {
  await page.locator(selector).scrollIntoViewIfNeeded()
  await page.waitForTimeout(50)
  const box = (await page.locator(selector).boundingBox())!
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
  await page.mouse.down()
  await page.waitForTimeout(ms)
  await page.mouse.up()
  await page.waitForTimeout(80)
}

test.beforeEach(async ({ page }, info) => {
  test.skip(info.project.name === 'mobile', 'Mouse tests run on desktop')
  await page.goto('/')
})

test('the playground fill grows from the chosen edge', async ({ page }) => {
  await page.getByRole('radio', { name: 'From the bottom' }).click()
  await expect(page.locator('#playground .code')).toContainText('from="bottom"')
  const button = page.locator('#playground').getByRole('button', { name: 'Delete project' })
  await button.scrollIntoViewIfNeeded()
  const box = (await button.boundingBox())!
  await page.mouse.move(box.x + 10, box.y + 10)
  await page.mouse.down()
  await page.waitForTimeout(400)
  const clip = await button.evaluate((el) => getComputedStyle(el, '::after').clipPath)
  await page.mouse.up()
  // Only the top inset is non-zero mid-hold: the fill rises from the bottom.
  expect(clip).toMatch(/^inset\([\d.]+(%|px) 0px 0px\)$/)
})

test('the hero install: pick a package manager, hold the copy button to copy', async ({ page, context, browserName }) => {
  if (browserName === 'chromium') await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  await page.getByRole('tab', { name: 'pnpm' }).click()
  await expect(page.locator('.pm-row code')).toHaveText('pnpm add holdin')
  const box = page.locator('.pm-box')
  await press(page, '.pm-copy', 150)
  await expect(box).toHaveAttribute('data-state', 'idle')
  await press(page, '.pm-copy', 900)
  await expect(box).toHaveAttribute('data-state', 'copied')
  await expect(page.locator('.hero-install .hint')).toHaveText('Copied to your clipboard')
  if (browserName === 'chromium') expect(await page.evaluate(() => navigator.clipboard.readText())).toBe('pnpm add holdin')
})

test('the hero install copies with a keyboard hold on the copy button', async ({ page }) => {
  await page.locator('.pm-copy').focus()
  await page.keyboard.down('Space')
  await page.waitForTimeout(900)
  await page.keyboard.up('Space')
  await expect(page.locator('.pm-box')).toHaveAttribute('data-state', 'copied')
})

test('every usage tab is a complete snippet with its requirements', async ({ page }) => {
  for (const [tab, needle, note] of [
    ['React', "'use client'", 'React 18+'],
    ['Vue', 'v-hold', 'Vue 3.3+'],
    ['Svelte', 'use:hold', 'Svelte 5'],
    ['Solid', 'ref={hold()}', 'Solid 2'],
    ['HTML', 'https://esm.sh/holdin/auto', 'No build step'],
    ['JS', 'hold(button)', 'Any framework'],
  ] as const) {
    await page.locator('.usage').getByRole('radio', { name: tab }).check()
    await expect(page.locator('.usage .code')).toContainText(needle)
    await expect(page.locator('.usage-note')).toContainText(note)
  }
})

test('a Radix dropdown opens only after a hold, and the release does not pick an item', async ({ page }) => {
  await page.getByRole('button', { name: 'Dropdown', exact: true }).click()
  await press(page, '#menu-trigger', 150)
  await expect(page.getByRole('menu')).toHaveCount(0)
  await press(page, '#menu-trigger', 1100)
  await expect(page.getByRole('menu')).toBeVisible()
  await expect(page.locator('.pg-timeline')).toContainText('menu opened')
  await expect(page.locator('.pg-timeline')).not.toContainText('selected')
})

test('a Radix dropdown opens with a keyboard hold', async ({ page }) => {
  await page.getByRole('button', { name: 'Dropdown', exact: true }).click()
  await page.locator('#menu-trigger').scrollIntoViewIfNeeded()
  await page.waitForTimeout(50)
  await page.locator('#menu-trigger').focus()
  await page.keyboard.down('Enter')
  await page.waitForTimeout(1100)
  await page.keyboard.up('Enter')
  await expect(page.getByRole('menu')).toBeVisible()
})

test('a confirmed headless card ignores presses until it resets', async ({ page }) => {
  const pay = page.locator('.hl-pay')
  await press(page, '.hl-pay', 1500)
  await expect(pay).toHaveAttribute('aria-disabled', 'true')
  await expect(pay).toContainText('Payment sent')
  // Press again while "Payment sent" shows: no hold starts underneath it.
  const box = (await pay.boundingBox())!
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
  await page.mouse.down()
  await page.waitForTimeout(400)
  const during = await pay.evaluate((el) => [el.dataset.hold ?? 'idle', getComputedStyle(el).getPropertyValue('--hold-p')])
  await page.mouse.up()
  expect(during[0]).toBe('idle')
  expect(Number(during[1] || 0)).toBe(0)
  // Once it resets, holding works again.
  await expect(pay).not.toHaveAttribute('aria-disabled', 'true', { timeout: 2500 })
  await expect(pay).toContainText('Hold to pay')
})

test('the playground: steps grow with the duration, and a custom curve is editable by keyboard', async ({ page }) => {
  const code = page.locator('#playground .code')
  await page.getByRole('radio', { name: 'steps' }).check({ force: true })
  await page.locator('#pg-duration').fill('2000')
  await expect(code).toContainText('steps={8}')
  await page.locator('#pg-duration').fill('500')
  await expect(code).toContainText('steps={2}')
  await page.getByRole('radio', { name: 'custom', exact: true }).check({ force: true })
  await expect(code).toContainText('easing="cubic-bezier(0.4, 0, 0.2, 1)"')
  await page.getByRole('slider', { name: 'First control point' }).focus()
  await page.keyboard.press('Shift+ArrowRight')
  await expect(code).toContainText('easing="cubic-bezier(0.5, 0, 0.2, 1)"')
  await page.getByLabel('Curve values').fill('cubic-bezier(0.1, 0.2, 0.3, 0.4)')
  await expect(code).toContainText('easing="cubic-bezier(0.1, 0.2, 0.3, 0.4)"')
})

test('the playground: a sound file loads during the hold and plays on completion', async ({ page }) => {
  const code = page.locator('#playground .code')
  await page.getByRole('radio', { name: 'file', exact: true }).check({ force: true })
  await expect(code).toContainText('sound="/sounds/done.wav"')
  await page.evaluate(() => {
    const play = HTMLMediaElement.prototype.play
    ;(window as any).played = [] as string[]
    HTMLMediaElement.prototype.play = function () {
      ;(window as any).played.push(this.src.startsWith('blob:') ? 'blob' : new URL(this.src).pathname)
      return play.call(this)
    }
  })
  const loaded = page.waitForRequest('**/sounds/done.wav')
  const button = page.locator('#playground').getByRole('button', { name: 'Delete project' })
  await button.scrollIntoViewIfNeeded()
  const box = (await button.boundingBox())!
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
  await page.mouse.down()
  await loaded
  await page.waitForTimeout(1200)
  await page.mouse.up()
  expect(await page.evaluate(() => (window as any).played)).toEqual(['/sounds/done.wav'])
  // A visitor's own file goes into the code as typed.
  await page.getByLabel('Sound file URL').fill('https://example.com/ding.mp3')
  await expect(code).toContainText('sound="https://example.com/ding.mp3"')
  // A file from their computer plays from memory; the code shows it as a path on their site.
  await page.locator('.sound-file-pick input[type=file]').setInputFiles({
    name: 'ding.wav',
    mimeType: 'audio/wav',
    buffer: readFileSync(new URL('../demo/public/sounds/done.wav', import.meta.url)),
  })
  await expect(page.getByLabel('Sound file URL')).toHaveValue('ding.wav')
  await expect(code).toContainText('sound="/sounds/ding.wav"')
  await button.scrollIntoViewIfNeeded()
  const again = (await button.boundingBox())!
  await page.mouse.move(again.x + again.width / 2, again.y + again.height / 2)
  await page.mouse.down()
  await page.waitForTimeout(1200)
  await page.mouse.up()
  expect(await page.evaluate(() => (window as any).played)).toEqual(['/sounds/done.wav', 'blob'])
})

test('the playground: a custom color takes any CSS color, variables included', async ({ page }) => {
  const code = page.locator('#playground .code')
  await page.getByRole('radio', { name: 'Custom: any CSS color' }).check({ force: true })
  await expect(code).toContainText('color="var(--accent)"')
  const field = page.getByLabel('Custom color')
  await field.fill('oklch(0.63 0.24 17)')
  await expect(code).toContainText('color="oklch(0.63 0.24 17)"')
  await field.fill('not a color')
  await expect(field).toHaveAttribute('aria-invalid', 'true')
  // A variable resolves where the element is: the fill draws in this page's accent.
  await field.fill('var(--accent)')
  const button = page.locator('#playground').getByRole('button', { name: 'Delete project' })
  await button.scrollIntoViewIfNeeded()
  const box = (await button.boundingBox())!
  await page.mouse.move(box.x + 10, box.y + 10)
  await page.mouse.down()
  await page.waitForTimeout(300)
  const [drawn, accent] = await button.evaluate((el) => {
    const probe = document.createElement('i')
    probe.style.color = 'var(--accent)'
    document.body.append(probe)
    const accent = getComputedStyle(probe).color
    probe.remove()
    return [getComputedStyle(el, '::after').backgroundColor, accent]
  })
  await page.mouse.move(5, 5)
  await page.mouse.up()
  expect(drawn).toBe(accent)
})
