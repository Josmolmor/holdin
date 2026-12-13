import { expect, test, type Page } from '@playwright/test'

const log = (page: Page) => page.evaluate(() => window.log)

/** Where to press: scrolled into view first, since on Linux's larger fonts the fixture runs past the fold. */
async function boxOf(page: Page, selector: string) {
  await page.locator(selector).scrollIntoViewIfNeeded()
  return (await page.locator(selector).boundingBox())!
}

async function press(page: Page, selector: string, ms: number) {
  const box = await boxOf(page, selector)
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
  await page.mouse.down()
  await page.waitForTimeout(ms)
  await page.mouse.up()
  await page.waitForTimeout(50)
}

test.beforeEach(async ({ page }, info) => {
  const touch = info.titlePath.includes('touch')
  test.skip((info.project.name === 'mobile') !== touch, touch ? 'Touch only' : 'Mouse tests run on desktop')
  await page.goto('/fixture.html')
})

interface Frame {
  /** Visible share of the fill, 0–100. */
  shown: number
  opacity: number
}

/** Records, every frame, how much of the fill is drawn on the element and how strongly. */
async function sampleFill(page: Page, selector: string) {
  await page.evaluate((sel) => {
    const el = document.querySelector(sel)!
    const w = window as unknown as { frames: Frame[] }
    w.frames = []
    const t0 = performance.now()
    const tick = () => {
      if (el.hasAttribute('data-hold-fx')) {
        const cs = getComputedStyle(el, '::after')
        // inset(0px R 0px 0px), or inset(0px) once full.
        const right = parseFloat(cs.clipPath.replace('inset(', '').split(' ')[1] ?? '0')
        w.frames.push({ shown: 100 - right, opacity: parseFloat(cs.opacity) })
      }
      if (performance.now() - t0 < 900) requestAnimationFrame(tick)
    }
    requestAnimationFrame(tick)
  }, selector)
  return () => page.evaluate(() => (window as unknown as { frames: Frame[] }).frames)
}

test('a short click is a tap: a faint shimmer at most, and no callbacks', async ({ page }) => {
  const fills = await sampleFill(page, '#btn')
  await press(page, '#btn', 50)
  await page.waitForTimeout(500)
  for (const f of await fills()) {
    expect(f.shown).toBeLessThan(30)
    expect(f.opacity).toBeLessThan(0.15)
  }
  expect(await log(page)).toEqual([])
})

test('progress starts at the press and fades in over the threshold, with no jump', async ({ page }) => {
  // #btn: duration 400 ms, default threshold 120 ms, so it is fully opaque by 30% progress.
  const fills = await sampleFill(page, '#btn')
  await press(page, '#btn', 300)
  const frames = (await fills()).filter((f, i, all) => i === 0 || f.shown >= all[i - 1]!.shown)
  expect(frames[0]!.shown).toBeLessThan(15)
  expect(frames[0]!.opacity).toBeLessThan(0.1)
  // Every frame advances by a small step: never a pop-in.
  for (let i = 1; i < frames.length; i++) expect(frames[i]!.shown - frames[i - 1]!.shown).toBeLessThan(12)
  expect(frames.at(-1)!.opacity).toBeCloseTo(0.22, 2)
  expect(await log(page)).toEqual(['start:btn', 'cancel:btn'])
})

test('the threshold counts towards the duration', async ({ page }) => {
  // 600 ms hold: completion should land ~600 ms after the press, not 600 ms after the threshold.
  await page.evaluate(() => {
    const el = document.getElementById('btn')!
    ;(window as any).hold(el, {
      duration: 600,
      onStart: () => ((window as any).t1 = performance.now()),
      onComplete: () => ((window as any).t2 = performance.now()),
    })
  })
  const box = await boxOf(page, '#btn')
  await page.mouse.move(box.x + 5, box.y + 5)
  // holdin swallows the real pointerdown before any page listener sees it, so
  // stamp the press time in the page right before pressing.
  await page.evaluate(() => ((window as any).t0 = performance.now()))
  await page.mouse.down()
  await page.waitForFunction(() => (window as any).t2, null, { timeout: 2000 })
  await page.mouse.up()
  const [threshold, total] = await page.evaluate(() => {
    const w = window as any
    return [w.t1 - w.t0, w.t2 - w.t0]
  })
  expect(threshold).toBeGreaterThan(100)
  expect(threshold).toBeLessThan(220)
  expect(total).toBeGreaterThan(570)
  expect(total).toBeLessThan(720)
})

