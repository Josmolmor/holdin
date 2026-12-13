import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import { useId, useReducer, useRef, useState, type CSSProperties } from "react";
import { Hold } from "holdin/react";
import { check, glow, text, tick, underline } from "holdin/extras";
import type { HoldOptions, HoldState } from "holdin";
import {
  BezierEditor,
  bezierCss,
  Button,
  Code,
  DirectionPad,
  Segmented,
  Tiles,
  Toggle,
  type Bezier,
  type PadValue,
} from "./ui";
import "./playground.css";

const TARGETS = [
  "Button",
  "Dropdown",
  "Switch",
  "Icon button",
  "Link",
  "Card",
  "Checkbox",
] as const;
type Target = (typeof TARGETS)[number];

const FEEDBACKS = [
  "fill",
  "ring",
  "border",
  "underline",
  "glow",
  "text",
  "none",
] as const;
type FeedbackName = (typeof FEEDBACKS)[number];
/** Styles that live in holdin/extras: imported objects, not names. */
const EXTRAS = { underline, glow, text } as const;
const IMPORTS: Partial<Record<FeedbackName, string>> = {
  underline: "underline",
  glow: "glow",
  text: "text",
};

/** The directions each feedback supports, and its default: the same rules the library's types enforce. */
const SIDES: Record<
  FeedbackName,
  { allowed: readonly PadValue[]; initial?: PadValue }
> = {
  fill: {
    allowed: ["top", "left", "pointer", "right", "bottom"],
    initial: "left",
  },
  text: {
    allowed: ["top", "left", "pointer", "right", "bottom"],
    initial: "left",
  },
  ring: { allowed: ["top", "left", "right", "bottom"], initial: "top" },
  border: { allowed: ["top", "left", "right", "bottom"], initial: "top" },
  underline: { allowed: ["left", "right"], initial: "left" },
  glow: { allowed: [] },
  none: { allowed: [] },
};

/** Feedback drawn around the element, and its default gap: the styles that take `offset`. */
const OFFSETS: Partial<Record<FeedbackName, number>> = {
  ring: 4,
  underline: 3,
};

/** Steps keep a steady pace: a longer hold gets more, smaller steps (one per 250 ms, at least two). */
const stepsFor = (duration: number) => Math.max(2, Math.round(duration / 250));

const COLORS = [
  { name: "Auto: the element’s own color", value: undefined },
  { name: "Blue", value: "#2563eb" },
  { name: "Green", value: "#16a34a" },
  { name: "Amber", value: "#d97706" },
  { name: "Violet", value: "#7c3aed" },
  { name: "Pink", value: "#db2777" },
] as const;

/* ─────────────────────────────────────────────────────────
 * SETTINGS: an explicit, self-correcting state
 *
 * Every change goes through `settings()`, and `normalize()` keeps the result
 * a pairing the library accepts: a direction the feedback supports, no flash
 * without something drawn, no repeat in release mode. Invalid combinations
 * can't be represented, so the panel never shows one.
 * ───────────────────────────────────────────────────────── */

interface Settings {
  feedback: FeedbackName;
  from: PadValue;
  /** The user picked a direction: keep it while it applies, instead of following each style's default. */
  fromPicked: boolean;
  curve: "linear" | "steps" | "custom";
  /** The custom curve, kept while another is picked so switching back restores it. */
  bezier: Bezier;
  trigger: "complete" | "release";
  done: "fade" | "flash" | "check";
  cancel: "rewind" | "snap";
  duration: number;
  /** Gap for ring and underline; undefined keeps the style's default. */
  offset?: number;
  color?: string;
  /** The custom swatch is picked: customColor applies instead of color. */
  colorCustom: boolean;
  /** Any CSS color, kept while a preset is picked. */
  customColor: string;
  repeat: boolean;
  sound: "off" | "tick" | "file";
  /** The file for sound: "file"; kept while another is picked. */
  soundUrl: string;
  /** Set when the file was picked from the visitor's computer (soundUrl is then a blob: URL). */
  soundName?: string;
  disabled: boolean;
}

