import { expect, test, type Page } from '@playwright/test'

/**
 * Every visual combination, one test each:
 * component → feedback → curve → trigger → completion effect → early-release style.
 *
 * Each test makes one early release and one full hold, and checks that every
 * option in the combination has a visible or observable effect. Soft assertions
 * with a code ("DRAW", "FLASH"…) report every problem in a combination at once.
 *
 * Pairings the types forbid (see tests/types.ts) are not generated: the first
 * run of this matrix is what found them.
 */

const COMPONENTS = ['button', 'dropdown', 'icon', 'link', 'switch', 'card', 'checkbox'] as const
const FEEDBACK = ['fill', 'ring', 'border', 'underline', 'glow', 'text', 'none'] as const
const CURVES = { linear: {}, heavy: { easing: 'heavy' }, steps: { steps: 3 } } as const
const TRIGGERS = ['complete', 'release'] as const
const DONE = ['fade', 'flash', 'check'] as const
const CANCEL = ['rewind', 'snap'] as const

// Long enough that the early release (with a screenshot before it) always lands
// well before completion, even with every worker busy.
const DURATION = 400

interface Matrix {
  hold: (el: HTMLElement, o: object) => unknown
  clicks: number
  frames: { k: Keyframe[] | PropertyIndexedKeyframes; pseudo: string | null }[]
  ready: boolean
}
declare global {
  interface Window {
    mx: Matrix
  }
}

const state = (page: Page, id: string) =>
  page.locator('#' + id).evaluate((el) => ({
    fx: el.getAttribute('data-hold-fx'),
    hold: el.getAttribute('data-hold'),
    p: +getComputedStyle(el).getPropertyValue('--hold-p'),
    style: (el.getAttribute('style') ?? '').replace(/\s/g, ''),
    popovers: document.querySelectorAll('[popover]').length,
    childNodes: el.childNodes.length,
  }))

for (const component of COMPONENTS)
  for (const feedback of FEEDBACK)
    for (const [curve, curveOptions] of Object.entries(CURVES))
      for (const trigger of TRIGGERS)
        for (const done of DONE)
          for (const cancel of CANCEL) {
            if (feedback === 'none' && done === 'flash') continue // a type error: nothing drawn to flash
            test(`${component} → ${feedback} → ${curve} → ${trigger} → ${done} → ${cancel}`, async ({ page }) => {
              await page.goto('/matrix.html')
              await page.waitForFunction(() => window.mx?.ready)
              await page.evaluate(
                ([id, o]) => window.mx.hold(document.getElementById(id as string)!, o as object),
                [component, { feedback, ...curveOptions, trigger, done, cancel, duration: DURATION, threshold: 40, haptics: false }],
              )
              const el = page.locator('#' + component)
              const box = (await el.boundingBox())!
              const clip = { x: box.x - 16, y: box.y - 16, width: box.width + 32, height: box.height + 32 }
              const [cx, cy] = [box.x + box.width / 2, box.y + box.height / 2]
              const rest = await page.screenshot({ clip })
              const { childNodes } = await state(page, component)

              // 1. Early release: something is drawn, then the release style applies.
              await page.mouse.move(cx, cy)
              await page.mouse.down()
              await page.waitForTimeout(DURATION * 0.35)
              const mid = await page.screenshot({ clip })
              const during = await state(page, component)
              expect.soft(during.childNodes, 'NO-DOM: nothing inserted into the element').toBe(childNodes)
              await page.mouse.up()
              const justAfter = await state(page, component)
              if (feedback === 'none') {
                expect.soft(during.p, 'DRAW: --hold-p advances for headless styles').toBeGreaterThan(0)
              } else {
                expect.soft(mid.equals(rest), 'DRAW: feedback visible mid-hold').toBe(false)
                if (feedback === 'text' && (await el.evaluate((n) => n.childElementCount > 0)))
                  expect.soft(during.fx, 'TEXT-FALLBACK: rich content falls back to fill').toBe('fill')
              }
              if (feedback !== 'none') {
                if (cancel === 'snap') expect.soft(justAfter.fx, 'SNAP: removed at once').toBeNull()
                else expect.soft(justAfter.fx, 'REWIND: still drawn while running back').not.toBeNull()
              }
              await page.waitForTimeout(400)
              expect.soft(await state(page, component), 'CANCEL-CLEAN: nothing left after release').toMatchObject({
                fx: null,
                hold: 'idle',
                childNodes,
              })
              expect.soft(await page.evaluate(() => window.mx.clicks), 'CANCEL-NOCLICK: no activation').toBe(0)

              // 2. Full hold: the trigger, then the completion effect.
              await page.evaluate(() => (window.mx.frames = []))
              await page.mouse.down()
              await page.waitForTimeout(DURATION + 200)
              if (trigger === 'release') {
                expect.soft(await page.evaluate(() => window.mx.clicks), 'RELEASE: waits for release').toBe(0)
                await page.mouse.up()
                await page.waitForTimeout(80)
              }
              expect.soft(await page.evaluate(() => window.mx.clicks), 'FIRE: activates exactly once').toBe(1)
              if (done === 'check') {
                expect.soft(await page.locator('[popover] svg').count(), 'CHECK: check mark shown').toBe(1)
              }
              if (done === 'flash') {
                // The completion keyframes must rise (or dip and recover) before fading: a visible pulse.
                const pulses = await page.evaluate(() =>
                  window.mx.frames.some(({ k, pseudo }) => {
                    if (!pseudo || !Array.isArray(k) || k.length < 3) return false
                    const o = k.map((f) => Number(f.opacity))
                    return o.some((v, i) => i > 0 && i < o.length - 1 && (v > o[0]! || v < o[i + 1]!))
                  }),
                )
                expect.soft(pulses, 'FLASH: a visible pulse before fading').toBe(true)
              }
              if (done === 'fade' && feedback !== 'none') {
                const fades = await page.evaluate(() =>
                  window.mx.frames.some(({ k, pseudo }) => !!pseudo && Array.isArray(k) && Number(k.at(-1)?.opacity) === 0),
                )
                expect.soft(fades, 'FADE: feedback fades out').toBe(true)
              }
              if (trigger === 'complete') await page.mouse.up()

              // 3. Nothing left behind.
              await expect
                .poll(() => state(page, component), { message: 'CLEAN: nothing left after completion', timeout: 2000 })
                .toMatchObject({ fx: null, hold: 'idle', popovers: 0 })
              const after = await state(page, component)
              expect.soft(after.style, 'CLEAN-STYLE: no inline styles left').toBe('')
            })
          }

