// Renders the raster assets in demo/public from their sources:
// og.png (1200×630) from scripts/og.html, apple-touch-icon.png (180×180) from favicon.svg.
// Run after changing either: node scripts/render-assets.mjs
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

await browser.close()
