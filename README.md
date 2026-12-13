<h1>
  <a href="https://holdin.molina.digital">
    <picture>
      <source media="(prefers-color-scheme: dark)" srcset="https://holdin.molina.digital/logo-dark.png">
      <img src="https://holdin.molina.digital/logo-light.png" alt="holdin" width="161" height="81">
    </picture>
  </a>
</h1>

Turn any button, link, menu trigger or form control into a **press-and-hold** interaction. The component doesn't need to change.

- **Works with any component.** It intercepts input before your framework sees it, then replays the original interaction when the hold completes. Components that act on `click`, `pointerdown` or keys behave as usual, including Radix and shadcn components and native links, checkboxes, `<details>` and `<select>`.
- **Feedback that adapts on its own.** It draws in the element's own text color, clipped to its exact shape. It follows transforms, scrolling and layout, and adds no wrapper element.
- **Small and fast.** About 4.4 kB brotli (extras are separate and tree-shaken), no dependencies, and one shared listener for the whole page. The timer *is* the animation (Web Animations API), so there's no per-frame JavaScript.
- **Pointer, touch and keyboard.** Hold Enter or Space; Escape cancels. Mobile long-press menus and text selection are suppressed.

```sh
npm i holdin      # or: pnpm add holdin · yarn add holdin · bun add holdin
```

**Requirements:** React 18+, Vue 3.3+, Svelte 4 or 5, Solid 2, or no framework at all. Browsers from 2024 on (Chrome and Edge 117+, Safari 17.4+, Firefox 128+): it uses the Popover API, `@property` and Web Animations.

Every example below is a complete file: paste it and it works. No options are needed; the defaults are a good start, and the playground on the demo site (`pnpm dev` locally) shows what each option does.

## React

```tsx
'use client' // Next.js App Router only: the button has a click handler

import { Hold } from 'holdin/react'

export function DeleteProject() {
  return (
    <Hold>
      <button onClick={() => alert('Project deleted')}>Delete project</button>
    </Hold>
  )
}
```

`<Hold>` renders no DOM of its own. It attaches to its child's element through the child's `ref`, so a child component must pass its ref on to a DOM element. Native elements, shadcn and Radix components, and React 19 components that spread their props all do; in React 18, wrap your own components in `forwardRef`. If a child doesn't, `<Hold>` says so in the console during development.

It wraps triggers too:

```tsx
<DropdownMenu.Root>
  <Hold>
    <DropdownMenu.Trigger asChild><Button>Options</Button></DropdownMenu.Trigger>
  </Hold>
  …
</DropdownMenu.Root>
```

Or use the hook:

```tsx
const ref = useHold({ duration: 800, onProgress: setProgress })
return <button ref={ref} onClick={archive}>Archive</button>
```

## Vue

```vue
<script setup>
import { vHold } from 'holdin/vue'
</script>

<template>
  <button v-hold="{ duration: 900 }" @click="deleteProject">Delete project</button>
  <button v-hold="900" @click="deleteProject">Shorthand: a duration in ms</button>
</template>
```

Outside `<script setup>`, register it with `app.directive('hold', vHold)`.

## Svelte

```svelte
<script>
  import { hold, holdin } from 'holdin/svelte'
</script>

<!-- Action -->
<button use:hold={{ duration: 900 }} onclick={deleteProject}>Delete project</button>

<!-- Svelte 5 attachment -->
<button {@attach holdin({ duration: 900 })} onclick={deleteProject}>Delete project</button>
```

## Solid

Solid 2 ref directive. Pass an accessor to keep the options reactive:

```tsx
import { hold } from 'holdin/solid'

<button ref={hold({ duration: 900 })} onClick={deleteProject}>Delete project</button>
<button ref={hold(() => ({ duration: duration() }))} onClick={deleteProject}>Reactive</button>
```

## Plain HTML

No build step and no per-element JavaScript: mark elements with `data-holdin`, and set options with `data-holdin-*` attributes. `auto()` also picks up elements added later (htmx, server-rendered fragments).

