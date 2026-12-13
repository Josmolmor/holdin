import { compile } from '@tailwindcss/node'
import { expect, test, type Page } from '@playwright/test'

/**
 * holdin/tailwind.css, compiled by real Tailwind v4 the way an app would
 * (`@import "holdin/tailwind.css"`), then applied in the browser: the hold
 * must draw in the color each class names.
 */
const CLASSES = ['hold-red-500', 'hold-brand', 'hold-primary', 'dark:hold-white', 'hold-[#123456]']

async function css() {
  const compiler = await compile(
    `@import "tailwindcss/theme.css";
     @import "tailwindcss/utilities.css";
     @import "holdin/tailwind.css";
     @custom-variant dark (&:where(.dark, .dark *));
     /* A custom color, and a shadcn-style one that points at a plain variable. */
     @theme inline {
       --color-brand: rgb(120, 40, 200);
       --color-primary: var(--primary);
     }
     :root { --primary: rgb(10, 120, 90); }`,
    { base: process.cwd(), onDependency() {} },
  )
  return compiler.build(CLASSES)
}

/** The color the hold draws in mid-press: the element's ::after, or the overlay's for inputs. */
async function drawn(page: Page, id: string) {
  const el = page.locator(`#${id}`)
  await el.scrollIntoViewIfNeeded()
  const box = (await el.boundingBox())!
  await page.mouse.move(box.x + 10, box.y + box.height / 2)
  await page.mouse.down()
  await page.waitForTimeout(300)
  const color = await page.evaluate((id) => {
    const host = document.querySelector<HTMLElement>('[popover]:popover-open') ?? document.getElementById(id)!
    return getComputedStyle(host, '::after').backgroundColor
  }, id)
  await page.mouse.move(2, 2)
  await page.mouse.up()
  await page.waitForTimeout(300)
  return color
}

test('hold-* utilities from holdin/tailwind.css set the hold color', async ({ page }, info) => {
  test.skip(info.project.name === 'mobile', 'Mouse test')
  await page.goto('/fixture.html')
  await page.addStyleTag({ content: await css() })
  await page.evaluate(() => {
    document.body.insertAdjacentHTML(
      'afterbegin',
      `<div id="tw">
        <button id="tw-red" class="hold-red-500">Red</button>
        <button id="tw-brand" class="hold-brand">Brand</button>
        <button id="tw-primary" class="hold-primary">Primary</button>
        <button id="tw-arbitrary" class="hold-[#123456]">Arbitrary</button>
        <button id="tw-dark" class="hold-red-500 dark:hold-white">Dark</button>
        <input id="tw-input" class="hold-brand" value="Input" />
      </div>`,
    )
    for (const el of document.querySelectorAll<HTMLElement>('#tw > *')) window.hold(el, { duration: 2000 })
  })

  const red = await page.evaluate(() => {
    const probe = document.createElement('i')
    probe.style.color = 'var(--color-red-500)'
    document.body.append(probe)
    const c = getComputedStyle(probe).color
    probe.remove()
    return c
  })
  expect(await drawn(page, 'tw-red')).toBe(red)
  expect(await drawn(page, 'tw-brand')).toBe('rgb(120, 40, 200)')
  expect(await drawn(page, 'tw-primary')).toBe('rgb(10, 120, 90)')
  expect(await drawn(page, 'tw-arbitrary')).toBe('rgb(18, 52, 86)')
  // Inputs draw in an overlay outside the element; the class still applies.
  expect(await drawn(page, 'tw-input')).toBe('rgb(120, 40, 200)')
  // Variants work: dark mode switches the hold color.
  expect(await drawn(page, 'tw-dark')).toBe(red)
  await page.evaluate(() => document.documentElement.classList.add('dark'))
  expect(await drawn(page, 'tw-dark')).toBe('rgb(255, 255, 255)')
})