/** One line under each Behavior control: what the selected option does. */
const NOTES = {
  trigger: {
    complete: "Acts the moment the hold fills.",
    release: "Fills, then acts when you let go.",
  },
  done: {
    fade: "The feedback fades out.",
    flash: "A quick flash of the color, then it fades.",
    check: "A check mark, then it fades.",
  },
  cancel: {
    rewind: "Drains back. Press again to pick it up.",
    snap: "Clears at once.",
  },
  sound: {
    off: undefined,
    tick: "A short click, no file to load.",
    file: undefined,
  },
} as const;

/** A short chime served with the site, to try a sound file without hosting one. */
const SOUND_FILE = "/sounds/done.wav";

const INITIAL: Settings = {
  feedback: "fill",
  from: "left",
  fromPicked: false,
  curve: "linear",
  bezier: [0.4, 0, 0.2, 1],
  trigger: "complete",
  done: "fade",
  cancel: "rewind",
  duration: 1000,
  color: undefined,
  colorCustom: false,
  customColor: "var(--accent)",
  repeat: false,
  sound: "off",
  soundUrl: SOUND_FILE,
  disabled: false,
};

function normalize(s: Settings): Settings {
  const { allowed, initial } = SIDES[s.feedback];
  const from =
    allowed.length && (!s.fromPicked || !allowed.includes(s.from))
      ? initial!
      : s.from;
  return {
    ...s,
    from,
    done: s.feedback === "none" && s.done === "flash" ? "fade" : s.done,
    repeat: s.trigger === "release" ? false : s.repeat,
    offset: s.feedback in OFFSETS ? s.offset : undefined,
  };
}

/** The color in effect: a preset, or the custom value (empty means the element's own). */
const colorOf = (s: Settings) =>
  s.colorCustom ? s.customColor.trim() || undefined : s.color;

type Change = Partial<Settings> | "reset";
const settings = (s: Settings, change: Change): Settings =>
  change === "reset" ? INITIAL : normalize({ ...s, ...change });

/** The library options for these settings. Built from runtime state, so cast once here. */
function toOptions(s: Settings): HoldOptions {
  return {
    disabled: s.disabled,
    feedback: EXTRAS[s.feedback as keyof typeof EXTRAS] ?? s.feedback,
    from: SIDES[s.feedback].allowed.length ? s.from : undefined,
    easing: s.curve === "custom" ? bezierCss(s.bezier) : undefined,
    steps: s.curve === "steps" ? stepsFor(s.duration) : undefined,
    trigger: s.trigger,
    done: s.done === "check" ? check : s.done,
    cancel: s.cancel,
    duration: s.duration,
    offset: s.offset,
    color: colorOf(s),
    repeat: s.repeat,
    sound:
      s.sound === "tick"
        ? tick
        : s.sound === "file"
        ? s.soundUrl || undefined
        : undefined,
  } as HoldOptions;
}

const SNIPPETS: Record<Target, string> = {
  Button:
    '<Button variant="destructive" onClick={remove}>Delete project</Button>',
  Dropdown:
    "<DropdownMenu.Trigger asChild>\n    <Button>Options</Button>\n  </DropdownMenu.Trigger>",
  Switch: "<Switch checked={armed} onCheckedChange={setArmed} />",
  "Icon button": '<IconButton aria-label="Shut down" onClick={shutDown} />',
  Link: '<a href="/logout">Sign out everywhere</a>',
  Card: "<ConversationCard onClick={archive} />",
  Checkbox: '<label><input type="checkbox" /> Delete files permanently</label>',
};

