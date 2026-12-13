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
| `node scripts/render-assets.mjs` | Re-render `demo/public/og.png`, `apple-touch-icon.png` and the README logo (`logo-light.png`, `logo-dark.png`) after changing `scripts/og.html`, `favicon.svg` or the navbar wordmark |

Done means: `typecheck`, `build`, `size` and `test` pass. Run `test:matrix` when touching drawing, completion or cancel code.

## Layout

- `src/core/machine.ts`: the press lifecycle as an explicit state machine (`NEXT` table). **Read this first.**
- `src/core/hold.ts`: the engine. One capture listener on `window` blocks input on registered elements and replays it on completion. State transitions go through `to()` (`Gesture.state` is `readonly`).
- `src/core/plugin.ts`: the `Feedback` and `DoneEffect` interfaces, the name registry and helpers (`overlay`, `backdrop`).
- `src/core/types.ts`: options. Pairing rules live in the `FeedbackOptions` and `TriggerOptions` unions.
- `src/extras/`: optional styles and effects (`underline`, `glow`, `text`, `check`, `tick`), kept out of the core for size.
- `tailwind.css` (package root, exported as `holdin/tailwind.css`): the `hold-*` color utility for apps on Tailwind v4. Tailwind is a dev dependency only, for `tests/tailwind.spec.ts`, which compiles it the way an app would.
- `src/react`, `vue`, `svelte`, `solid`, `auto`, `element`: thin adapters; `src/shared/attrs.ts` parses HTML attributes.
- `demo/`: landing page (`main.tsx`), playground, headless gallery, and test fixtures (`fixture.html`, `frameworks.html`, `matrix.html`; dev server only, never built). Site metadata needing the public URL comes from `package.json` `homepage` (see `siteMeta()` in `demo/vite.config.ts`); `demo/llms.txt` is the source of `/llms.txt`.

## Rules

- **Size:** the core is budgeted (see `size-limit` in `package.json`). New optional features go in `src/extras/` as plugins, not in the core.
- **Pairings:** when adding an option that only works with some others, encode it in the unions in `types.ts`, add `@ts-expect-error` cases to `tests/types.ts`, and extend `tests/matrix.spec.ts`.
- **State:** a new phase means a new state in `machine.ts` with its moves in `NEXT`, a `COARSE` value and a test in the `state machine` group of `tests/hold.spec.ts`.
- **Demo state:** timed states use `useTimed` (`demo/machines.ts`); the playground's settings go through `normalize()`, which mirrors the type-level pairing rules.
- **Feedback drawing** stays in the host's `::after` (or an overlay for replaced elements); never insert nodes into the user's component.

## Shipping

- **Name:** the package, brand and repo are `holdin` (renamed from `holdit`: npm rejected that as too similar to `hold-it`). The local folder may still be called `holdit`.
- **Releases** come only from version tags. Bump with `npm version patch|minor|major` (it edits `package.json`, commits and tags `vX.Y.Z`), then `git push --follow-tags`. The tag runs `.github/workflows/release.yml`: it checks the tag matches `package.json`, runs the tests, publishes to npm through trusted publishing (no token, with provenance; `scripts/npm-readme.mjs` first swaps the README logo's `<picture>` for its light `<img>`, since npm drops `<picture>` and its link) and creates the GitHub release with generated notes. Never run `npm publish` by hand, never move or reuse a tag, and never publish a version that is already on npm. Pick the bump by semver: `patch` for fixes, `minor` for new options or features, `major` for breaking changes (0.x: breaking changes go in `minor`).
- **Site:** every push to `main` deploys the landing page to https://holdin.molina.digital (Vercel project `holdit`, config in `vercel.json`); holdit.molina.digital redirects there. URL-based metadata comes from `package.json` `homepage`.
- **CI** (`.github/workflows/ci.yml`) runs `check` (typecheck, build, size, test) and `matrix` (split across eight runners with `--shard`) on every push and pull request. Playwright retries failures twice on CI only; a test that needs retries locally is broken, not flaky.