test('a full hold completes and replays the click once', async ({ page }) => {
  await press(page, '#btn', 600)
  expect(await log(page)).toEqual(['start:btn', 'complete:btn', 'click:btn:synthetic'])
})

test('feedback is drawn in a pseudo-element and removed afterwards', async ({ page }) => {
  const childNodes = await page.locator('#pill').evaluate((el) => el.childNodes.length)
  const box = await boxOf(page, '#pill')
  await page.mouse.move(box.x + 10, box.y + 10)
  await page.mouse.down()
  await page.waitForTimeout(250)
  const during = await page.locator('#pill').evaluate((el) => ({
    fx: el.getAttribute('data-hold-fx'),
    state: el.getAttribute('data-hold'),
    content: getComputedStyle(el, '::after').content,
    position: getComputedStyle(el).position,
    childNodes: el.childNodes.length,
  }))
  expect(during).toEqual({ fx: 'fill', state: 'holding', content: '""', position: 'relative', childNodes })
  await page.mouse.up()
  await page.waitForTimeout(400)
  const after = await page.locator('#pill').evaluate((el) => ({
    fx: el.getAttribute('data-hold-fx'),
    state: el.getAttribute('data-hold'),
    position: getComputedStyle(el).position,
    childNodes: el.childNodes.length,
  }))
  expect(after).toEqual({ fx: null, state: 'idle', position: 'static', childNodes })
})

test('fill grows from the chosen edge', async ({ page }) => {
  const box = await boxOf(page, '#up')
  await page.mouse.move(box.x + 10, box.y + 10)
  await page.mouse.down()
  await page.waitForTimeout(400)
  const clip = await page.locator('#up').evaluate((el) => getComputedStyle(el, '::after').clipPath)
  await page.mouse.up()
  // Mid-hold, only the top inset is non-zero: the fill rises from the bottom.
  const [top, right, bottom, left] = clip.match(/inset\(([^)]*)\)/)![1]!.split(' ').map(parseFloat)
  expect(top).toBeGreaterThan(20)
  expect(top).toBeLessThan(90)
  expect([right ?? 0, bottom ?? 0, left ?? 0]).toEqual([0, 0, 0])
})

test('the ring starts tracing at the chosen edge', async ({ page }) => {
  const box = await boxOf(page, '#ringb')
  await page.mouse.move(box.x + 10, box.y + 10)
  await page.mouse.down()
  await page.waitForTimeout(200)
  const start = await page.locator('#ringb').evaluate((el) => el.style.getPropertyValue('--hold-a'))
  await page.mouse.up()
  await page.waitForTimeout(400)
  expect(start).toBe('180deg')
  expect(await page.locator('#ringb').evaluate((el) => el.style.getPropertyValue('--hold-a'))).toBe('')
})

test('moving the pointer off the element cancels', async ({ page }) => {
  const box = await boxOf(page, '#btn')
  await page.mouse.move(box.x + 5, box.y + 5)
  await page.mouse.down()
  await page.waitForTimeout(250)
  await page.mouse.move(box.x + box.width + 100, box.y + 5)
  await page.waitForTimeout(500)
  await page.mouse.up()
  expect(await log(page)).toEqual(['start:btn', 'cancel:btn'])
})

test('pressing again while it rewinds resumes the hold', async ({ page }) => {
  // 1000 ms hold; the rewind runs 3x faster. A 900 ms press, a short gap,
  // then an 800 ms press (shorter than a full hold) completes only if the
  // second press resumes from the remaining progress.
  await page.evaluate(() => {
    const el = document.getElementById('btn')!
    window.hold(el, { duration: 1000, onComplete: () => window.log.push('complete:btn') })
  })
  await press(page, '#btn', 900)
  await press(page, '#btn', 800)
  const l = await log(page)
  expect(l).toContain('complete:btn')
  expect(l.filter((x) => x.startsWith('click'))).toEqual(['click:btn:synthetic'])
})

