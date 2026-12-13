import { hold, type HoldController } from 'holdin'
import { ATTRS, optionsFrom } from '../shared/attrs'

const ATTR = 'data-holdin'

/** Reads options from `data-holdin-*` attributes, such as `data-holdin-duration="1000"`. */
const read = (el: HTMLElement) => optionsFrom((k) => el.getAttribute(`${ATTR}-${k}`), el)

/**
 * Makes every element with a `data-holdin` attribute hold-to-activate, now and
 * as elements are added, changed or removed. Options come from
 * `data-holdin-*` attributes; lifecycle arrives as `holdstart`, `holdcancel`,
 * `holdcomplete` and `holdrepeat` events. Returns a function that stops watching and
 * undoes everything.
 *
 * @example
 * <button data-holdin data-holdin-duration="1000">Delete</button>
 * <script type="module">import { auto } from 'holdin/auto'; auto()</script>
 */
export function auto(root: ParentNode = document): () => void {
  const ctrls = new Map<HTMLElement, HoldController>()
  const sync = (el: HTMLElement) => {
    const ctrl = ctrls.get(el)
    if (root.contains(el) && el.hasAttribute(ATTR)) {
      if (ctrl) ctrl.update(read(el))
      else ctrls.set(el, hold(el, read(el)))
    } else if (ctrl) {
      ctrl.destroy()
      ctrls.delete(el)
    }
  }
  // Accepts the document or a fragment as well as elements.
  const scan = (node: Node) => {
    if (node instanceof HTMLElement) sync(node)
    if ('querySelectorAll' in node) (node as ParentNode).querySelectorAll<HTMLElement>(`[${ATTR}]`).forEach(sync)
  }
  scan(root as Node)
  const observer = new MutationObserver((records) => {
    const changed = new Set<HTMLElement>()
    let removed = false
    for (const r of records) {
      if (r.type === 'attributes') changed.add(r.target as HTMLElement)
      r.addedNodes.forEach(scan)
      if (r.removedNodes.length) removed = true
    }
    changed.forEach(sync)
    // Sweep once per delivery, even for thousands of separate removals.
    if (removed) for (const el of ctrls.keys()) if (!root.contains(el)) sync(el)
  })
  // Only our own attributes: holdin writes others (data-hold, aria-description)
  // on these elements, and watching those would loop.
  const attributeFilter = [ATTR, ...ATTRS.map((k) => `${ATTR}-${k}`)]
  observer.observe(root as Node, { subtree: true, childList: true, attributes: true, attributeFilter })
  return () => {
    observer.disconnect()
    ctrls.forEach((c) => c.destroy())
    ctrls.clear()
  }
}

export type { HoldController, HoldFeedback, HoldOptions } from 'holdin'
