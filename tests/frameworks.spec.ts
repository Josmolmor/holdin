import { expect, test, type Page } from '@playwright/test'

const log = (page: Page) => page.evaluate(() => (window as any).log as string[])
const call = (page: Page, fn: string, ...args: unknown[]) =>
  page.evaluate(([f, a]) => (window as any)[f as string](...(a as unknown[])), [fn, args] as const)

async function press(page: Page, selector: string, ms: number) {
  const box = (await page.locator(selector).boundingBox())!
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
  await page.mouse.down()
  await page.waitForTimeout(ms)
  await page.mouse.up()
  await page.waitForTimeout(60)
}

test.beforeEach(async ({ page }, info) => {
  test.skip(info.project.name === 'mobile', 'Mouse tests run on desktop')
  await page.goto('/frameworks.html')
})

for (const [name, selector] of [
  ['Vue directive', '#vue-btn'],
  ['Svelte action', '#svelte'],
  ['Svelte attachment', '#svelte5'],
  ['Solid ref directive', '#solid-btn'],
  ['HTML auto mode', '#auto'],
] as const) {
  test(`${name}: a click is held back, a hold clicks once`, async ({ page }) => {
    const id = selector.slice(1).replace('-btn', '')
    await press(page, selector, 60)
    expect(await log(page)).not.toContain(`click:${id}`)
    await press(page, selector, 600)
    expect((await log(page)).filter((x) => x === `click:${id}`)).toHaveLength(1)
  })
}

test('Vue: a changed binding updates the hold, unmounting removes it', async ({ page }) => {
  await call(page, 'setVueDuration', 1500)
  await page.waitForTimeout(50)
  await press(page, '#vue-btn', 600)
  expect(await log(page)).not.toContain('click:vue')
  await call(page, 'hideVue')
  await page.waitForTimeout(50)
  expect(await page.locator('#vue-btn').count()).toBe(0)
})

test('Svelte: update and destroy follow the action contract', async ({ page }) => {
  await page.evaluate(() => (window as any).svelteAction.update({ duration: 1500 }))
  await press(page, '#svelte', 600)
  expect(await log(page)).not.toContain('click:svelte')
  await page.evaluate(() => (window as any).svelteAction.destroy())
  expect(await page.locator('#svelte').getAttribute('data-hold')).toBeNull()
  await page.evaluate(() => (window as any).svelteDetach())
  expect(await page.locator('#svelte5').getAttribute('data-hold')).toBeNull()
})

test('Solid: the accessor stays reactive and the owner cleans up', async ({ page }) => {
  await call(page, 'setSolidDuration', 1500)
  await press(page, '#solid-btn', 600)
  expect(await log(page)).not.toContain('click:solid')
  await call(page, 'disposeSolid')
  expect(await page.locator('#solid-btn').getAttribute('data-hold')).toBeNull()
})

test('HTML auto mode: attributes, events, late elements and stopping', async ({ page }) => {
  await press(page, '#auto', 600)
  expect(await log(page)).toContain('holdcomplete:auto')
  // Attribute change is picked up.
  await page.locator('#auto').evaluate((el) => el.setAttribute('data-holdin-duration', '1500'))
  await page.waitForTimeout(50)
  await press(page, '#auto', 600)
  expect((await log(page)).filter((x) => x === 'click:auto')).toHaveLength(1)
  // Elements added later get the behavior.
  await call(page, 'addAuto')
  await page.waitForTimeout(50)
  await press(page, '#auto2', 60)
  expect(await log(page)).not.toContain('click:auto2')
  await press(page, '#auto2', 600)
  expect(await log(page)).toContain('click:auto2')
  // Removing the attribute, then stopping, undoes everything.
  await page.locator('#auto2').evaluate((el) => el.removeAttribute('data-holdin'))
  await page.waitForTimeout(50)
  expect(await page.locator('#auto2').getAttribute('data-hold')).toBeNull()
  await call(page, 'stopAuto')
  expect(await page.locator('#auto').getAttribute('data-hold')).toBeNull()
})

test('Web component: <hold-in> holds its child and emits events', async ({ page }) => {
  await press(page, '#wc', 60)
  expect(await log(page)).not.toContain('click:wc')
  await press(page, '#wc', 600)
  expect(await log(page)).toContain('click:wc')
  expect(await log(page)).toContain('holdcomplete:wc-wrap')
  // Attribute changes update the hold; removing the wrapper undoes it.
  await page.locator('#wc-wrap').evaluate((el) => el.setAttribute('duration', '1500'))
  await press(page, '#wc', 600)
  expect((await log(page)).filter((x) => x === 'click:wc')).toHaveLength(1)
  const btn = await page.locator('#wc-wrap').evaluate((el) => {
    const b = el.firstElementChild!
    el.replaceWith(b)
    return b.getAttribute('data-hold')
  })
  expect(btn).toBeNull()
})

test('React: a child that swallows its ref gets a clear warning; a native element does not', async ({ page }) => {
  await page.waitForTimeout(200)
  const warnings = await page.evaluate(() => (window as any).reactWarnings as string[])
  const ours = warnings.filter((w) => w.startsWith('holdin:'))
  expect(ours).toHaveLength(1)
  expect(ours[0]).toContain('forwardRef')
  expect(await page.locator('#react-ok-btn').getAttribute('data-hold')).toBe('idle')
  expect(await page.locator('#broken').getAttribute('data-hold')).toBeNull()
})

test('HTML auto mode: an element moved out of a scoped root is let go', async ({ page }) => {
  await call(page, 'stopAuto')
  const states = await page.evaluate(async () => {
    const root = document.createElement('div')
    const b = document.createElement('button')
    b.setAttribute('data-holdin', '')
    root.append(b)
    document.body.append(root)
    const stop = (window as any).auto(root)
    const before = b.getAttribute('data-hold')
    document.body.append(b)
    await new Promise((r) => setTimeout(r))
    const after = b.getAttribute('data-hold')
    stop()
    return [before, after]
  })
  expect(states).toEqual(['idle', null])
})

test('React 19: <Hold> runs the cleanup its child’s callback ref returns', async ({ page }) => {
  const refLog = () => page.evaluate(() => (window as any).refLog as string[])
  await expect.poll(refLog).toEqual(['attach'])
  await call(page, 'unmountCleanup')
  await expect.poll(refLog).toEqual(['attach', 'cleanup'])
})