function codeFor(target: Target, s: Settings) {
  const props = [
    s.disabled && "disabled",
    s.duration !== 800 && `duration={${s.duration}}`,
    s.feedback !== "fill" &&
      (IMPORTS[s.feedback]
        ? `feedback={${s.feedback}}`
        : `feedback="${s.feedback}"`),
    SIDES[s.feedback].initial &&
      s.from !== SIDES[s.feedback].initial &&
      `from="${s.from}"`,
    s.offset != null &&
      s.offset !== OFFSETS[s.feedback] &&
      `offset={${s.offset}}`,
    s.curve === "custom" && `easing="${bezierCss(s.bezier)}"`,
    s.curve === "steps" && `steps={${stepsFor(s.duration)}}`,
    s.trigger !== "complete" && `trigger="${s.trigger}"`,
    s.repeat && "repeat",
    s.done === "flash" && 'done="flash"',
    s.done === "check" && "done={check}",
    s.cancel !== "rewind" && `cancel="${s.cancel}"`,
    s.sound === "tick" && "sound={tick}",
    s.sound === "file" &&
      s.soundUrl &&
      `sound="${s.soundName ? `/sounds/${s.soundName}` : s.soundUrl}"`,
    colorOf(s) && `color="${colorOf(s)}"`,
  ].filter(Boolean);
  const extras = [
    IMPORTS[s.feedback],
    s.done === "check" && "check",
    s.sound === "tick" && "tick",
  ].filter(Boolean);
  return `import { Hold } from 'holdin/react'
${extras.length ? `import { ${extras.join(", ")} } from 'holdin/extras'\n` : ""}
<Hold${props.length ? " " + props.join(" ") : ""}>
  ${SNIPPETS[target]}
</Hold>`;
}

/* ─────────────────────────────────────────────────────────
 * TIMELINE: the hold's own state machine, as it runs
 *
 * `onState` reports every move (pressing → holding → finishing → idle…),
 * timed from the press. Component actions (a click, a menu opening) appear
 * in the same line.
 * ───────────────────────────────────────────────────────── */

interface Step {
  id: number;
  label: string;
  kind: HoldState | "action";
  at: number;
}