test('links navigate after a hold', async ({ page }) => {
  await press(page, '#link', 100)
  expect(page.url()).not.toContain('#linked')
  await press(page, '#link', 600)
  expect(page.url()).toContain('#linked')
})

test('checkboxes toggle only after a hold', async ({ page }) => {
  await press(page, '#check', 100)
  await expect(page.locator('#check')).not.toBeChecked()
  await press(page, '#check', 600)
  await expect(page.locator('#check')).toBeChecked()
  expect((await log(page)).filter((x) => x === 'change:check')).toHaveLength(1)
})

test('details open after a hold', async ({ page }) => {
  await press(page, '#summary', 100)
  await expect(page.locator('#details')).not.toHaveAttribute('open')
  await press(page, '#summary', 600)
  await expect(page.locator('#details')).toHaveAttribute('open')
})

test('components that act on pointerdown get it only on completion', async ({ page }) => {
  await press(page, '#pd', 100)
  expect(await log(page)).not.toContain('pointerdown:pd')
  await press(page, '#pd', 600)
  expect(await log(page)).toContain('pointerdown:pd')
})

test('release mode delivers the real, trusted click on release', async ({ page }) => {
  const box = await boxOf(page, '#release')
  await page.mouse.move(box.x + 5, box.y + 5)
  await page.mouse.down()
  await page.waitForTimeout(600)
  expect(await log(page)).toEqual(['start:release'])
  await page.mouse.up()
  await page.waitForTimeout(50)
  expect(await log(page)).toEqual(['start:release', 'complete:release', 'click:release:trusted'])
})

test('extra touch points do not cancel an active hold or fire release mode early', async ({ page }) => {
  const fireSecondary = (selector: string) =>
    page.locator(selector).evaluate((el) => {
      const r = el.getBoundingClientRect()
      const init: PointerEventInit = {
        bubbles: true,
        cancelable: true,
        composed: true,
        pointerId: 99,
        pointerType: 'touch',
        isPrimary: false,
        clientX: r.left + 5,
        clientY: r.top + 5,
      }
      el.dispatchEvent(new PointerEvent('pointerdown', init))
      el.dispatchEvent(new PointerEvent('pointerup', init))
    })

  // Mid-hold on a normal button: secondary pointerup must not cancel the primary hold.
  const btnBox = await boxOf(page, '#btn')
  await page.mouse.move(btnBox.x + 5, btnBox.y + 5)
  await page.mouse.down()
  await page.waitForTimeout(200)
  await fireSecondary('#btn')
  await page.waitForTimeout(400)
  await page.mouse.up()
  expect(await log(page)).toEqual(['start:btn', 'complete:btn', 'click:btn:synthetic'])

  // Armed in release mode: secondary pointerup must not deliver completion early.
  await page.evaluate(() => (window.log = []))
  const relBox = await boxOf(page, '#release')
  await page.mouse.move(relBox.x + 5, relBox.y + 5)
  await page.mouse.down()
  await page.waitForTimeout(600)
  await fireSecondary('#release')
  expect(await log(page)).toEqual(['start:release'])
  await page.mouse.up()
  await page.waitForTimeout(50)
  expect(await log(page)).toEqual(['start:release', 'complete:release', 'click:release:trusted'])
})

test('a sound file loads during the hold, and a broken one fails quietly', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.evaluate(() => addEventListener('unhandledrejection', (e) => window.log.push(`rejection:${e.reason}`)))
  const requested = page.waitForRequest('**/missing-sound.mp3', { timeout: 300 })
  const box = await boxOf(page, '#snd')
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
  await page.mouse.down()
  await requested // asked for at press, before the 400 ms hold completes
  await page.waitForTimeout(600)
  await page.mouse.up()
  await page.waitForTimeout(100)
  expect(await log(page)).toEqual(['start:snd', 'complete:snd', 'click:snd:synthetic'])
  expect(errors).toEqual([])

  // A second completion stops the first sound instead of playing over it.
  await page.evaluate(() => {
    const { pause, play } = HTMLMediaElement.prototype
    let n = 0
    HTMLMediaElement.prototype.play = function () {
      this.dataset.n = String(++n)
      window.log.push(`play:${n}`)
      return play.call(this)
    }
    HTMLMediaElement.prototype.pause = function () {
      window.log.push(`pause:${this.dataset.n ?? 'first'}`)
      return pause.call(this)
    }
    window.log = []
  })
  await press(page, '#snd', 600)
  await press(page, '#snd', 600)
  expect((await log(page)).filter((l) => /^(play|pause)/.test(l))).toEqual(['pause:first', 'play:1', 'pause:1', 'play:2'])
})

