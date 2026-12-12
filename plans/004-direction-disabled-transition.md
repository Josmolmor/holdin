# 004 — Fade the Direction control into its disabled state

- **Status**: DONE (2026-12-12; executed in an isolated copy, reviewed and applied)
- **Commit**: none (the repository has no commits yet; plan written 2026-12-12)
- **Severity**: LOW
- **Category**: Missed opportunities (preventing a jarring change)
- **Estimated scope**: 1 file: `demo/styles.css` (~15 lines)

## Problem

In the landing page playground, choosing Feedback "none" disables the Direction control. It snaps to 45% opacity in a single frame, and its help text ("Applies to the fill and ring feedback.") pops in below it, pushing the controls under it down at the same instant. The change happens away from where the user clicked, so the abrupt jump reads as a glitch.

```tsx
/* demo/ui.tsx:101-105 — current (no change needed here) */
{showHelp && (
  <p id={helpId} className="field-help">
    {help}
  </p>
)}
```

```css
/* demo/styles.css:285-289 — current */
.field-help {
  margin: 6px 0 0;
  font-size: 0.75rem;
  color: var(--muted);
}

/* demo/styles.css:345-347 — current */
.segmented-field:disabled .segmented {
  opacity: 0.45;
}
```

## Target

- The segmented control's opacity transitions: `transition: opacity 150ms ease`. Use `ease` because this is a color/opacity change, per the repo's rule for state color changes.
- The help text fades in when it appears, using `@starting-style` (entry without JS): opacity 0 → 1 over `150ms ease`. It disappears instantly when removed; motion on that exit adds no information.
- Scope the entry fade to help text inside a segmented field (`.segmented-field > .field-help`) only. `.field-help` is also used in the "Disable hold" checkbox (`.pg-toggle .field-help`), which is always rendered and must not fade on page load.
- Reduced motion: no override. Opacity fades are allowed under reduced motion, and nothing moves.

```css
/* target — demo/styles.css */
.segmented {
  /* existing declarations unchanged … */
  transition: opacity 150ms ease;
}

.segmented-field > .field-help {
  transition: opacity 150ms ease;
}

@starting-style {
  .segmented-field > .field-help {
    opacity: 0;
  }
}
```

## Repo conventions to follow

- Color and opacity state changes in this repo use `ease` with 150ms. Exemplar: `.pg-targets button { transition: background-color 150ms ease, color 150ms ease; }` in `demo/playground.css`, and `.segmented label { transition: color 150ms ease; }` in `demo/styles.css`.
- Write `@starting-style` as a top-level at-rule wrapping the selector (as above), not nested inside the rule, so it works without CSS nesting support.

## Steps

1. In `demo/styles.css`, find the `.segmented { … }` rule (under `/* ---------- Segmented control ---------- */`). Add `transition: opacity 150ms ease;` as its last declaration. It currently has no `transition`.
2. Directly after the `.field-help { … }` rule, add:
   ```css
   .segmented-field > .field-help {
     transition: opacity 150ms ease;
   }

   @starting-style {
     .segmented-field > .field-help {
       opacity: 0;
     }
   }
   ```

## Boundaries

- Do NOT change `demo/ui.tsx` or `demo/Playground.tsx` markup.
- Do NOT animate height, margins or the controls below the help text; only opacity is animated.
- Do NOT add a fade to `.pg-toggle .field-help`.
- Do NOT touch `src/`.

## Verification

- **Mechanical**: `pnpm build:demo` succeeds; `pnpm test` passes.
- **Feel check**: run `pnpm dev`, scroll to the playground, then switch Feedback between "fill" and "none" several times quickly:
  - Direction dims and brightens smoothly, never in one frame.
  - The help text fades in under Direction when "none" is selected and vanishes immediately when it is not.
  - Rapid toggling never leaves Direction stuck at an in-between opacity once you stop.
  - Reload the page: the "Disable hold" help text appears with no fade.
  - At 10% playback in the DevTools Animations panel, the help text's opacity runs 0 → 1 over 150ms.
- **Done when**: both transitions behave as above and the tests pass.