export function Playground() {
  const [target, setTarget] = useState<Target>("Button");
  const [s, change] = useReducer(settings, INITIAL);
  const [steps, setSteps] = useState<Step[]>([]);
  const pressedAt = useRef(0);
  const nextId = useRef(0);
  const meter = useRef<HTMLSpanElement>(null);
  const swatchName = useId();
  // Empty falls back to the element's own color, so it counts as valid.
  const customValid =
    !s.customColor.trim() || CSS.supports("color", s.customColor);

  const log = (kind: Step["kind"], label: string) => {
    if (kind === "pressing") pressedAt.current = performance.now();
    const at = pressedAt.current
      ? Math.round(performance.now() - pressedAt.current)
      : 0;
    setSteps((list) =>
      [
        ...(kind === "pressing" ? [] : list),
        { id: nextId.current++, label, kind, at },
      ].slice(-8)
    );
  };

  const opts = {
    ...toOptions(s),
    onState: (state: HoldState) => log(state, state),
    onRepeat: (n: number) => log("action", `repeat #${n}`),
    // Written straight to the DOM: no re-render per frame.
    onProgress: (p: number) =>
      meter.current && (meter.current.style.transform = `scaleX(${p})`),
  } as HoldOptions;
  const action = (label: string) => {
    // With the hold disabled there's no press to time it from.
    if (s.disabled)
      setSteps([{ id: nextId.current++, label, kind: "action", at: 0 }]);
    else log("action", label);
  };

  return (
    <div className="pg">
      <div className="pg-body">
        <nav className="pg-targets" aria-label="Component">
          <div
            className="pg-targets-list"
            style={{ "--i": TARGETS.indexOf(target) } as CSSProperties}
          >
            <span className="pg-targets-thumb" aria-hidden />
            {TARGETS.map((t) => (
              <button
                key={t}
                type="button"
                aria-pressed={t === target}
                onClick={() => (setTarget(t), setSteps([]))}
              >
                {t}
              </button>
            ))}
          </div>
        </nav>

        <div className="pg-center">
          <div className="pg-stage">
            <div className="pg-stage-inner" key={target}>
              <Demo target={target} opts={opts} onAction={action} />
            </div>
            <div className="pg-progress" aria-hidden>
              <span ref={meter} />
            </div>
          </div>
          <ol
            className="pg-timeline"
            aria-label="Hold timeline"
            aria-live="polite"
          >
            {steps.length === 0 && (
              <>
                <li className="pg-timeline-empty">Hold the component:</li>
                {(s.trigger === "release"
                  ? ["pressing", "holding", "armed", "passing", "idle"]
                  : ["pressing", "holding", "finishing", "idle"]
                ).map((state) => (
                  <li key={state} className="pg-timeline-ghost" data-kind={state}>
                    {state}
                  </li>
                ))}
              </>
            )}
            {steps.map((step) => (
              <li key={step.id} data-kind={step.kind}>
                <span>{step.label}</span>
                <span className="num">{step.at} ms</span>
              </li>
            ))}
          </ol>
          <Code animate>{codeFor(target, s)}</Code>
        </div>

        <aside className="pg-panel" aria-label="Options">
          <div className="pg-panel-head">
            <h3>Options</h3>
            <button
              type="button"
              className="pg-reset"
              onClick={() => change("reset")}
              disabled={JSON.stringify(s) === JSON.stringify(INITIAL)}
            >
              Reset
            </button>
          </div>

          <section className="pg-group" aria-label="Look">
            <h4>Look</h4>
            <Tiles
              label="Feedback"
              value={s.feedback}
              options={FEEDBACKS}
              onChange={(feedback) => change({ feedback })}
              preview={(f) => <span className="mini" data-fx={f} />}
            />
            <DirectionPad
              label="Direction"
              value={s.from}
              allowed={SIDES[s.feedback].allowed}
              disabled={!SIDES[s.feedback].allowed.length}
              help={`${
                s.feedback === "glow" ? "Glow" : "Headless feedback"
              } has no direction.`}
              onChange={(from) => change({ from, fromPicked: true })}
            />
            {OFFSETS[s.feedback] == null ? (
              <p className="pg-field-na">
                <span className="field-label">Offset</span>
                <span className="field-help">Ring and underline only.</span>
              </p>
            ) : (
              <div className="pg-field">
                <label className="field-label" htmlFor="pg-offset">
                  Offset{" "}
                  <span className="num">
                    {s.offset ?? OFFSETS[s.feedback]} px
                  </span>
                </label>
                <input
                  id="pg-offset"
                  type="range"
                  min={-2}
                  max={12}
                  step={1}
                  value={s.offset ?? OFFSETS[s.feedback]}
                  onChange={(e) => change({ offset: +e.target.value })}
                />
              </div>
            )}
            <fieldset className="segmented-field">
              <legend className="field-label">Color</legend>
              <div className="pg-swatches">
                {COLORS.map((c) => (
                  <label key={c.name} className="swatch" title={c.name}>
                    <input
                      type="radio"
                      name={swatchName}
                      aria-label={c.name}
                      checked={!s.colorCustom && s.color === c.value}
                      onChange={() =>
                        change({ color: c.value, colorCustom: false })
                      }
                    />
                    {/* Auto isn't a color: it's the element's own, so it shows a mark, not a hue. */}
                    {c.value ? (
                      <span style={{ background: c.value }} />
                    ) : (
                      <span className="swatch-auto">A</span>
                    )}
                  </label>
                ))}
                <label className="swatch" title="Custom: any CSS color">
                  <input
                    type="radio"
                    name={swatchName}
                    aria-label="Custom: any CSS color"
                    checked={s.colorCustom}
                    onChange={() => change({ colorCustom: true })}
                  />
                  <span
                    className="swatch-custom"
                    style={
                      s.colorCustom && customValid
                        ? { background: s.customColor }
                        : undefined
                    }
                  />
                </label>
              </div>
              {s.colorCustom && (
                <div className="color-custom">
                  <label className="sr-only" htmlFor="pg-color">
                    Custom color
                  </label>
                  <input
                    id="pg-color"
                    className="bezier-input"
                    value={s.customColor}
                    spellCheck={false}
                    autoComplete="off"
                    aria-invalid={customValid ? undefined : true}
                    aria-describedby="pg-color-help"
                    onChange={(e) => change({ customColor: e.target.value })}
                  />
                  <p id="pg-color-help" className="field-help">
                    Any CSS color: #e11d48, oklch(0.63 0.24 17) or a
                    variable, like this page's var(--accent).
                  </p>
                </div>
              )}
            </fieldset>
          </section>

          <section className="pg-group" aria-label="Timing">
            <h4>Timing</h4>
            <div className="pg-field">
              <label className="field-label" htmlFor="pg-duration">
                Duration <span className="num">{s.duration} ms</span>
              </label>
              <input
                id="pg-duration"
                type="range"
                min={300}
                max={2500}
                step={100}
                value={s.duration}
                onChange={(e) => change({ duration: +e.target.value })}
              />
            </div>
            <Segmented
              label="Curve"
              value={s.curve}
              options={["linear", "steps", "custom"] as const}
              onChange={(curve) => change({ curve })}
            />
            {s.curve === "steps" && (
              <p className="field-help steps">
                {stepsFor(s.duration)} steps: one every 250&nbsp;ms, so a longer
                hold gets more of them.
              </p>
            )}
            {s.curve === "custom" && (
              <BezierEditor
                value={s.bezier}
                onChange={(bezier) => change({ bezier })}
              />
            )}
          </section>

          <section className="pg-group" aria-label="Behavior">
            <h4>Behavior</h4>
            <Segmented
              label="Trigger"
              value={s.trigger}
              options={["complete", "release"] as const}
              note={NOTES.trigger[s.trigger]}
              onChange={(trigger) => change({ trigger })}
            />
            <Segmented
              label="On completion"
              value={s.done}
              options={
                s.feedback === "none"
                  ? (["fade", "check"] as const)
                  : (["fade", "flash", "check"] as const)
              }
              note={NOTES.done[s.done]}
              onChange={(done) => change({ done })}
            />
            <Segmented
              label="On early release"
              value={s.cancel}
              options={["rewind", "snap"] as const}
              note={NOTES.cancel[s.cancel]}
              onChange={(cancel) => change({ cancel })}
            />
            <Segmented
              label="Sound"
              value={s.sound}
              options={["off", "tick", "file"] as const}
              note={NOTES.sound[s.sound]}
              onChange={(sound) => change({ sound })}
            />
            {s.sound === "file" && (
              <div className="sound-file">
                <label className="sr-only" htmlFor="pg-sound-url">
                  Sound file URL
                </label>
                <div className="sound-file-row">
                  <input
                    id="pg-sound-url"
                    className="bezier-input"
                    value={s.soundName ?? s.soundUrl}
                    placeholder="https://example.com/done.mp3"
                    spellCheck={false}
                    aria-describedby="pg-sound-help"
                    onChange={(e) =>
                      change({ soundUrl: e.target.value, soundName: undefined })
                    }
                  />
                  <label className="sound-file-pick">
                    Choose file
                    <input
                      type="file"
                      accept="audio/*"
                      className="sr-only"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        e.target.value = "";
                        if (!file) return;
                        if (s.soundName) URL.revokeObjectURL(s.soundUrl);
                        change({
                          soundUrl: URL.createObjectURL(file),
                          soundName: file.name,
                        });
                      }}
                    />
                  </label>
                </div>
                <p id="pg-sound-help" className="field-help">
                  {s.soundName
                    ? "Playing from your computer, on this page only. In your app, put the file on your site and use its path, as in the code."
                    : "An MP3, WAV, OGG or M4A file: a path on your site or a full https:// link. Or choose one from your computer to try it here."}
                </p>
              </div>
            )}
            <div className="pg-toggles">
              <Toggle
                label="Repeat while held"
                hint={
                  s.trigger === "release"
                    ? "Needs trigger: complete."
                    : undefined
                }
                checked={s.repeat}
                disabled={s.trigger === "release"}
                onChange={(repeat) => change({ repeat })}
              />
              <Toggle
                label="Disable hold"
                hint="Clicks act normally."
                checked={s.disabled}
                onChange={(disabled) => change({ disabled })}
              />
            </div>
          </section>
        </aside>
      </div>
    </div>
  );
}