test('the color reaches the overlay as the element resolves it', async ({ page }) => {
  // Inputs draw in an overlay outside the element: a variable scoped to an
  // ancestor, or --hold-c set on the element itself, must still apply.
  for (const [id, color] of [['#in-var', 'rgb(0, 128, 0)'], ['#in-class', 'rgb(255, 0, 0)']] as const) {
    const box = await boxOf(page, id)
    await page.mouse.move(box.x + 10, box.y + box.height / 2)
    await page.mouse.down()
    await page.waitForTimeout(300)
    const drawn = await page.evaluate(() => {
      const ov = document.querySelector<HTMLElement>('[popover]:popover-open')
      return ov && getComputedStyle(ov, '::after').backgroundColor
    })
    await page.mouse.move(5, 5)
    await page.mouse.up()
    await page.waitForTimeout(300)
    expect(drawn, id).toBe(color)
  }
})

test('replay: false only calls onComplete', async ({ page }) => {
  await press(page, '#custom', 600)
  expect(await log(page)).toEqual(['start:custom', 'complete:custom'])
})

test('disabled holds let clicks straight through', async ({ page }) => {
  await press(page, '#off', 30)
  expect(await log(page)).toEqual(['click:off:trusted'])
})

test('assistive clicks (detail 0) pass through', async ({ page }) => {
  await page.locator('#btn').evaluate((el) => (el as HTMLElement).click())
  expect(await log(page)).toEqual(['click:btn:synthetic'])
})

test('replaced elements get a top-layer overlay', async ({ page }) => {
  const box = await boxOf(page, '#select')
  await page.mouse.move(box.x + 5, box.y + 5)
  await page.mouse.down()
  await page.waitForTimeout(250)
  expect(await page.locator('body > [data-hold-fx]').count()).toBe(1)
  await page.mouse.up()
  await page.waitForTimeout(400)
  expect(await page.locator('body > [data-hold-fx]').count()).toBe(0)
})

test('a separate <label for> starts the hold on its control', async ({ page }) => {
  await press(page, '#lcl', 100)
  await expect(page.locator('#lc')).not.toBeChecked()
  // Move within the label (well away from the checkbox) without canceling.
  const box = await boxOf(page, '#lcl')
  await page.mouse.move(box.x + 5, box.y + box.height / 2)
  await page.mouse.down()
  await page.mouse.move(box.x + box.width - 5, box.y + box.height / 2, { steps: 4 })
  await page.waitForTimeout(600)
  await page.mouse.up()
  await expect(page.locator('#lc')).toBeChecked()
  expect((await log(page)).filter((x) => x.startsWith('complete'))).toEqual(['complete:lc'])
})

test('onProgress settles at 0 after a cancel and after a completion', async ({ page }) => {
  const progress = () => page.evaluate(() => (window as any).progress)
  for (const ms of [200, 250, 330]) {
    await press(page, '#prog', ms)
    await page.waitForTimeout(400)
    expect(await progress()).toBe(0)
  }
  await press(page, '#prog', 600)
  await page.waitForTimeout(400)
  expect(await progress()).toBe(0)
})