```html
<button data-holdin data-holdin-duration="900" onclick="alert('Project deleted')">Delete project</button>

<script type="module">
  // No bundler: load from a CDN. With one, import from 'holdin/auto' instead.
  import { auto } from 'https://esm.sh/holdin/auto'
  const stop = auto()
  document.addEventListener('holdcomplete', (e) => console.log('held', e.target))
</script>
```

Lifecycle arrives as `holdstart`, `holdcancel`, `holdcomplete` and `holdrepeat` DOM events. To use extra styles by name (`data-holdin-feedback="glow"`), register them first; see *Extras*.

## Web component

For frameworks without an adapter, or markup you don't control: `<hold-in>` makes its first child hold-to-activate. Options are plain attributes, and lifecycle arrives as `holdstart`, `holdcancel`, `holdcomplete` and `holdrepeat` events on the wrapper. It uses `display: contents`, so it doesn't affect layout.

```html
<hold-in duration="900" feedback="ring" done="check">
  <button>Delete project</button>
</hold-in>

<script type="module">
  import { define } from 'holdin/element'
  define() // registers <hold-in>; pass a name to use another tag
</script>
```

## Vanilla

```ts
import { hold } from 'holdin'

const ctrl = hold(document.querySelector('#delete')!, { duration: 1000 })
ctrl.update({ duration: 600 }) // change options
ctrl.destroy() // undo everything
```

## Options

