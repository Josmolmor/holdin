// Drives each adapter the way its framework would, without a compiler.
import { createApp, h, ref, withDirectives } from 'vue'
import { createRoot, createSignal, flush } from 'solid-js'
import { vHold } from 'holdin/vue'
import { hold as svelteHold, holdin as svelteAttach } from 'holdin/svelte'
import { hold as solidHold } from 'holdin/solid'
import { auto } from 'holdin/auto'
import { define } from 'holdin/element'
import { createElement as h2 } from 'react'
import { createRoot as reactRoot } from 'react-dom/client'
import { Hold } from 'holdin/react'

const w = window as unknown as Record<string, unknown> & { log: string[] }
w.log = []
const log = (s: string) => w.log.push(s)
const onClick = (id: string) => () => log(`click:${id}`)

// Vue: a reactive binding and a toggle that unmounts the button.
const vueDuration = ref(400)
const vueShown = ref(true)
createApp({
  render: () =>
    vueShown.value
      ? withDirectives(h('button', { id: 'vue-btn', onClick: onClick('vue') }, 'Vue'), [[vHold, { duration: vueDuration.value }]])
      : h('span', 'gone'),
}).mount('#vue')
w.setVueDuration = (d: number) => (vueDuration.value = d)
w.hideVue = () => (vueShown.value = false)

// Svelte: the action contract (update/destroy) and the attachment's cleanup.
const s1 = document.getElementById('svelte')!
s1.addEventListener('click', onClick('svelte'))
w.svelteAction = svelteHold(s1, { duration: 400 })
const s2 = document.getElementById('svelte5')!
s2.addEventListener('click', onClick('svelte5'))
w.svelteDetach = svelteAttach({ duration: 400 })(s2)

// Solid 2: a ref directive with a reactive accessor, disposed with its owner.
createRoot((dispose) => {
  const [duration, setDuration] = createSignal(400)
  const btn = document.createElement('button')
  btn.id = 'solid-btn'
  btn.textContent = 'Solid'
  btn.addEventListener('click', onClick('solid'))
  solidHold(() => ({ duration: duration() }))(btn)
  document.getElementById('solid')!.append(btn)
  w.setSolidDuration = (d: number) => {
    setDuration(d)
    flush()
  }
  w.disposeSolid = dispose
})

// Plain HTML: data attributes, DOM events, and elements added later.
document.getElementById('auto')!.addEventListener('click', onClick('auto'))
document.addEventListener('holdcomplete', (e) => log(`holdcomplete:${(e.target as HTMLElement).id}`))
w.stopAuto = auto()
w.auto = auto
w.addAuto = () => {
  const b = document.createElement('button')
  b.id = 'auto2'
  b.textContent = 'Added later'
  b.setAttribute('data-holdin', '')
  b.setAttribute('data-holdin-duration', '400')
  b.addEventListener('click', onClick('auto2'))
  document.getElementById('auto-root')!.append(b)
}

// Web component: registered after the markup is parsed, like a deferred script.
document.getElementById('wc')!.addEventListener('click', onClick('wc'))
document.addEventListener('holdcomplete', (e) => (e.target as HTMLElement).id === 'wc-wrap' && log('holdcomplete:wc-wrap'))
define()

// React: a component that swallows its ref (the commonest mistake) must produce a
// clear warning; a native element must not.
const warnings: string[] = []
const warn = console.warn
console.warn = (...args: unknown[]) => (warnings.push(String(args[0])), warn(...args))
w.reactWarnings = warnings
function Broken() {
  return h2('button', { id: 'broken' }, 'Swallows its ref')
}
reactRoot(document.getElementById('react-broken')!).render(h2(Hold, { children: h2(Broken) }))
reactRoot(document.getElementById('react-ok')!).render(h2(Hold, { children: h2('button', { id: 'react-ok-btn' }, 'Native') }))

// React 19: a callback ref that returns a cleanup gets the cleanup on unmount,
// not a call with null.
const refLog: string[] = (w.refLog = [])
const cleanupRoot = reactRoot(document.getElementById('react-cleanup')!)
const cleanupRef = (el: HTMLButtonElement | null) => {
  refLog.push(el ? 'attach' : 'null')
  return () => void refLog.push('cleanup')
}
cleanupRoot.render(h2(Hold, { children: h2('button', { id: 'react-cleanup-btn', ref: cleanupRef }, 'Cleanup') }))
w.unmountCleanup = () => cleanupRoot.unmount()