test.describe('keyboard', () => {
  test('holding Enter activates, tapping does not', async ({ page }) => {
    await page.locator('#btn').focus()
    await page.keyboard.press('Enter')
    await page.waitForTimeout(500)
    expect(await log(page)).toEqual([])
    await page.keyboard.down('Enter')
    await page.waitForTimeout(600)
    await page.keyboard.up('Enter')
    expect(await log(page)).toEqual(['start:btn', 'complete:btn', 'click:btn:synthetic'])
  })

  test('holding Space toggles a checkbox', async ({ page }) => {
    await page.locator('#check').focus()
    await page.keyboard.down(' ')
    await page.waitForTimeout(600)
    await page.keyboard.up(' ')
    await expect(page.locator('#check')).toBeChecked()
  })

  test('Escape cancels', async ({ page }) => {
    await page.locator('#btn').focus()
    await page.keyboard.down('Enter')
    await page.waitForTimeout(250)
    await page.keyboard.press('Escape')
    await page.waitForTimeout(500)
    await page.keyboard.up('Enter')
    expect(await log(page)).toEqual(['start:btn', 'cancel:btn'])
  })
})

test.describe('touch', () => {
  test('a tap does nothing, a long touch completes', async ({ page }) => {
    // The reported bug: a tap used to flash a full fill and rewind it to 0.
    const fills = await sampleFill(page, '#btn')
    await page.locator('#btn').tap()
    await page.waitForTimeout(500)
    for (const f of await fills()) expect(f.shown).toBeLessThan(30)
    expect(await log(page)).toEqual([])
    const box = await boxOf(page, '#btn')
    const cdp = await page.context().newCDPSession(page)
    const point = [{ x: box.x + 10, y: box.y + 10 }]
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: point })
    await page.waitForTimeout(600)
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    await page.waitForTimeout(400)
    const l = await log(page)
    expect(l).toContain('complete:btn')
    expect(l.filter((x) => x.startsWith('click'))).toEqual(['click:btn:synthetic'])
  })
})