function Demo({
  target,
  opts,
  onAction,
}: {
  target: Target;
  opts: HoldOptions;
  onAction: (t: string) => void;
}) {
  const [on, setOn] = useState(false);
  switch (target) {
    case "Button":
      return (
        <Hold {...opts}>
          <Button
            variant="danger"
            className="btn-lg"
            onClick={() => onAction("onClick")}
          >
            Delete project
          </Button>
        </Hold>
      );
    case "Dropdown":
      return (
        <DropdownMenu.Root onOpenChange={(o) => o && onAction("menu opened")}>
          <Hold {...opts}>
            <DropdownMenu.Trigger asChild>
              <Button id="menu-trigger" variant="secondary" className="btn-lg">
                Options
                <svg
                  className="chev"
                  viewBox="0 0 12 12"
                  width="12"
                  height="12"
                  aria-hidden
                >
                  <path
                    d="M3 4.5 6 7.5 9 4.5"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.75"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </Button>
            </DropdownMenu.Trigger>
          </Hold>
          <DropdownMenu.Portal>
            <DropdownMenu.Content className="menu" sideOffset={6}>
              {["Rename", "Duplicate", "Archive"].map((i) => (
                <DropdownMenu.Item
                  key={i}
                  className="menu-item"
                  onSelect={() => onAction(`${i} selected`)}
                >
                  {i}
                </DropdownMenu.Item>
              ))}
            </DropdownMenu.Content>
          </DropdownMenu.Portal>
        </DropdownMenu.Root>
      );
    case "Switch":
      return (
        <label className="switch-row">
          <Hold {...opts}>
            <button
              type="button"
              role="switch"
              aria-checked={on}
              className="switch"
              onClick={() => (
                setOn((v) => !v), onAction(`switch ${on ? "off" : "on"}`)
              )}
            >
              <span className="switch-thumb" />
            </button>
          </Hold>
          Auto-deploy to production
        </label>
      );
    case "Icon button":
      return (
        <Hold {...opts}>
          <Button
            variant="icon"
            className="pg-icon"
            aria-label="Shut down"
            onClick={() => onAction("onClick")}
          >
            <svg
              viewBox="0 0 24 24"
              width="22"
              height="22"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              aria-hidden
            >
              <path d="M12 3v8M6.3 6.3a8 8 0 1 0 11.4 0" />
            </svg>
          </Button>
        </Hold>
      );
    case "Link":
      return (
        <Hold {...opts}>
          <a
            href="#signed-out"
            className="link pg-link"
            onClick={(e) => (e.preventDefault(), onAction("navigated"))}
          >
            Sign out of all devices
          </a>
        </Hold>
      );
    case "Card":
      return (
        <Hold {...opts}>
          <div
            className="card"
            role="button"
            tabIndex={0}
            onClick={() => onAction("onClick")}
          >
            <span className="avatar" aria-hidden>
              MV
            </span>
            <span className="card-text">
              <strong>Maya Vance</strong>
              <span className="muted">Re: Q3 launch timeline</span>
            </span>
          </div>
        </Hold>
      );
    case "Checkbox":
      return (
        <Hold {...opts}>
          <label className="check">
            <input
              type="checkbox"
              onChange={(e) =>
                onAction(e.target.checked ? "checked" : "unchecked")
              }
            />
            Delete files permanently
          </label>
        </Hold>
      );
  }
}