/** Directions each feedback supports, mirroring the types. */
const SIDES: Partial<Record<(typeof FEEDBACK)[number], string[]>> = {
  fill: ['left', 'right', 'top', 'bottom', 'pointer'],
  text: ['left', 'right', 'top', 'bottom', 'pointer'],
  ring: ['left', 'right', 'top', 'bottom'],
  border: ['left', 'right', 'top', 'bottom'],
  underline: ['left', 'right'],
}
const OPPOSITE: Record<string, string> = { left: 'right', right: 'left', top: 'bottom', bottom: 'top', pointer: 'left' }

/** Mid-hold pixels of one element with a given direction. */
async function midHold(page: Page, component: string, feedback: string, from: string) {
  await page.goto('/matrix.html')
  await page.waitForFunction(() => window.mx?.ready)
  await page.evaluate(
    ([id, o]) => window.mx.hold(document.getElementById(id as string)!, o as object),
    [component, { feedback, from, duration: 600, threshold: 0, haptics: false }],
  )
  const box = (await page.locator('#' + component).boundingBox())!
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
  await page.mouse.down()
  await page.waitForTimeout(250)
  const shot = await page.screenshot({ clip: { x: box.x - 16, y: box.y - 16, width: box.width + 32, height: box.height + 32 } })
  await page.mouse.up()
  return shot
}

for (const component of COMPONENTS)
  for (const [feedback, sides] of Object.entries(SIDES))
    for (const from of sides!)
      test(`direction: ${component} → ${feedback} → ${from}`, async ({ page }) => {
        const a = await midHold(page, component, feedback, from)
        const b = await midHold(page, component, feedback, OPPOSITE[from]!)
        expect(a.equals(b), `DIRECTION: ${from} draws differently from ${OPPOSITE[from]}`).toBe(false)
      })


/** `offset` moves feedback drawn around the element, and leaves nothing behind. */
for (const component of COMPONENTS)
  for (const feedback of ['ring', 'underline'])
    test(`offset: ${component} → ${feedback}`, async ({ page }) => {
      const edge = async (offset?: number) => {
        await page.goto('/matrix.html')
        await page.waitForFunction(() => window.mx?.ready)
        await page.evaluate(
          ([id, o]) => window.mx.hold(document.getElementById(id as string)!, o as object),
          [component, { feedback, offset, duration: 600, threshold: 0, haptics: false }],
        )
        const box = (await page.locator('#' + component).boundingBox())!
        await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
        await page.mouse.down()
        await page.waitForTimeout(150)
        // The ring's top inset, or the underline's bottom: both -offset.
        const value = await page.evaluate(
          ([id, f]) => {
            const el = document.getElementById(id as string)!
            const host = (document.querySelector('[popover][data-hold-fx]') as HTMLElement | null) ?? el
            const cs = getComputedStyle(host, '::after')
            return f === 'ring' ? cs.top : cs.bottom
          },
          [component, feedback],
        )
        await page.mouse.up()
        await page.waitForTimeout(700)
        return value
      }
      expect(await edge(), 'OFFSET: the default gap').toBe(feedback === 'ring' ? '-4px' : '-3px')
      expect(await edge(10), 'OFFSET: a wider gap').toBe('-10px')
      expect(await edge(-1), 'OFFSET: pulled inward').toBe('1px')
      const left = await page.locator('#' + component).evaluate((el) => el.style.getPropertyValue('--hold-ring-offset'))
      expect(left, 'CLEAN-STYLE: the offset is removed after the hold').toBe('')
    })
