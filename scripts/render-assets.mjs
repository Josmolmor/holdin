// Renders the raster assets in demo/public from their sources:
// og.png (1200×630) from scripts/og.html, apple-touch-icon.png (180×180) from favicon.svg,
// and logo-light.png / logo-dark.png (the navbar wordmark, for the README).
// Run after changing any of them: node scripts/render-assets.mjs
import { chromium } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const at = (p) => fileURLToPath(new URL(p, import.meta.url))
const browser = await chromium.launch()

const og = await browser.newPage({ viewport: { width: 1200, height: 630 } })
await og.goto('file://' + at('./og.html'))
await og.screenshot({ path: at('../demo/public/og.png') })

// iOS rounds the corners itself, so the touch icon is a full square.
const svg = readFileSync(at('../demo/public/favicon.svg'), 'utf8').replace('rx="8"', 'rx="0"')
const icon = await browser.newPage({ viewport: { width: 180, height: 180 } })
await icon.setContent(`<style>body{margin:0}svg{display:block;width:180px;height:180px}</style>${svg}`)
await icon.screenshot({ path: at('../demo/public/apple-touch-icon.png') })

// The navbar's .brand at 3.5× size: the word over a progress line, 65% filled.
for (const [name, fg, track] of [['light', '#18181b', '#d6d6d2'], ['dark', '#ececee', '#34343a']]) {
  const logo = await browser.newPage({ deviceScaleFactor: 2 })
  await logo.setContent(`<style>
    body { margin: 0 }
    b { display: inline-block; position: relative; margin: 8px; padding-bottom: 18px; color: ${fg};
        font: 650 63px/1 ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif; letter-spacing: -0.04em;
        -webkit-font-smoothing: antialiased }
    b::before, b::after { content: ""; position: absolute; left: 0; right: 0; bottom: 0; height: 7px; background: ${track} }
    b::after { background: ${fg}; transform-origin: left; transform: scaleX(0.65) }
  </style><b>holdin</b>`)
  await logo.locator('b').screenshot({ path: at(`../demo/public/logo-${name}.png`), omitBackground: true })
}

await browser.close()
