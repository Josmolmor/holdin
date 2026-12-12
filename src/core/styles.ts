// One stylesheet, injected on first use. The feedback lives in an `::after`
// pseudo-element of the held element, so it follows the element's shape,
// transforms, scrolling and layout without any extra DOM in the component.
// Hosts that cannot carry a pseudo-element get a top-layer overlay instead,
// which uses the same rules. Extra styles (holdit/extras) add their own CSS
// here the first time they're used.
const CSS =
  '@property --hold-p{syntax:"<number>";inherits:true;initial-value:0}' +
  '[data-hold],[data-hold-zone]{-webkit-touch-callout:none;-webkit-user-select:none;user-select:none;touch-action:manipulation}' +
  '[data-hold-pos]{position:relative}' +
  '[data-hold-fx]::after{content:"";position:absolute;inset:0;border-radius:inherit;pointer-events:none;' +
  // Invisible at rest: only the animations make it visible. A frame painted before
  // they take over (a GPU compositor's first frame, say) then shows nothing,
  // never a full, unclipped fill.
  'background:var(--hold-c,currentColor);opacity:0}' +
  // ring and border: a conic sweep masked down to a band (outside the edge, or inside it).
  '[data-hold-fx=ring]::after,[data-hold-fx=border]::after{padding:var(--hold-ring-width,2px);' +
  'background:conic-gradient(from var(--hold-a,0deg),var(--hold-c,currentColor) calc(var(--hold-p)*1turn),#0000 0);' +
  'mask:linear-gradient(#000 0 0) content-box exclude,linear-gradient(#000 0 0)}' +
  '[data-hold-fx=ring]::after{inset:calc(-1*var(--hold-ring-offset,4px));border-radius:var(--hold-r);' +
  'background:conic-gradient(from var(--hold-a,0deg),var(--hold-c,var(--hold-g)) calc(var(--hold-p)*1turn),#0000 0)}'

let sheet: HTMLStyleElement | undefined

export function injectStyles(): void {
  if (sheet) return
  sheet = document.createElement('style')
  sheet.setAttribute('data-holdit', '')
  sheet.textContent = CSS
  document.head.append(sheet)
}

/** Appends CSS for an extra style or effect. */
export function addStyles(css: string): void {
  injectStyles()
  sheet!.textContent += css
}
