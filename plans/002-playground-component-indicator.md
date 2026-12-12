# 002 — Slide one selection indicator through the playground's component list

- **Status**: DONE (2026-12-12; executed in an isolated copy, reviewed and applied)
- **Commit**: none (the repository has no commits yet; plan written 2026-12-12)
- **Severity**: LOW
- **Category**: Missed opportunities (spatial consistency); Cohesion
- **Estimated scope**: 2 files: `demo/Playground.tsx` (~6 lines), `demo/playground.css` (~40 lines)

## Problem

In the landing page playground, the component list on the left (Button, Dropdown, Switch…) marks the selected item with a background that jumps instantly from one item to the next. The segmented controls in the options panel right beside it slide a thumb between options. Two selection controls on one screen behave differently, and the jump gives no sense of where the selection moved from.

```tsx
/* demo/Playground.tsx:110-117 — current */
<nav className="pg-targets" aria-label="Component">
  <p className="field-label">Component</p>
  {TARGETS.map((t) => (
    <button key={t} type="button" aria-pressed={t === target} onClick={() => (setTarget(t), setLog([]))}>
      {t}
    </button>
  ))}
</nav>
```

```css
/* demo/playground.css:14-45 — current */
.pg-targets {
  display: grid;
  gap: 2px;
  position: sticky;
  top: 20px;
}

.pg-targets button {
  height: 34px;
  padding: 0 12px;
  border: 1px solid transparent;
  border-radius: 8px;
  background: transparent;
  color: var(--muted);
  font: inherit;
  font-size: 0.875rem;
  text-align: left;
  cursor: pointer;
  transition: background-color 150ms ease, color 150ms ease;
}

.pg-targets button[aria-pressed='true'] {
  background: var(--surface);
  color: var(--fg);
  box-shadow: 0 0 0 1px var(--line), 0 1px 2px rgb(0 0 0 / 0.04);
}
```

## Target

In the vertical (desktop) layout, one absolutely positioned thumb carries the selected item's look and slides between items:

- Values identical to the segmented thumb: `transform 220ms var(--ease-out)`, where `--ease-out` is `cubic-bezier(0.23, 1, 0.32, 1)`.
- Distance: each step is one item, 34px tall plus a 2px gap, so `translateY(calc(var(--i) * 36px))`.
- Reduced motion: `transition-duration: 0ms`, matching `.segmented-thumb`.
- Forced colors: the thumb is hidden; the existing `Highlight` rule on the pressed button stays.
- Narrow layout (≤900px, where the list becomes a horizontal scrolling strip of different-width items): the thumb is hidden and the current per-button background is kept. Do not try to animate it there.

```css
/* target — demo/playground.css */
.pg-targets-list {
  position: relative;
  display: grid;
  gap: 2px;
}

.pg-targets-thumb {
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  height: 34px;
  border: 1px solid transparent;
  border-radius: 8px;
  background: var(--surface);
  box-shadow: 0 0 0 1px var(--line), 0 1px 2px rgb(0 0 0 / 0.04);
  transform: translateY(calc(var(--i) * 36px));
  transition: transform 220ms var(--ease-out);
}

.pg-targets button {
  position: relative;
  z-index: 1;
}

.pg-targets button[aria-pressed='true'] {
  background: transparent;
  box-shadow: none;
}
```

## Repo conventions to follow

- Exemplar: the segmented control thumb in `demo/styles.css` (`.segmented-thumb`: `transform: translateX(calc(var(--i) * 100%)); transition: transform 220ms var(--ease-out);`) and its markup in `demo/ui.tsx` (`<span className="segmented-thumb" aria-hidden />` with `style={{ '--i': index } as CSSProperties}` on the parent). Mirror this pattern exactly, vertically.
- `CSSProperties` is imported from `react` as a type where needed.
- Forced-colors overrides use `@media (forced-colors: active)` blocks next to the rule they adjust.
- Reduced-motion overrides for this file live in the `@media (prefers-reduced-motion: reduce)` block in `demo/playground.css`.

## Steps

1. In `demo/Playground.tsx`, add `type CSSProperties` to the existing `react` import.
2. Replace the `TARGETS.map(...)` block inside `<nav className="pg-targets" …>` (keep the `<p className="field-label">` above it) with:
   ```tsx
   <div className="pg-targets-list" style={{ '--i': TARGETS.indexOf(target) } as CSSProperties}>
     <span className="pg-targets-thumb" aria-hidden />
     {TARGETS.map((t) => (
       <button key={t} type="button" aria-pressed={t === target} onClick={() => (setTarget(t), setLog([]))}>
         {t}
       </button>
     ))}
   </div>
   ```
3. In `demo/playground.css`, add the `.pg-targets-list` and `.pg-targets-thumb` rules from **Target** directly after `.pg-targets { … }`.
4. In `.pg-targets button { … }`, add `position: relative; z-index: 1;`.
5. Change `.pg-targets button[aria-pressed='true']` to set only `color: var(--fg);`. Move the `background` and `box-shadow` into a new rule inside the existing `@media (max-width: 900px)` block:
   ```css
   .pg-targets button[aria-pressed='true'] {
     background: var(--surface);
     box-shadow: 0 0 0 1px var(--line), 0 1px 2px rgb(0 0 0 / 0.04);
   }
   ```
6. In the same `@media (max-width: 900px)` block, add `.pg-targets-thumb { display: none; }` and `.pg-targets-list { display: flex; }` (the strip's buttons must stay in one row; `.pg-targets` there is already `display: flex; overflow-x: auto`).
7. In the existing `@media (forced-colors: active)` block for `.pg-targets button[aria-pressed='true']`, add `.pg-targets-thumb { display: none; }`.
8. In the `@media (prefers-reduced-motion: reduce)` block of `demo/playground.css`, add `.pg-targets-thumb { transition-duration: 0ms; }`.

## Boundaries

- Do NOT change `TARGETS`, `aria-pressed` semantics, the click handler or the `<nav>` element.
- Do NOT touch `demo/styles.css`, `demo/ui.tsx`, `demo/main.tsx` or `src/`.
- Do NOT animate the narrow horizontal strip.
- If the excerpts above no longer match the files, STOP and report.

## Verification

- **Mechanical**: `pnpm typecheck` passes; `pnpm test` passes (the playground tests click these buttons by role and name).
- **Feel check**: run `pnpm dev` at a window wider than 900px and click through Button → Checkbox → Switch:
  - One highlight slides between items; it never fades out and back in.
  - The slide speed and curve match the Feedback segmented control in the right panel exactly.
  - Clicking a new item mid-slide retargets from the current position without restarting.
  - At 10% playback in the DevTools Animations panel, the thumb lands exactly on each item's 34px box, with no 1–2px drift on later items (check Checkbox, the 7th item: 6 × 36px = 216px).
  - With reduced motion on, the highlight moves instantly.
  - At ≤900px width, the strip looks and behaves exactly as before.
  - In forced-colors emulation, the selected item shows the system highlight and no thumb.
- **Done when**: the thumb slides at desktop width, the narrow and forced-colors layouts are unchanged, and the tests pass.