| Option | Default | |
| --- | --- | --- |
| `duration` | `800` | How long to hold, in ms. |
| `threshold` | `120` | The tap window, in ms. Progress starts at the press but fades in over this time, so a tap leaves only a faint shimmer and a hold shows its real progress from the first frame. `onStart` and `onCancel` fire only for presses longer than this. |
| `feedback` | `'fill'` | `'fill'`: a translucent wipe. `'ring'`: a trace just outside the outline. `'border'`: the same trace inside the edge, never clipped by a parent. `'none'`: no visuals (see *Styling it yourself*). More styles, `underline`, `glow` and `text`, are imported from `holdin/extras` (see *Extras*). |
| `from` | see right | Where the progress starts. `fill` grows from `'left'`, `'right'`, `'top'` or `'bottom'` (default: the reading start), or `'pointer'`: a circle spreading from where the press landed. `ring` and `border` start tracing at an edge and run clockwise (default: `'top'`). Extra styles declare the directions they support. |
| `easing` | `'linear'` | Progress curve. `'heavy'` starts slow and speeds up, for a weightier feel; any CSS easing works. The hold still takes exactly `duration`. |
| `steps` | | Show the progress in this many discrete stages, for staged confirmation. |
| `trigger` | `'complete'` | `'complete'` fires when the hold finishes. `'release'` waits for the user to let go and passes the real, trusted pointer up and click through. |
| `repeat` | `false` | Keep firing while still held after completing, faster each time (down to 60 ms), like a stepper's + button. `true` starts at 400 ms between repeats; a number sets that first gap. |
| `done` | `'fade'` | Completion effect: `'fade'`, `'flash'` (a visible pulse before fading), or an effect such as `check` from `holdin/extras`. |
| `cancel` | `'rewind'` | Early release: `'rewind'` runs back quickly; `'snap'` removes the feedback at once. |
| `offset` | `4` (ring), `3` (underline) | Gap in pixels between the element and feedback drawn around it: `ring`, or `underline` from extras. Negative values pull it inward. |
| `color` | adaptive | Feedback color: any CSS color or `var(--…)` ([Colors](#colors)). By default, feedback drawn on the element uses its text color. Feedback drawn around it (ring, underline, glow) uses its fill or text color, whichever stands out more against what's behind it. |
| `replay` | `true` | Replay the original interaction on completion. Set it to `false` to skip synthetic events. With `trigger: 'release'`, the real pointer release and click still pass through. For callback-only activation use `trigger: 'complete'` and `replay: false`. |
| `disabled` | `false` | Turn the hold off; interactions pass straight through. Elements that are `disabled` or `aria-disabled="true"` start no hold either. |
| `allowAssistiveClick` | `true` | Let clicks with `detail === 0` (from assistive technology or `element.click()`) through without a hold. |
| `label` | `'Press and hold to activate'` | Set as `aria-description`. `false` sets none. |
| `haptics` | `true` | Vibrate on completion where supported: a short tap, or your own pattern (`[20, 40, 20]`). `false` turns it off. |
| `sound` | | Play a sound on completion. Either a file's URL, or a function that plays a sound, such as `tick` from `holdin/extras` (a short synthesized click, no file to load). The file can be any format browsers play (MP3, WAV, OGG, M4A), at a path on your site (`'/sounds/done.mp3'`) or a full `https://` link; other origins work without CORS. It starts loading at the press, so it's ready when the hold completes, and a file that fails to load is ignored. |
| `onStart`, `onProgress`, `onCancel`, `onComplete`, `onRepeat` | | Lifecycle callbacks. `onProgress(p)` runs each frame with values from 0 to 1; `onRepeat(n)` runs for each repeat. |
| `onState` | | Called on every move of the press's state machine, with `(state, previous, el)`. See *State machine*. |

### Which options pair together

Most options combine freely. A few only mean something together, and the types allow only those pairings, so a combination that would silently do nothing is a compile error:

| Option | Works with |
| --- | --- |
| `from: 'pointer'` | `fill`, and `text` from extras |
| `from` (an edge) | `fill`, `ring`, `border`; extras accept what they declare (`underline`: `'left'`/`'right'`; `glow`: none) |
| `from` (any) | not `none`, which has no direction |
| `done: 'flash'` | any feedback except `none`, which draws nothing to flash |
| `offset` | `ring`, and `underline` from extras (feedback drawn around the element) |
| `repeat` | `trigger: 'complete'` (release mode fires on letting go, so there is nothing to repeat) |

Directions for extra styles are inferred from the style object, so pass options inline to `hold()` or `<Hold>` to get that check. Building options from runtime state (a settings screen, say)? TypeScript can't prove a pairing it only sees at runtime, so cast once at that point: `options as HoldOptions`. In plain JavaScript an option that doesn't apply is ignored.

## Extras

Rarer styles and effects live in `holdin/extras`. Each is a separate export, so your bundle includes only the ones you import, and the core stays small for everyone else.

```ts
import { hold } from 'holdin'
import { check, glow, text, tick, underline } from 'holdin/extras'

hold(button, { feedback: glow, done: check, sound: tick })
hold(link, { feedback: underline, from: 'right' })
hold(label, { feedback: text, from: 'pointer' })
```

| Export | Kind | |
| --- | --- | --- |
| `underline` | feedback | A line growing along the bottom edge. Suits links. |
| `glow` | feedback | The element squeezes slightly as a glow in its own color grows around it. |
| `text` | feedback | The label dims, then fills back in at full strength. Plain-text elements only; others get the fill. |
| `check` | completion effect | Covers the element in its own color and draws a check mark. Works with any feedback, `none` included. |
| `tick` | sound | A short, quiet click, synthesized with Web Audio. |

When options arrive as strings (HTML attributes, `holdin/auto`, `<hold-in>`), register the extras you use once: `register(glow, check)` from `holdin`. Then `data-holdin-feedback="glow"` works.

### Your own feedback styles

A feedback style is an object with a `name`, optional `css`, and a `draw()` that returns the progress animation. The core handles everything else: blocking and replaying input, the tap window, rewinding, completion and cleanup. `draw()` gets the element, the computed style, the timing (duration, curve and `pseudoElement: '::after'`), the press point and helpers. `fadeIn()` fades the feedback in over the tap window; `follow()` keeps another animation in step with the progress.

```ts
import type { Feedback } from 'holdin'

/** A bar along the top edge. Declares the directions it supports, so TypeScript enforces them. */
export const topBar: Feedback<'left' | 'right'> = {
  name: 'top-bar',
  css: '[data-hold-fx=top-bar]::after{bottom:auto;height:3px;opacity:1;transform-origin:var(--o,left)}',
  draw({ host, timing, from, fadeIn }) {
    host.style.setProperty('--o', from === 'right' ? 'right' : 'left')
    fadeIn()
    return host.animate([{ transform: 'scaleX(0)' }, { transform: 'scaleX(1)' }], timing)
  },
}
```

A style drawn around the element can take the `offset` option too: read `var(--hold-ring-offset)` in its CSS and declare it in the type, `Feedback<'left' | 'right', true>`.

Completion effects work the same way: `{ name, run(el) }`, where `run` returns how long it lasts in ms. `overlay()`, `backdrop()` and `reveal()` are exported to help.

## State machine

Each press is a small, explicit state machine. Every move goes through one table (`NEXT`, exported), so the behavior is easy to follow, test and observe.

```
idle ──press──▶ pressing ──threshold──▶ holding ──complete──▶ finishing ──▶ idle
                  │                       │  ├─(trigger: 'release')─▶ armed ──let go──▶ passing ──▶ finishing
                  │                       │  └─(repeat)────────────▶ repeating ──let go──▶ finishing
                  └──let go / leave──▶ rewinding ◀──let go / leave──┘
                                         │  └──press again──▶ holding
                                         └──rewound──▶ idle
```

| State | Meaning |
| --- | --- |
| `pressing` | Drawn, fading in over the tap window, but not yet announced: it may still be a tap. |
| `holding` | Past the threshold; `onStart` has fired. |
| `armed` | Release mode: complete, waiting for the user to let go. |
| `passing` | Release mode: the real release and click are passing through. |
| `repeating` | Complete and still held, firing again on a timer. |
| `rewinding` | Let go early; the progress runs back (or snaps away). |
| `finishing` | The completion effect is playing out. |

Three ways to read it: the `onState(state, previous, el)` option, `controller.state`, and the element's `data-hold-state` attribute. `data-hold` keeps the coarse, stable values for styling: `holding`, `done` or `idle`.

## App-wide defaults

```ts
import { configure } from 'holdin'

configure({ duration: 1000, feedback: 'ring', done: 'check' })
```

Each element's own options still win. The defaults apply to holds created or updated afterwards.

## Theming

The built-in feedback reads these CSS variables, so you can tune it from your own stylesheet:

| Variable | Default | |
| --- | --- | --- |
| `--hold-c` | adaptive | Feedback color (the `color` option sets it). |
| `--hold-opacity` | `0.22` | Strength of the `fill`. |
| `--hold-ring-width` | `2px` | Thickness of `ring`, `border` and `underline`. |
| `--hold-ring-offset` | `4px` (`3px` for `underline`) | Gap between the element and the `ring` or `underline`. The `offset` option sets it per element. |
| `--hold-glow` | `8px` | Reach of the `glow`. |

```css
.danger-zone [data-hold] {
  --hold-opacity: 0.35;
  --hold-ring-width: 3px;
}
```

### Colors

`color` (and `--hold-c`) takes any CSS color: `'#e11d48'`, `'rebeccapurple'`, `'oklch(0.63 0.24 17)'`, `'light-dark(#e11d48, #fb7185)'`, `'color-mix(in oklch, red, blue)'` or a variable, `'var(--brand)'`. Variables resolve where the element is, so one defined on any ancestor works, including on inputs and images (drawn in an overlay outside the element).

Without `color`, feedback drawn around the element picks its fill or text color by a rough RGB brightness estimate, not a contrast check. With `oklch()` or Display P3 colors, translucent backgrounds or gradients, set `color` yourself and check it in light and dark themes.

### Tailwind CSS

With Tailwind v4, import the `hold-*` utility once, next to Tailwind:

```css
@import "tailwindcss";
@import "holdin/tailwind.css";
```

Then set the hold color with a class, from any color in your theme (`red-500`, `primary`, `muted-foreground`, your own), with variants:

```tsx
<Hold>
  <Button className="hold-primary dark:hold-white">Delete project</Button>
</Hold>
```

`hold-[#e11d48]` takes an arbitrary color. The `color` option works too, with a theme variable: `color="var(--color-primary)"`. On Tailwind v3, use an arbitrary property: `className="[--hold-c:theme(colors.rose.500)]"`.

## Styling it yourself

With `feedback: 'none'`, use the state attribute and the progress variable:

```css
[data-hold='holding'] { … }
[data-hold='done'] { … }
.my-button { scale: calc(1 - var(--hold-p) * 0.05); }
```

`--hold-p` is a registered `<number>` from 0 to 1.

## How it works

1. A single capture-phase listener on `window` runs before any framework or component handler. On a registered element it stops `pointerdown`, `mousedown`, `click`, Enter and Space, and similar events.
2. A Web Animation on the element's `::after` draws the progress (`clip-path` for the fill, a masked `conic-gradient` for the ring). The animation's `finish` event is the timer. Releasing early rewinds it in at most about 200 ms; pressing again during the rewind picks up where it left off.
3. On completion it replays the original sequence: `pointerdown`, `mousedown`, `pointerup`, `mouseup`, `click`, or the keys. A native `<select>` also gets `showPicker()`.

Elements that can't have a `::after` (`<input>`, `<select>`, `<img>`…) or already use one get the same feedback from a temporary overlay in the top layer. A statically positioned element is given `position: relative` only while a hold is in progress.

## Troubleshooting

**Nothing happens when I hold.** In React, the wrapped component must pass its `ref` on to a DOM element (React 18: `forwardRef`); `<Hold>` warns in the console during development when it can't attach. Also check the element isn't `disabled` or `aria-disabled="true"`, or inside another held element.

**My menu still opens on a plain click.** Wrap the element that opens it, not the menu: `<Hold><DropdownMenu.Trigger asChild><button/></DropdownMenu.Trigger></Hold>`.

**Next.js says event handlers can't be passed.** The file that renders the button needs `'use client'`, because the button has a click handler. That's React's rule.

**A second hold starts while my success state shows.** Mark the element unavailable until it resets: `aria-disabled="true"` keeps keyboard focus, `disabled` drops it. holdin starts no hold on either. With `aria-disabled`, also ignore clicks in your handler, as for any `aria-disabled` control.

**TypeScript rejects my options.** Some options only work together (see *Which options pair together*); the error names the pair. For options built from runtime state, cast once: `options as HoldOptions`.

**A screen-reader click goes straight through.** Deliberate: assistive technology can't press and hold. Set `allowAssistiveClick: false` if the action must always be held.

**`data-holdin-feedback="glow"` gives a plain fill.** Extra styles are separate imports: `register(glow)` once (see *Extras*).

Still stuck? [Open an issue](https://github.com/Josmolmor/holdin/issues/new?template=bug.yml) with the options you used and your browser.

## Caveats

- Replayed events have `isTrusted: false`. Browser APIs that need a user gesture (popups, clipboard, fullscreen) still work, because the real press counts as one for a limited time: about 5 s in Chromium, and possibly less elsewhere. Long holds in other browsers may need `trigger: 'release'`. Handlers that reject untrusted events won't run; use `trigger: 'release'` for those.
- While a hold is in progress, page-level listeners such as "click outside" don't see the press until it completes.
- One hold at a time; extra touch points are ignored.

## Development

```sh
pnpm dev     # demo at http://localhost:5173 (fixture.html is the test page)
pnpm test         # Playwright: Chromium, WebKit, mobile touch emulation
pnpm test:matrix  # every visual combination, one test each (~1,800 tests, ~5 min)
pnpm size
```

Releases come from version tags: `npm version patch` (or `minor`, `major`), then `git push --follow-tags`. CI tests the tag, publishes it to npm and creates the matching [GitHub release](https://github.com/Josmolmor/holdin/releases).

## License

MIT
