import { hold, type HoldController } from 'holdit'
import { ATTRS, optionsFrom } from '../shared/attrs'

const ATTR = 'data-holdit'

/** Reads options from `data-holdit-*` attributes, such as `data-holdit-duration="1000"`. */
const read = (el: HTMLElement) => optionsFrom((k) => el.getAttribute(`${ATTR}-${k}`), el)

/**
 * Makes every element with a `data-holdit` attribute hold-to-activate, now and
 * as elements are added, changed or removed. Options come from
 * `data-holdit-*` attributes; lifecycle arrives as `holdstart`, `holdcancel`,
 * `holdcomplete` and `holdrepeat` events. Returns a function that stops watching and
 * undoes everything.
 *
 * @example
 * <button data-holdit data-holdit-duration="1000">Delete</button>
 * <script type="module">import { auto } from 'holdit/auto'; auto()</script>
 */
export function auto(root: ParentNode = document): () => void {
  const ctrls = new Map<HTMLElement, HoldController>()
  const sync = (el: HTMLElement) => {
    const ctrl = ctrls.get(el)
    if (el.isConnected && el.hasAttribute(ATTR)) {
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
    for (const r of records) {
      if (r.type === 'attributes') sync(r.target as HTMLElement)
      r.addedNodes.forEach(scan)
      // Removed subtrees: drop any controller whose element left the document.
      if (r.removedNodes.length) for (const el of [...ctrls.keys()]) if (!el.isConnected) sync(el)
    }
  })
  // Only our own attributes: holdit writes others (data-hold, aria-description)
  // on these elements, and watching those would loop.
  const attributeFilter = [ATTR, ...ATTRS.map((k) => `${ATTR}-${k}`)]
  observer.observe(root as Node, { subtree: true, childList: true, attributes: true, attributeFilter })
  return () => {
    observer.disconnect()
    ctrls.forEach((c) => c.destroy())
    ctrls.clear()
  }
}

export type { HoldController, HoldFeedback, HoldOptions } from 'holdit'
