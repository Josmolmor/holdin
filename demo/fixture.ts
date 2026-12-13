import { configure, hold, NEXT, type BaseOptions } from 'holdin'
import { check, glow, text, underline } from 'holdin/extras'

declare global {
  interface Window {
    log: string[]
    hold: typeof hold
    configure: typeof configure
    repeats: number
  }
}

window.log = []
window.hold = hold
window.configure = configure
window.repeats = 0
const log = (s: string) => window.log.push(s)
const $ = (id: string) => document.getElementById(id)!

// Only options that pair with anything, so each element can add its own feedback or trigger.
const base: BaseOptions = {
  duration: 400,
  onStart: (el) => log(`start:${el.id}`),
  onCancel: (el) => log(`cancel:${el.id}`),
  onComplete: (el) => log(`complete:${el.id}`),
}

for (const id of ['btn', 'pill', 'link', 'check', 'summary', 'pd', 'select']) hold($(id), base)
hold($('release'), { ...base, trigger: 'release' })
hold($('custom'), { ...base, replay: false, feedback: 'ring' })
hold($('off'), { ...base, disabled: true })
hold($('lc'), base)
hold($('up'), { ...base, from: 'bottom', duration: 1000 })
hold($('ringb'), { ...base, feedback: 'ring', from: 'bottom', duration: 1000 })
hold($('prog'), { ...base, onProgress: (p) => ((window as any).progress = p) })

for (const id of ['btn', 'pill', 'link', 'release', 'off', 'snd']) {
  $(id).addEventListener('click', (e) => log(`click:${id}:${e.isTrusted ? 'trusted' : 'synthetic'}`))
}
$('pd').addEventListener('pointerdown', () => log('pointerdown:pd'))
$('check').addEventListener('change', () => log('change:check'))

hold($('ptr'), { ...base, from: 'pointer', duration: 1000 })
hold($('ul'), { ...base, feedback: underline, duration: 1000 })
hold($('bd'), { ...base, feedback: 'border', duration: 1000 })
hold($('gl'), { ...base, feedback: glow, duration: 1000 })
hold($('tx'), { ...base, feedback: text, duration: 1000 })
hold($('tx2'), { ...base, feedback: text, duration: 1000 })
hold($('stp'), { ...base, steps: 4, duration: 1200 })
hold($('rep'), { ...base, repeat: 200, onRepeat: () => window.repeats++ })
hold($('snap'), { ...base, cancel: 'snap', duration: 1000 })
hold($('chk'), { ...base, done: check })
hold($('flash'), { ...base, done: 'flash' })
hold($('heavy'), { ...base, easing: 'heavy', duration: 1000 })
hold($('snd'), { ...base, sound: '/missing-sound.mp3' })
hold($('in-var'), { ...base, color: 'var(--brand)', duration: 1000 })
hold($('in-class'), { ...base, duration: 1000 })
configure({ duration: 300, feedback: 'ring' })
hold($('cfg'), { onComplete: (el) => log(`complete:${el.id}`) })
configure()
for (const id of ['rep']) $(id).addEventListener('click', () => log(`click:${id}`))

// State machine: every move is logged, and the controller and table are exposed to tests.
;(window as any).states = []
;(window as any).NEXT = NEXT
;(window as any).sm = hold($('sm'), { duration: 400, onState: (s, prev) => (window as any).states.push(`${prev}>${s}`) })