test.describe('variants', () => {
  // These fixtures sit low on the page: make it all visible, so presses land.
  test.beforeEach(async ({ page }) => page.setViewportSize({ width: 1280, height: 2400 }))

  /** Presses the element, waits, then reads something from it mid-hold. */
  async function midHold<T>(page: Page, selector: string, ms: number, read: (el: HTMLElement) => T): Promise<T> {
    const childNodes = await page.locator(selector).evaluate((el) => el.childNodes.length)
    const box = (await page.locator(selector).boundingBox())!
    await page.mouse.move(box.x + 20, box.y + box.height / 2)
    await page.mouse.down()
    await page.waitForTimeout(ms)
    const value = await page.locator(selector).evaluate(read)
    expect(await page.locator(selector).evaluate((el) => el.childNodes.length), `${selector} gets no child nodes`).toBe(childNodes)
    await page.mouse.move(5, 5)
    await page.mouse.up()
    await page.waitForTimeout(300)
    return value
  }

  test('from: pointer grows a circle from the press point', async ({ page }) => {
    const clip = await midHold(page, '#ptr', 400, (el) => getComputedStyle(el, '::after').clipPath)
    // Pressed 20px from the left edge, vertically centered (WebKit reports sub-pixels).
    const [, , x, y] = clip.match(/^circle\(([\d.]+)px at ([\d.]+)px ([\d.]+)px\)$/)!.map(Number)
    expect(x).toBeCloseTo(20, 0)
    expect(y).toBeCloseTo(30, 0)
  })

  test('underline scales along the bottom edge', async ({ page }) => {
    const r = await midHold(page, '#ul', 500, (el) => {
      const cs = getComputedStyle(el, '::after')
      return { fx: el.getAttribute('data-hold-fx'), scale: new DOMMatrix(cs.transform).a }
    })
    expect(r.fx).toBe('underline')
    expect(r.scale).toBeGreaterThan(0.3)
    expect(r.scale).toBeLessThan(0.8)
  })

  test('border traces inside the edge', async ({ page }) => {
    const r = await midHold(page, '#bd', 500, (el) => ({
      fx: el.getAttribute('data-hold-fx'),
      p: +getComputedStyle(el, '::after').getPropertyValue('--hold-p'),
      inset: getComputedStyle(el, '::after').top,
    }))
    expect(r).toMatchObject({ fx: 'border', inset: '0px' })
    expect(r.p).toBeGreaterThan(0.3)
  })

  test('glow squeezes the element and glows in its own color', async ({ page }) => {
    const r = await midHold(page, '#gl', 500, (el) => ({
      scale: getComputedStyle(el).scale,
      glow: el.style.getPropertyValue('--hold-g'),
      shadow: getComputedStyle(el, '::after').boxShadow,
    }))
    expect(+r.scale).toBeLessThan(1)
    expect(r.glow).toBe('rgb(220, 38, 38)')
    expect(r.shadow).toContain('px')
  })

  test('text fill copies plain labels and falls back to fill for rich ones', async ({ page }) => {
    const plain = await midHold(page, '#tx', 300, (el) => [el.getAttribute('data-hold-fx'), getComputedStyle(el, '::after').content])
    expect(plain).toEqual(['text', '"Text fill"'])
    const rich = await midHold(page, '#tx2', 300, (el) => el.getAttribute('data-hold-fx'))
    expect(rich).toBe('fill')
  })

  test('steps show progress in discrete stages', async ({ page }) => {
    const box = await boxOf(page, '#stp')
    await page.evaluate(() => {
      const el = document.getElementById('stp')!
      ;(window as any).shown = new Set()
      const t0 = performance.now()
      const tick = () => {
        if (el.hasAttribute('data-hold-fx')) {
          const right = parseFloat(getComputedStyle(el, '::after').clipPath.replace('inset(', '').split(' ')[1] ?? '0')
          ;(window as any).shown.add(Math.round(100 - right))
        }
        if (performance.now() - t0 < 1100) requestAnimationFrame(tick)
      }
      requestAnimationFrame(tick)
    })
    await page.mouse.move(box.x + 10, box.y + 10)
    await page.mouse.down()
    await page.waitForTimeout(1000)
    await page.mouse.up()
    const shown = await page.evaluate(() => [...(window as any).shown] as number[])
    for (const v of shown) expect([0, 25, 50, 75, 100]).toContain(v)
    expect(shown.length).toBeGreaterThanOrEqual(3)
  })

  test('heavy easing starts slower than linear', async ({ page }) => {
    const shown = await midHold(page, '#heavy', 300, (el) => 100 - parseFloat(getComputedStyle(el, '::after').clipPath.replace('inset(', '').split(' ')[1]!))
    // Linear would be ~30% at 300 of 1000 ms.
    expect(shown).toBeLessThan(20)
  })

  test('repeat keeps firing while held, and stops on release', async ({ page }) => {
    const box = await boxOf(page, '#rep')
    await page.mouse.move(box.x + 10, box.y + 10)
    await page.mouse.down()
    await page.waitForTimeout(1300) // 400 ms hold, then repeats at 200, 160, 128… ms
    await page.mouse.up()
    const clicks = (await log(page)).filter((x) => x === 'click:rep').length
    expect(clicks).toBeGreaterThanOrEqual(5)
    expect(await page.evaluate(() => window.repeats)).toBe(clicks - 1)
    await page.waitForTimeout(500)
    expect((await log(page)).filter((x) => x === 'click:rep').length).toBe(clicks)
  })

  test('cancel: snap removes the feedback at once', async ({ page }) => {
    const box = await boxOf(page, '#snap')
    await page.mouse.move(box.x + 10, box.y + 10)
    await page.mouse.down()
    await page.waitForTimeout(400)
    await page.mouse.up()
    expect(await page.locator('#snap').getAttribute('data-hold-fx')).toBeNull()
  })

  test('done: check shows a check mark, flash pulses brighter', async ({ page }) => {
    // Both are 400 ms holds; hold well past that so a loaded machine still completes them.
    await press(page, '#chk', 700)
    await expect(page.locator('body > [popover] svg path')).toHaveCount(1)
    await expect(page.locator('body > [popover]')).toHaveCount(0)
    // Record the keyframes of every animation started on #flash, rather than
    // sampling frames, which depends on timing.
    await page.evaluate(() => {
      const el = document.getElementById('flash')!
      const animate = el.animate.bind(el)
      ;(window as any).frames = []
      el.animate = (k: any, o: any) => ((window as any).frames.push(k), animate(k, o))
    })
    await press(page, '#flash', 700)
    const peak = await page.evaluate(() =>
      Math.max(0, ...((window as any).frames as Keyframe[][]).flat().map((k) => Number(k.opacity ?? 0))),
    )
    // The fill rests at 0.22; a flash pulses well past it.
    expect(peak).toBeGreaterThan(0.3)
  })

  test('configure sets defaults under each element’s own options', async ({ page }) => {
    // #cfg was registered with duration 300 and ring from configure(), then defaults were cleared.
    const fx = await midHold(page, '#cfg', 150, (el) => el.getAttribute('data-hold-fx'))
    expect(fx).toBe('ring')
    await press(page, '#cfg', 450) // completes within 450 ms only with the configured 300 ms
    expect(await log(page)).toContain('complete:cfg')
  })
})

