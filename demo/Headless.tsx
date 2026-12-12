import { useState, type ReactNode } from 'react'
import { useTimed } from './machines'
import { Hold } from 'holdin/react'
import { Code } from './ui'
import './headless.css'

/**
 * Headless examples: `feedback="none"` draws nothing, and each card styles the
 * hold itself from `[data-hold]` and `--hold-p` (0 → 1, set on the element).
 */
export function Headless() {
  return (
    <section className="hl" aria-labelledby="headless-title">
      <div className="section-head">
        <h2 id="headless-title">Bring your own visuals</h2>
        <p>
          With <code>feedback="none"</code> nothing is drawn. Style <code>[data-hold]</code> and the{' '}
          <code>--hold-p</code> variable (0 to 1) however your design needs.
        </p>
      </div>
      <div className="hl-grid">
        <Bar />
        <Ring />
        <Reveal />
        <Squeeze />
        <Heart />
        <Countdown />
      </div>
    </section>
  )
}

/**
 * One example on one surface: title and approach, the live demo, then the
 * complete snippet (markup and CSS) flush below, filling the rest of the card.
 */
function Card({ title, kind = 'CSS', code, children }: { title: string; kind?: string; code: string; children: ReactNode }) {
  return (
    <article className="hl-card">
      <header className="hl-head">
        <h3>{title}</h3>
        <span className="hl-kind">{kind}</span>
      </header>
      <div className="hl-stage">
        {children}
      </div>
      <Code>{code}</Code>
    </article>
  )
}

/**
 * idle ──hold completes──▶ done ──1.5 s──▶ idle. The timer is owned and cleared
 * by useTimed, so unmounting mid-way leaves nothing running (the old setTimeout
 * kept going and set state on an unmounted component).
 */
function useDone(): [boolean, () => void] {
  const [state, fire] = useTimed('idle', 'done', 1500)
  return [state === 'done', fire]
}

function Bar() {
  const [done, finish] = useDone()
  return (
    <Card
      title="Progress bar"
      code={`<Hold
  feedback="none"
  duration={1200}
  onComplete={pay}
>
  <button className="pay">
    <span className="bar" /> Hold to pay $240.00
  </button>
</Hold>

.pay { position: relative; overflow: hidden; }
.pay .bar {
  position: absolute;
  inset: 0;
  background: green;
  transform: scaleX(var(--hold-p));
  transform-origin: left;
}`}
    >
      <Hold feedback="none" duration={1200} replay={false} onComplete={finish}>
        <button type="button" className="hl-pay" data-confirmed={done || undefined} aria-disabled={done || undefined}>
          <span className="bar" aria-hidden />
          <span className="label">{done ? 'Payment sent' : 'Hold to pay $240.00'}</span>
        </button>
      </Hold>
    </Card>
  )
}

function Ring() {
  const [on, setOn] = useState(false)
  return (
    <Card
      title="Ring around an icon"
      code={`<Hold feedback="none">
  <button className="mic" aria-label="Record">
    <svg viewBox="0 0 64 64">
      <circle cx="32" cy="32" r="29" pathLength="1" />
    </svg>
  </button>
</Hold>

.mic circle {
  fill: none;
  stroke: red;
  stroke-dasharray: 1;
  stroke-dashoffset: calc(1 - var(--hold-p));
}`}
    >
      <Hold feedback="none" duration={900}>
        <button
          type="button"
          className="hl-mic"
          aria-label={on ? 'Stop recording' : 'Start recording'}
          aria-pressed={on}
          onClick={() => setOn((v) => !v)}
        >
          <svg viewBox="0 0 64 64" aria-hidden>
            <circle cx="32" cy="32" r="29" pathLength="1" />
          </svg>
          <span className="dot" />
        </button>
      </Hold>
    </Card>
  )
}

