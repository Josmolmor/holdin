# 003 — Scroll smoothly to in-page anchors

- **Status**: DONE (2026-12-12; executed in an isolated copy, reviewed and applied)
- **Commit**: none (the repository has no commits yet; plan written 2026-12-12)
- **Severity**: LOW
- **Category**: Missed opportunities (spatial consistency)
- **Estimated scope**: 1 file: `demo/styles.css` (~6 lines)

## Problem

The landing page top bar links "Playground" and "Install" jump to `#playground` and `#install` instantly. On a long page the content teleports, and the reader loses where they were in relation to where they landed.

```tsx
/* demo/main.tsx:46-47 — current (no change needed here) */
<a href="#playground">Playground</a>
<a href="#install">Install</a>
```

```css
/* demo/styles.css:32-35 — current */
/* In-page jumps (#playground, #install) land with breathing room above. */
html {
  scroll-padding-top: 32px;
}
```

## Target

Native smooth scrolling for anchor jumps, only when the user has not asked for reduced motion. The browser controls the duration and curve; that is intended, and no custom JS scroller is added.

```css
/* target */
/* In-page jumps (#playground, #install) land with breathing room above. */
html {
  scroll-padding-top: 32px;
}

/* …and travel there, unless the reader prefers reduced motion. */
@media (prefers-reduced-motion: no-preference) {
  html {
    scroll-behavior: smooth;
  }
}
```

## Repo conventions to follow

- Motion that moves content is opt-in under `prefers-reduced-motion`. Elsewhere this repo uses a `reduce` override block (end of `demo/styles.css`). For a property whose base state is "no motion", the `no-preference` form above is the correct and simpler gate. Keep it next to the `html` rule so the two scroll settings read together.

## Steps

1. In `demo/styles.css`, directly after the `html { scroll-padding-top: 32px; }` rule, add the `@media (prefers-reduced-motion: no-preference)` block from **Target**.

## Boundaries

- Do NOT add JavaScript scrolling (`scrollIntoView({ behavior })`, scroll libraries).
- Do NOT change `scroll-padding-top` or any markup.
- Do NOT touch any other file.

## Verification

- **Mechanical**: `pnpm build:demo` succeeds; `pnpm test` passes. Some tests call `scrollIntoViewIfNeeded()`, which is unaffected by `scroll-behavior`. If a test flakes on scroll timing, STOP and report it rather than editing the tests.
- **Feel check**: run `pnpm dev`, open http://localhost:5173:
  - Click "Playground" in the top bar: the page glides down and stops with the "Playground" heading 32px from the top.
  - Click "Install": same, landing on the install pill.
  - Load http://localhost:5173/#playground directly: the page lands at the anchor. A smooth scroll on initial load is acceptable browser behavior; report it only if it looks broken.
  - In the DevTools Rendering panel, set `prefers-reduced-motion: reduce`: both links jump instantly again.
- **Done when**: anchor jumps are smooth by default and instant under reduced motion.
