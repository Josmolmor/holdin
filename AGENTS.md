# holdin: notes for coding agents

`holdin` turns any element into press-and-hold. Zero dependencies, ESM only, size-budgeted.

## Commands

| Command | What it does |
| --- | --- |
| `pnpm typecheck` | `tsc` over `src`, `demo` and `tests`, including the type tests in `tests/types.ts` |
| `pnpm build` | `tsdown`: every entry to `dist/` with `.d.ts` |
| `pnpm size` | `size-limit` budgets per entry; run after `pnpm build`, fails over budget |
| `pnpm test` | Playwright: Chromium, WebKit, mobile touch emulation |
| `pnpm test:matrix` | Every visual combination (~1,800 tests, ~5 min, Chromium) |
| `pnpm dev` | Demo and landing page on `http://localhost:5173` |
| `node scripts/render-assets.mjs` | Re-render `demo/public/og.png` and `apple-touch-icon.png` after changing `scripts/og.html` or `favicon.svg` |

Done means: `typecheck`, `build`, `size` and `test` pass.

Releasing: `npm version patch|minor|major`, then `git push --follow-tags`. The tag runs `.github/workflows/release.yml`, which tests, publishes to npm (trusted publishing, no token) and creates the matching GitHub release. Never run `npm publish` by hand. Run `test:matrix` when touching drawing, completion or cancel code.

## Layout

- `src/core/machine.ts`: the press lifecycle as an explicit state machine (`NEXT` table). **Read this first.**
- `src/core/hold.ts`: the engine. One capture listener on `window` blocks input on registered elements and replays it on completion. Every state change goes through `to()`; never assign `g.state` directly.
- `src/core/plugin.ts`: the `Feedback` and `DoneEffect` interfaces, the name registry and helpers (`overlay`, `backdrop`).
- `src/core/types.ts`: options. Pairing rules live in the `FeedbackOptions` and `TriggerOptions` unions.
- `src/extras/`: optional styles and effects (`underline`, `glow`, `text`, `check`, `tick`), kept out of the core for size.
- `src/react`, `vue`, `svelte`, `solid`, `auto`, `element`: thin adapters; `src/shared/attrs.ts` parses HTML attributes.
- `demo/`: landing page (`main.tsx`), playground, headless gallery, and test fixtures (`fixture.html`, `frameworks.html`, `matrix.html`; dev server only, never built). Site metadata needing the public URL comes from `package.json` `homepage` (see `siteMeta()` in `demo/vite.config.ts`); `demo/llms.txt` is the source of `/llms.txt`.

## Rules

- **Size:** the core is budgeted (see `size-limit` in `package.json`). New optional features go in `src/extras/` as plugins, not in the core.
- **Pairings:** when adding an option that only works with some others, encode it in the unions in `types.ts`, add `@ts-expect-error` cases to `tests/types.ts`, and extend `tests/matrix.spec.ts`.
- **State:** a new phase means a new state in `machine.ts` with its moves in `NEXT`, a `COARSE` value and a test in the `state machine` group of `tests/hold.spec.ts`.
- **Demo state:** timed states use `useTimed` (`demo/machines.ts`); the playground's settings go through `normalize()`, which mirrors the type-level pairing rules.
- **Feedback drawing** stays in the host's `::after` (or an overlay for replaced elements); never insert nodes into the user's component.