test.describe('state machine', () => {
  test.beforeEach(async ({ page }) => page.setViewportSize({ width: 1280, height: 2600 }))
  const states = (page: Page) => page.evaluate(() => (window as any).states as string[])
  const reconfigure = (page: Page, o: object) =>
    page.evaluate((opts) => (window as any).sm.update({ duration: 400, ...opts, onState: (s: string, p: string) => (window as any).states.push(`${p}>${s}`) }), o)

  test('a tap: pressing, then straight back', async ({ page }) => {
    // A wide tap window, so a slow runner's delay between down and up still counts as a tap.
    await reconfigure(page, { threshold: 400, duration: 1000 })
    await press(page, '#sm', 50)
    await page.waitForTimeout(300)
    const s = await states(page)
    expect(s[0]).toBe('idle>pressing')
    expect(s.at(-1)).toMatch(/>idle$/)
    expect(s).not.toContain('pressing>holding')
  })

  test('a full hold: pressing → holding → finishing → idle, mirrored on data-hold-state', async ({ page }) => {
    // A long hold, so a slow runner still reads it mid-way; then wait for the outcome, not a fixed time.
    await reconfigure(page, { duration: 1500 })
    const box = await boxOf(page, '#sm')
    await page.mouse.move(box.x + 10, box.y + 10)
    await page.mouse.down()
    await expect(page.locator('#sm')).toHaveAttribute('data-hold-state', 'holding')
    expect(await page.evaluate(() => (window as any).sm.state)).toBe('holding')
    await expect.poll(() => states(page), { timeout: 4000 }).toContain('holding>finishing')
    await page.mouse.up()
    await expect.poll(() => states(page), { timeout: 4000 }).toEqual(['idle>pressing', 'pressing>holding', 'holding>finishing', 'finishing>idle'])
    expect(await page.evaluate(() => (window as any).sm.state)).toBe('idle')
  })

  test('let go early: holding → rewinding → idle; pressing again resumes from rewinding', async ({ page }) => {
    await reconfigure(page, { duration: 1500 })
    await press(page, '#sm', 600)
    await page.waitForTimeout(500)
    expect(await states(page)).toEqual(['idle>pressing', 'pressing>holding', 'holding>rewinding', 'rewinding>idle'])
    // Press again while it is still rewinding: it picks back up.
    // The rewind lasts at most ~200 ms, so the second press reuses the same
    // spot straight away: re-measuring in between can outlast it on a slow runner.
    await page.evaluate(() => ((window as any).states = []))
    const box = await boxOf(page, '#sm')
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
    await page.mouse.down()
    await page.waitForTimeout(700)
    await page.mouse.up()
    await page.mouse.down()
    await page.waitForTimeout(300)
    await page.mouse.up()
    await expect.poll(() => states(page)).toContain('rewinding>holding')
  })

  test('release mode: holding → armed → passing → finishing → idle', async ({ page }) => {
    await reconfigure(page, { trigger: 'release' })
    await press(page, '#sm', 700)
    await page.waitForTimeout(900)
    expect(await states(page)).toEqual([
      'idle>pressing', 'pressing>holding', 'holding>armed', 'armed>passing', 'passing>finishing', 'finishing>idle',
    ])
  })

  test('repeat: holding → repeating, and letting go finishes', async ({ page }) => {
    await reconfigure(page, { repeat: 150 })
    await press(page, '#sm', 900)
    await page.waitForTimeout(400)
    expect(await states(page)).toEqual(['idle>pressing', 'pressing>holding', 'holding>repeating', 'repeating>finishing', 'finishing>idle'])
  })

  test('the table is sound: every state is reachable and can always drop to idle', async ({ page }) => {
    const next = await page.evaluate(() => (window as any).NEXT as Record<string, string[]>)
    const reach = new Set(['idle'])
    for (let changed = true; changed; ) {
      changed = false
      for (const s of [...reach]) for (const n of next[s]!) if (!reach.has(n)) reach.add(n), (changed = true)
    }
    expect([...reach].sort()).toEqual(Object.keys(next).sort())
    for (const [s, moves] of Object.entries(next)) if (s !== 'idle') expect(moves, `${s} can drop to idle`).toContain('idle')
  })
})

