# 001 — Show the hero hold's result inside the button

- **Status**: DONE (2026-12-12; executed in an isolated copy, reviewed and applied)
- **Commit**: none (the repository has no commits yet; plan written 2026-12-12)
- **Severity**: MEDIUM
- **Category**: Missed opportunities (state indication)
- **Estimated scope**: 3 files: `demo/main.tsx` (~25 lines), `demo/styles.css` (~35 lines), `tests/react.spec.ts` (1 line)

## Problem

The landing page hero has one large "Hold to delete project" button. When the hold completes, the button looks exactly as it did before. The only confirmation is 13px muted text under it. Every visitor tries this button first, so the main moment of the page currently ends with no visible result where the eye is.

```tsx
/* demo/main.tsx:61-78 — current */
<div className="hero-demo rise" style={{ animationDelay: '120ms' }}>
  <Hold duration={900}>
    <Button
      id="delete"
      variant="danger"
      className="btn-lg"
      onClick={() => {
        track('delete')
        flash('Project deleted')
      }}
    >
      Hold to delete project
    </Button>
  </Hold>
  <p className="flash" role="status">
    {msg && <span key={msg.id}>{msg.text}</span>}
  </p>
</div>
```

## Target

On completion, the button's own label cross-fades from "Hold to delete project" to "Project deleted". After 1.6 s it cross-fades back. Both labels share one grid cell, so the button never changes width.

- Outgoing label: opacity 1→0, `filter: blur(0)`→`blur(2px)`, `translateY(0)`→`translateY(-4px)`.
- Incoming label: opacity 0→1, `blur(2px)`→`blur(0)`, `translateY(4px)`→`translateY(0)`.
- Transition: `opacity 200ms var(--ease-out), filter 200ms var(--ease-out), transform 200ms var(--ease-out)`, where `--ease-out` is the existing token `cubic-bezier(0.23, 1, 0.32, 1)`.
- Use CSS transitions, not keyframes, so a second completion during the swap retargets smoothly.
- Reduced motion: only the opacity cross-fade remains (no blur, no movement).
- The status message stays as a screen-reader-only live region, so the result is still announced. It is no longer shown visually under the button.

```css
/* target — add to demo/styles.css */
.hero-label {
  display: inline-grid;
}

.hero-label > span {
  grid-area: 1 / 1;
  transition:
    opacity 200ms var(--ease-out),
    filter 200ms var(--ease-out),
    transform 200ms var(--ease-out);
}

.hero-label > span:last-child,
.hero-label[data-done] > span:first-child {
  opacity: 0;
  filter: blur(2px);
}

.hero-label > span:last-child {
  transform: translateY(4px);
}

.hero-label[data-done] > span:first-child {
  transform: translateY(-4px);
}

.hero-label[data-done] > span:last-child {
  opacity: 1;
  filter: none;
  transform: none;
}
```

## Repo conventions to follow

- Easing token: `--ease-out: cubic-bezier(0.23, 1, 0.32, 1);` is defined in `demo/styles.css` `:root`. Use `var(--ease-out)` and add no new curve.
- Exemplar of this exact two-label cross-fade: the Copy button in `demo/styles.css`, under `/* Copy button: crossfades its label with a touch of blur */` (`.copy > span`, `.copy-b`, `.copy[data-copied] .copy-b`), and its markup in `demo/ui.tsx` (`CopyButton`). Imitate it.
- Reduced-motion overrides live in the single `@media (prefers-reduced-motion: reduce)` block near the end of `demo/styles.css` (it already contains `.copy > span { filter: none; transform: none; }`).
- A screen-reader-only utility already exists: `.sr-only` in `demo/styles.css`.

## Steps

1. In `demo/main.tsx`, inside `Hero()`, add state and a timer next to `const [msg, flash] = useFlash()`:
   ```tsx
   const [done, setDone] = useState(false)
   const doneTimer = useRef<ReturnType<typeof setTimeout>>(undefined)
   useEffect(() => () => clearTimeout(doneTimer.current), [])
   ```
   `useState`, `useRef` and `useEffect` are already imported at the top of the file.
2. In the same button's `onClick`, after `flash('Project deleted')`, add:
   ```tsx
   setDone(true)
   clearTimeout(doneTimer.current)
   doneTimer.current = setTimeout(() => setDone(false), 1600)
   ```
3. Replace the button's text child `Hold to delete project` with:
   ```tsx
   <span className="hero-label" data-done={done || undefined}>
     <span aria-hidden={done || undefined}>Hold to delete project</span>
     <span aria-hidden={!done || undefined}>Project deleted</span>
   </span>
   ```
4. Change `<p className="flash" role="status">` to `<p className="flash sr-only" role="status">`. Keep its children unchanged, so the live region still announces "Project deleted".
5. In `demo/styles.css`, add the `.hero-label` rules from **Target** directly after the `.copy[data-copied] .copy-b { … }` rule.
6. In the `@media (prefers-reduced-motion: reduce)` block of `demo/styles.css`, extend the existing selector `.copy > span` to `.copy > span, .hero-label > span` (same body: `filter: none; transform: none;`).
7. In `tests/react.spec.ts`, the test `'<Hold> adds no wrapper element and wires React onClick'` asserts `await expect(page.getByText('Project deleted')).toBeVisible()`. Replace that line with `await expect(page.locator('#delete')).toContainText('Project deleted')`.

## Boundaries

- Do NOT touch `demo/Playground.tsx`, `demo/playground.css`, `demo/ui.tsx` or anything under `src/`.
- Do NOT change the button's `id`, `variant`, `className`, `Hold` props or `track('delete')` call.
- Do NOT remove the `useFlash` hook or the live region; only hide the region visually.
- Do NOT add dependencies.
- If the code at `demo/main.tsx:61-78` no longer matches the excerpt above, STOP and report rather than improvising.

## Verification

- **Mechanical**: `pnpm typecheck` passes; `pnpm build:demo` succeeds; `pnpm test` passes (51 tests).
- **Feel check**: run `pnpm dev`, open http://localhost:5173, then hold the red hero button until it completes:
  - The label changes in place to "Project deleted", and after ~1.6 s changes back.
  - The button's width does not change at any point. Measure it in DevTools before and after.
  - Hold to completion again while "Project deleted" is showing: no jump and no restart from zero.
  - In DevTools, open the Animations panel, set playback to 10%, and confirm both labels move in opposite directions by 4px with no frame where both are fully opaque.
  - In the Rendering panel, set `prefers-reduced-motion: reduce` and confirm the swap is an opacity cross-fade only, with no blur and no movement.
  - With VoiceOver or NVDA, confirm "Project deleted" is announced once on completion.
- **Done when**: the label swap is visible on completion, the width is stable, and all checks above pass.
