# Animation plans

These plans were written by `improve-animations` from the `find-animation-opportunities` review of the landing page (`demo/`). Each plan is self-contained and can be run by any agent.

| # | Title | Severity | Status |
| --- | --- | --- | --- |
| [001](001-hero-completion-label-swap.md) | Show the hero hold's result inside the button | MEDIUM | DONE |
| [002](002-playground-component-indicator.md) | Slide one selection indicator through the playground's component list | LOW | DONE |
| [003](003-smooth-in-page-scroll.md) | Scroll smoothly to in-page anchors | LOW | DONE |
| [004](004-direction-disabled-transition.md) | Fade the Direction control into its disabled state | LOW | DONE |

## Recommended execution order

1. **003**: a one-rule CSS change. It's a good warm-up that confirms the executor can follow a plan.
2. **004**: CSS only, in `demo/styles.css`.
3. **001**: the highest-impact change; it touches `demo/main.tsx`, `demo/styles.css` and one test line.
4. **002**: `demo/Playground.tsx` and `demo/playground.css`.

## Dependencies

- No plan depends on another.
- 001, 003 and 004 all edit `demo/styles.css`, in different rules. Run them one after another, not in parallel, to avoid edit conflicts.
- 001 changes one assertion in `tests/react.spec.ts`; run the full suite (`pnpm test`) after it.

Run a plan with `improve-animations execute <plan>`, or hand the file to any agent.
