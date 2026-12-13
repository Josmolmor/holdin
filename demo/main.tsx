import {
  StrictMode,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";
import { createRoot } from "react-dom/client";
import { Hold } from "holdin/react";
import { Code, Segmented } from "./ui";
import { CheckIcon, CopyIcon } from "./icons";
import { useTimed } from "./machines";
import { Headless } from "./Headless";
import { Playground } from "./Playground";
import { name, repository, version } from "../package.json";
import "./styles.css";
import "./playground.css";

// From package.json at build time, so a release updates them.
const NPM_URL = `https://www.npmjs.com/package/${name}/v/${version}`;
const GITHUB_URL = repository.url.replace(/^git\+/, "").replace(/\.git$/, "");

const MANAGERS = {
  npm: "npm i holdin",
  pnpm: "pnpm add holdin",
  yarn: "yarn add holdin",
  bun: "bun add holdin",
};
type Manager = keyof typeof MANAGERS;

/**
 * The hero's interactive element is the install command, in your package
 * manager. The copy button is the library's pitch, demonstrated: hold it, a
 * ring traces round it, then it copies. idle ──hold completes──▶ copied ──1.6 s──▶ idle.
 */
function Install() {
  const [pm, setPm] = useState<Manager>("npm");
  const [state, copied] = useTimed("idle", "copied", 1600);
  return (
    <div
      className="hero-install rise"
      id="install"
      style={{ animationDelay: "120ms" }}
    >
      <div className="v-pm">
        <div className="pm-box" data-state={state}>
          <div className="pm-tabs" role="tablist" aria-label="Package manager">
            {(Object.keys(MANAGERS) as Manager[]).map((m) => (
              <button
                key={m}
                type="button"
                role="tab"
                aria-selected={m === pm}
                onClick={() => setPm(m)}
              >
                {m}
              </button>
            ))}
          </div>
          <div className="pm-row">
            <code>{MANAGERS[pm]}</code>
            <Hold
              feedback="ring"
              duration={700}
              replay={false}
              label="Press and hold to copy"
              onComplete={() => {
                navigator.clipboard?.writeText(MANAGERS[pm]);
                copied();
              }}
            >
              <button
                type="button"
                className="pm-copy"
                aria-label={
                  state === "copied" ? "Copied" : `Copy ${MANAGERS[pm]}`
                }
              >
                <CopyIcon className="copy-icon copy-idle" />
                <CheckIcon className="copy-icon copy-done" />
              </button>
            </Hold>
          </div>
        </div>
        <p className="hint" role="status">
          {state === "copied"
            ? "Copied to your clipboard"
            : "Hold the copy button to copy. Space or Enter work too."}
        </p>
      </div>
    </div>
  );
}

function Hero() {
  return (
    <header className="hero">
      <nav className="topbar">
        <a className="brand" href="#">
          holdin
        </a>
        <span className="topbar-links">
          <a href="#install">Install</a>
          <a href="#playground">Playground</a>
          <a href={GITHUB_URL} target="_blank">GitHub</a>
          <a className="topbar-version" href={NPM_URL} target="_blank" aria-label={`${name} ${version} on npm`}>
            v{version}
          </a>
        </span>
      </nav>

      <h1 className="rise" style={{ animationDelay: "0ms" }}>
        Hold to interact,
        <br />
        for any element.
      </h1>
      <p className="lede rise" style={{ animationDelay: "60ms" }}>
        Wrap a button, link, menu trigger or form control, and it waits for a
        press-and-hold instead of a click. The progress feedback fits the
        element on its own.{" "}
        <strong style={{ color: "var(--fg)" }}>4.4&nbsp;kB</strong>,
        no&nbsp;dependencies.
      </p>
      <Install />
    </header>
  );
}

const FRAMEWORKS = ["React", "Vue", "Svelte", "Solid", "HTML", "JS"] as const;
type Framework = (typeof FRAMEWORKS)[number];

/**
 * Each tab is a complete file: paste it and it works. No options on purpose:
 * the defaults are good, and the playground below shows what each one does.
 */
const USAGE: Record<Framework, { code: string; note: ReactNode }> = {
  React: {
    code: `'use client' // Next.js App Router only

import { Hold } from 'holdin/react'

export function DeleteProject() {
  return (
    <Hold>
      <button onClick={() => alert('Project deleted')}>
        Delete project
      </button>
    </Hold>
  )
}`,
    note: (
      <>
        React 18+. Wrap any element whose component passes its <code>ref</code>{" "}
        on: native elements and most UI libraries do. In Next.js&rsquo;s App
        Router, keep <code>&apos;use client&apos;</code>: the button has a click
        handler.
      </>
    ),
  },
  Vue: {
    code: `<script setup>
import { vHold } from 'holdin/vue'

const deleteProject = () => alert('Project deleted')
</script>

<template>
  <button v-hold @click="deleteProject">Delete project</button>
</template>`,
    note: (
      <>
        Vue 3.3+. Importing <code>vHold</code> in{" "}
        <code>&lt;script setup&gt;</code> makes <code>v-hold</code> available;
        elsewhere, register it with{" "}
        <code>app.directive(&apos;hold&apos;, vHold)</code>.
      </>
    ),
  },
  Svelte: {
    code: `<script>
  import { hold } from 'holdin/svelte'

  const deleteProject = () => alert('Project deleted')
</script>

<button use:hold onclick={deleteProject}>Delete project</button>`,
    note: (
      <>
        Svelte 5. On Svelte 4, write <code>on:click</code> instead of{" "}
        <code>onclick</code>; <code>use:hold</code> is the same.
      </>
    ),
  },
  Solid: {
    code: `import { hold } from 'holdin/solid'

export function DeleteProject() {
  return (
    <button ref={hold()} onClick={() => alert('Project deleted')}>
      Delete project
    </button>
  )
}`,
    note: (
      <>
        Solid 2 (ref directives). Pass an accessor to keep options reactive:{" "}
        <code>{"hold(() => ({ duration: duration() }))"}</code>.
      </>
    ),
  },
  HTML: {
    code: `<button data-holdin onclick="alert('Project deleted')">
  Delete project
</button>

<script type="module">
  import { auto } from 'https://esm.sh/holdin/auto'
  auto() // also picks up elements added later
</script>`,
    note: (
      <>
        No build step: loads from a CDN. Set options as attributes, like{" "}
        <code>data-holdin-duration=&quot;1000&quot;</code>. Prefer a wrapper?{" "}
        <code>&lt;hold-in&gt;</code> from <code>holdin/element</code>.
      </>
    ),
  },
  JS: {
    code: `import { hold } from 'holdin'

const button = document.querySelector('#delete')
button.addEventListener('click', () => alert('Project deleted'))

hold(button) // returns { update, destroy, state }`,
    note: (
      <>
        Any framework, any bundler. Your click handler stays as it is: holdin
        only delays it until the hold completes.
      </>
    ),
  },
};

function Usage() {
  const [framework, setFramework] = useState<Framework>("React");
  const { code, note } = USAGE[framework];
  return (
    <section className="usage" aria-label="Usage">
      <Segmented
        label="Framework"
        hideLabel
        value={framework}
        options={FRAMEWORKS}
        onChange={setFramework}
      />
      <Code animate>{code}</Code>
      <p className="usage-note">{note}</p>
      <p className="usage-next">
        That&rsquo;s the whole setup. To change how it looks or behaves, tune it
        in the <a href="#playground">playground</a> and copy the code it writes.
      </p>
    </section>
  );
}

/** The questions people hit first, answered where they'll look. Native <details>: no script, keyboard-ready. */
const TROUBLES: [string, ReactNode][] = [
  [
    "Nothing happens when I hold",
    <>
      In React, the wrapped component must pass its <code>ref</code> on to a DOM
      element; holdin warns in the console when it can&rsquo;t attach. In React
      18, wrap the component in <code>forwardRef</code>. Also check the element
      isn&rsquo;t <code>disabled</code> or <code>aria-disabled</code>, and that
      it isn&rsquo;t inside another held element.
    </>,
  ],
  [
    "My menu still opens on a plain click",
    <>
      Wrap the element that opens it, not the menu itself. With Radix:{" "}
      <code>
        {
          "<Hold><DropdownMenu.Trigger asChild><button/></DropdownMenu.Trigger></Hold>"
        }
      </code>
      .
    </>,
  ],
  [
    "Next.js says event handlers can’t be passed",
    <>
      The file that renders the button needs <code>&apos;use client&apos;</code>{" "}
      at the top, because the button has a click handler. That&rsquo;s
      React&rsquo;s rule, not holdin&rsquo;s.
    </>,
  ],
  [
    "A second hold starts while my success state shows",
    <>
      Mark the element unavailable until it resets:{" "}
      <code>aria-disabled=&quot;true&quot;</code> keeps keyboard focus,{" "}
      <code>disabled</code> drops it. holdin starts no hold on either. With{" "}
      <code>aria-disabled</code>, also ignore clicks in your handler, as for any{" "}
      <code>aria-disabled</code> control.
    </>,
  ],
  [
    "TypeScript rejects my options",
    <>
      Some options only work together: <code>repeat</code> needs{" "}
      <code>trigger: &apos;complete&apos;</code>, and <code>glow</code> takes no{" "}
      <code>from</code>. The error names the pair. If you build options from
      runtime state, cast once: <code>options as HoldOptions</code>.
    </>,
  ],
  [
    "A screen reader click goes straight through",
    <>
      That&rsquo;s deliberate: assistive technology can&rsquo;t press and hold,
      so its clicks pass through. Turn it off with{" "}
      <code>allowAssistiveClick: false</code> if the action must always be held.
    </>,
  ],
  [
    'I set feedback="glow" in HTML and get a plain fill',
    <>
      Extra styles are separate imports. Register them once:{" "}
      <code>
        {
          "import { register } from 'holdin'; import { glow } from 'holdin/extras'; register(glow)"
        }
      </code>
      .
    </>,
  ],
];

function Troubleshooting() {
  return (
    <section className="trouble" aria-labelledby="trouble-title">
      <h2 id="trouble-title">Troubleshooting</h2>
      {TROUBLES.map(([q, a]) => (
        <details key={q}>
          <summary>{q}</summary>
          <p>{a}</p>
        </details>
      ))}
    </section>
  );
}

const FACTS: [string, ReactNode][] = [
  [
    "Every framework",
    <>
      Adapters for React, Vue, Svelte and Solid, plus plain HTML attributes and
      a <code>&lt;hold-in&gt;</code> web component.
    </>,
  ],
  [
    "Works with any component",
    "One capture listener sees input before React or the component does, then replays it on completion.",
  ],
  [
    "Adapts on its own",
    "The feedback uses the element's text color and shape, and follows transforms, scrolling and layout.",
  ],
  [
    "Small and fast",
    "4.4 kB brotli, no dependencies. The timer is a Web Animation, so no JavaScript runs per frame.",
  ],
  [
    "Your colors",
    <>
      Any CSS color or variable, so themes and dark mode follow. On Tailwind v4,
      a class: <code>hold-primary</code>.
    </>,
  ],
  [
    "Headless if you want",
    <>
      <code>feedback="none"</code> draws nothing: style{" "}
      <code>[data-hold]</code> and <code>--hold-p</code> (0 to 1) your way.
    </>,
  ],
  [
    "Accessible",
    <>
      Keyboard holds, an <code>aria-description</code> hint, labels that start
      the hold, and assistive clicks pass through.
    </>,
  ],
  [
    "Made for touch",
    "No long-press menus, callouts or text selection mid-hold. Haptics and a sound on completion, if you want them.",
  ],
  [
    "Typed pairings",
    <>
      TypeScript rejects options that don't go together, like an{" "}
      <code>offset</code> on a fill.
    </>,
  ],
];

/**
 * The reasons, as one row of pills. The detail sits in a card that slides
 * under whichever pill is pointed at, focused or tapped, kept inside the
 * section, with a caret on the pill's center.
 */
function Facts() {
  const [active, setActive] = useState(0);
  const [pos, setPos] = useState<{
    x: number;
    y: number;
    caret: number;
  } | null>(null);
  const [ready, setReady] = useState(false);
  const section = useRef<HTMLElement>(null);
  const row = useRef<HTMLDivElement>(null);
  const card = useRef<HTMLDivElement>(null);
  const pills = useRef<(HTMLButtonElement | null)[]>([]);
  const detail = useId();

  useLayoutEffect(() => {
    const place = () => {
      const s = section.current!.getBoundingClientRect();
      const b = pills.current[active]!.getBoundingClientRect();
      const w = card.current!.offsetWidth;
      const center = b.left + b.width / 2 - s.left;
      const x = Math.min(Math.max(center - w / 2, 0), s.width - w);
      // Below the whole row: on a phone the pills wrap, and the card must not cover a line of them.
      setPos({
        x,
        y: row.current!.getBoundingClientRect().bottom - s.top + 10,
        caret: center - x,
      });
    };
    place();
    const ro = new ResizeObserver(place);
    ro.observe(section.current!);
    return () => ro.disconnect();
  }, [active]);

  // Slide only after the first placement, so the card doesn't fly in from the corner.
  useEffect(() => {
    if (pos && !ready) requestAnimationFrame(() => setReady(true));
  }, [pos, ready]);

  return (
    <section className="facts" aria-labelledby="facts-title" ref={section}>
      <h2 id="facts-title" className="sr-only">
        Why holdin
      </h2>
      <div className="facts-row" ref={row}>
        {FACTS.map(([title], i) => (
          <button
            key={title}
            ref={(el) => {
              pills.current[i] = el;
            }}
            type="button"
            aria-pressed={i === active}
            aria-describedby={i === active ? detail : undefined}
            onClick={() => setActive(i)}
            onMouseEnter={() => setActive(i)}
            onFocus={() => setActive(i)}
          >
            <svg viewBox="0 0 16 16" aria-hidden>
              <path d="M3.5 8.5l3 3 6-7" />
            </svg>
            {title}
          </button>
        ))}
      </div>
      <div
        ref={card}
        id={detail}
        className="facts-card"
        data-placed={pos ? "" : undefined}
        data-ready={ready ? "" : undefined}
        style={
          {
            "--x": `${pos?.x ?? 0}px`,
            "--y": `${pos?.y ?? 0}px`,
            "--caret": `${pos?.caret ?? 0}px`,
          } as CSSProperties
        }
      >
        <p key={active}>{FACTS[active]![1]}</p>
      </div>
    </section>
  );
}

function App() {
  return (
    <main>
      <div className="landing">
        <Hero />
        <Facts />
        <Usage />
      </div>

      <section id="playground" aria-labelledby="playground-title">
        <div className="section-head">
          <h2 id="playground-title">Playground</h2>
          <p>
            Pick a component, tune the options, and watch the lifecycle events.
            The code updates as you go.
          </p>
        </div>
        <Playground />
      </section>

      <Headless />

      <div className="landing">
        <Troubleshooting />
        <footer>
          <span>MIT licensed · v{version}</span>
          <span className="footer-links">
            <a href={NPM_URL} target="_blank">npm</a>
            <a href={GITHUB_URL} target="_blank">GitHub</a>
            <a href="https://molina.digital" target="_blank">molina.digital</a>
          </span>
        </footer>
      </div>
    </main>
  );
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
