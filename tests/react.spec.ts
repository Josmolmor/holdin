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
  await expect(page.locator('.pm-row code')).toHaveText('pnpm add holdit')
  const box = page.locator('.pm-box')
  await press(page, '.pm-copy', 150)
  await expect(box).toHaveAttribute('data-state', 'idle')
  await press(page, '.pm-copy', 900)
  await expect(box).toHaveAttribute('data-state', 'copied')
  await expect(page.locator('.hero-install .hint')).toHaveText('Copied to your clipboard')
  if (browserName === 'chromium') expect(await page.evaluate(() => navigator.clipboard.readText())).toBe('pnpm add holdit')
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
    ['HTML', 'https://esm.sh/holdit/auto', 'No build step'],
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
  await page.getByRole('radio', { name: 'custom' }).check({ force: true })
  await expect(code).toContainText('easing="cubic-bezier(0.4, 0, 0.2, 1)"')
  await page.getByRole('slider', { name: 'First control point' }).focus()
  await page.keyboard.press('Shift+ArrowRight')
  await expect(code).toContainText('easing="cubic-bezier(0.5, 0, 0.2, 1)"')
  await page.getByLabel('Curve values').fill('cubic-bezier(0.1, 0.2, 0.3, 0.4)')
  await expect(code).toContainText('easing="cubic-bezier(0.1, 0.2, 0.3, 0.4)"')
})