test('a frame painted without the animations shows nothing (no flash when a hold starts)', async ({ page }) => {
  // A GPU compositor can paint one frame before it picks up a new animation. The
  // feedback must be invisible at rest, so that frame can't flash a full fill.
  const box = await boxOf(page, '#btn')
  await page.mouse.move(box.x + 10, box.y + 10)
  await page.mouse.down()
  await page.waitForTimeout(150)
  const bare = await page.locator('#btn').evaluate((el) => {
    for (const a of el.getAnimations({ subtree: true })) a.cancel()
    return { fx: el.getAttribute('data-hold-fx'), opacity: getComputedStyle(el, '::after').opacity }
  })
  await page.mouse.up()
  expect(bare).toEqual({ fx: 'fill', opacity: '0' })
})

test('disabling stops pending completion', async ({ page }) => {
  const btn = page.locator('#btn')
  await btn.hover()
  await page.mouse.down()
  await page.evaluate(() => window.hold(document.querySelector<HTMLElement>('#btn')!, { duration: 400, disabled: true, onComplete: () => window.log.push('complete:btn') }))
  await page.mouse.up()
  await page.waitForTimeout(550)
  expect(await page.evaluate(() => window.log.filter(s => s === 'complete:btn'))).toEqual([])
})

test('release just outside ends the gesture', async ({ page }) => {
  const btn = page.locator('#btn')
  await btn.hover()
  const box = (await btn.boundingBox())!
  await page.mouse.down()
  await page.mouse.move(box.x - 2, box.y + 5)
  await page.mouse.up()
  await page.waitForTimeout(550)
  expect(await page.evaluate(() => window.log)).not.toContain('complete:btn')
})

test('Escape cancels without keyboard focus', async ({ page }) => {
  const btn = page.locator('#btn')
  await btn.hover()
  await page.mouse.down()
  await page.keyboard.press('Escape')
  await page.waitForTimeout(550)
  await page.mouse.up()
  expect(await page.evaluate(() => window.log)).not.toContain('complete:btn')
})

test('progress uses the updated callback during a hold', async ({ page }) => {
  const btn = page.locator('#btn')
  await btn.hover()
  await page.evaluate(() => {
    const el = document.querySelector<HTMLElement>('#btn')!
    const ctrl = window.hold(el, { duration: 2000, onProgress: () => {
      ctrl.update({ duration: 2000, onProgress: p => { if (p > 0 && p < 1) el.dataset.updated = 'yes' } })
    } })
  })
  await page.mouse.down()
  await expect(btn).toHaveAttribute('data-updated', 'yes', { timeout: 1500 })
  await page.mouse.up()
})

test('an early release cleans up even if the rewind never reports its finish', async ({ page }) => {
  // Chromium can drop a reversed animation's finish event under load: simulate that.
  await page.evaluate(() => {
    const animate = Element.prototype.animate
    Element.prototype.animate = function (...args: Parameters<typeof animate>) {
      const a = animate.apply(this, args)
      Object.defineProperty(a, 'onfinish', { set() {}, get: () => null })
      return a
    }
  })
  await press(page, '#btn', 150)
  await page.waitForTimeout(500)
  const btn = page.locator('#btn')
  await expect(btn).toHaveAttribute('data-hold-state', 'idle')
  expect(await btn.getAttribute('data-hold-fx')).toBeNull()
})