function Reveal() {
  const [done, finish] = useDone()
  return (
    <Card
      title="Text that fills in"
      code={`<Hold feedback="none" onComplete={unlock}>
  <button className="reveal">
    <span>Hold to unlock</span>
  </button>
</Hold>

.reveal span {
  background: linear-gradient(90deg,
    black calc(var(--hold-p) * 100%), gray 0);
  background-clip: text;
  color: transparent;
}`}
    >
      <Hold feedback="none" duration={1100} replay={false} onComplete={finish}>
        <button type="button" className="hl-reveal" data-confirmed={done || undefined} aria-disabled={done || undefined}>
          <span>{done ? 'Unlocked' : 'Hold to unlock'}</span>
        </button>
      </Hold>
    </Card>
  )
}

function Squeeze() {
  const [done, finish] = useDone()
  return (
    <Card
      title="Squeeze and glow"
      code={`<Hold feedback="none" onComplete={deleteAccount}>
  <button className="danger">Delete account</button>
</Hold>

.danger[data-hold='holding'] {
  scale: calc(1 - var(--hold-p) * 0.05);
  box-shadow: 0 0 0 calc(var(--hold-p) * 8px)
    rgb(220 38 38 / 0.35);
}`}
    >
      <Hold feedback="none" duration={1000} replay={false} onComplete={finish}>
        <button type="button" className="hl-squeeze" aria-disabled={done || undefined}>
          {done ? 'Account deleted' : 'Delete account'}
        </button>
      </Hold>
    </Card>
  )
}

function Heart() {
  const [liked, setLiked] = useState(false)
  return (
    <Card
      title="Icon that fills up, and drains"
      code={`<Hold feedback="none">
  <button
    className="heart"
    data-liked={liked || undefined}
    onClick={() => setLiked(!liked)}
  >
    <svg><path className="full" d="…" /></svg>
  </button>
</Hold>

/* Fills from the bottom to like… */
.heart .full {
  clip-path: inset(
    calc((1 - var(--hold-p)) * 100%) 0 0 0
  );
}
/* …and drains from the top to unlike. */
.heart[data-liked] .full {
  clip-path: inset(calc(var(--hold-p) * 100%) 0 0 0);
}`}
    >
      <Hold feedback="none" duration={800}>
        <button
          type="button"
          className="hl-heart"
          data-liked={liked || undefined}
          aria-label={liked ? 'Unlike' : 'Like'}
          aria-pressed={liked}
          onClick={() => setLiked((v) => !v)}
        >
          <svg viewBox="0 0 24 24" aria-hidden>
            <path className="outline" d={HEART} />
            <path className="full" d={HEART} />
          </svg>
        </button>
      </Hold>
    </Card>
  )
}

const HEART =
  'M12 20.5s-7.5-4.4-7.5-10.2A4.3 4.3 0 0 1 12 7.6a4.3 4.3 0 0 1 7.5 2.7c0 5.8-7.5 10.2-7.5 10.2Z'

function Countdown() {
  const [left, setLeft] = useState<number | null>(null)
  const [done, finish] = useDone()
  const label = done ? 'Launched' : left == null ? 'Hold to launch' : `Launching in ${left}…`
  return (
    <Card
      title="Countdown"
      kind="onProgress"
      code={`const [left, setLeft] = useState(null)

<Hold
  feedback="none"
  duration={1500}
  onProgress={(p) =>
    setLeft(p < 1 ? Math.ceil((1 - p) * 3) : null)
  }
  onComplete={launch}
>
  <button>
    {left ? \`Launching in \${left}…\` : 'Hold to launch'}
  </button>
</Hold>`}
    >
      <Hold
        feedback="none"
        duration={1500}
        replay={false}
        onProgress={(p) => setLeft(p > 0 && p < 1 ? Math.ceil((1 - p) * 3) : null)}
        onComplete={finish}
      >
        <button type="button" className="hl-launch" aria-disabled={done || undefined}>
          <span className="num">{label}</span>
        </button>
      </Hold>
    </Card>
  )
}
