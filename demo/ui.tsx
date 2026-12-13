import {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type ComponentProps,
  type CSSProperties,
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
} from "react";
import { CheckIcon, CopyIcon } from "./icons";
import { useTimed } from "./machines";

export function Button({
  variant = "primary",
  className = "",
  ...props
}: ComponentProps<"button"> & { variant?: string }) {
  return (
    <button
      type="button"
      {...props}
      className={`btn btn-${variant} ${className}`}
    />
  );
}

// A deliberately tiny highlighter: comments, strings, JSX tags, keywords,
// attribute names and numbers.
const TOKEN =
  /(\/\/.*|\/\*[\s\S]*?\*\/|<!--[\s\S]*?-->)|('[^']*'|"[^"]*"|`[^`]*`)|(<\/?[A-Za-z][\w.-]*|\/?>)|\b(import|from|export|const|let|return|function|new|true|false)\b|([A-Za-z@:][\w:.-]*)(?==)|(-?\b\d+(?:\.\d+)?(?:ms|s|px|%)?)/g;
const KINDS = ["tk-c", "tk-s", "tk-t", "tk-k", "tk-a", "tk-n"];

function highlight(code: string): ReactNode[] {
  const out: ReactNode[] = [];
  let last = 0;
  for (const m of code.matchAll(TOKEN)) {
    if (m.index > last) out.push(code.slice(last, m.index));
    const cls = KINDS[m.slice(1).findIndex((g) => g !== undefined)];
    out.push(
      <span key={m.index} className={cls}>
        {m[0]}
      </span>
    );
    last = m.index + m[0].length;
  }
  out.push(code.slice(last));
  return out;
}

/** Copies text. idle ──click──▶ copied ──1.4 s──▶ idle; the icons cross-fade between the two. */
export function CopyButton({
  text,
  label = "Copy code",
}: {
  text: string;
  label?: string;
}) {
  const [state, copy] = useTimed("idle", "copied", 1400);
  return (
    <button
      type="button"
      className="copy"
      data-state={state}
      aria-label={state === "copied" ? "Copied" : label}
      onClick={() => {
        navigator.clipboard?.writeText(text);
        copy();
      }}
    >
      <CopyIcon className="copy-icon copy-idle" />
      <CheckIcon className="copy-icon copy-done" />
    </button>
  );
}

/**
 * Animates to its content's height. A height can't transition between two
 * `auto` values (nor can `interpolate-size`, which needs the value itself to
 * change), so an inner wrapper is measured and the outer box eases to that
 * number. The first measurement applies without a transition.
 */
export function AutoHeight({ children }: { children: ReactNode }) {
  const outer = useRef<HTMLDivElement>(null);
  const inner = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const o = outer.current!;
    const i = inner.current!;
    o.style.height = i.offsetHeight + "px";
    const ro = new ResizeObserver(() => {
      o.dataset.ready = ""; // from now on, height changes transition
      o.style.height = i.offsetHeight + "px";
    });
    ro.observe(i);
    return () => ro.disconnect();
  }, []);
  return (
    <div ref={outer} className="auto-height">
      <div ref={inner}>{children}</div>
    </div>
  );
}

export function Code({
  children,
  animate,
}: {
  children: string;
  animate?: boolean;
}) {
  const code = children.trim();
  const pre = (
    // Focusable so keyboard users can scroll long lines.
    <pre tabIndex={0} role="region" aria-label="Code example">
      <code>{highlight(code)}</code>
    </pre>
  );
  return (
    <div className="code">
      {animate ? <AutoHeight>{pre}</AutoHeight> : pre}
      <CopyButton text={code} />
    </div>
  );
}

interface ChoiceProps<T extends string> {
  value: T;
  options: readonly T[];
  onChange: (v: T) => void;
  label: string;
  disabled?: boolean;
  /** Shown under the control while it is disabled, to say why. */
  help?: string;
  /** Shown under the control while it is enabled: what the selected option does. */
  note?: string;
  /** Keep the label for assistive technology only, where the context already says it. */
  hideLabel?: boolean;
}

/** A fieldset of native radios: one tab stop per group, arrow keys move the selection. */
function Choice({
  label,
  hideLabel,
  disabled,
  help,
  note,
  className,
  children,
}: Pick<
  ChoiceProps<string>,
  "label" | "hideLabel" | "disabled" | "help" | "note"
> & {
  className?: string;
  children: ReactNode;
}) {
  const helpId = useId();
  const text = disabled ? help : note;
  return (
    <fieldset
      className={`segmented-field ${className ?? ""}`}
      disabled={disabled}
      aria-describedby={text ? helpId : undefined}
    >
      <legend className={hideLabel ? "sr-only" : "field-label"}>{label}</legend>
      {children}
      {text && (
        <p id={helpId} className="field-help">
          {text}
        </p>
      )}
    </fieldset>
  );
}

/** One row of options under a sliding thumb. */
export function Segmented<T extends string>(props: ChoiceProps<T>) {
  const { value, options, onChange } = props;
  const name = useId();
  return (
    <Choice {...props}>
      <div
        className="segmented"
        style={
          {
            "--c": options.length,
            "--x": options.indexOf(value),
          } as CSSProperties
        }
      >
        <span className="segmented-thumb" aria-hidden />
        {options.map((o) => (
          <label key={o}>
            <input
              type="radio"
              name={name}
              value={o}
              checked={o === value}
              onChange={() => onChange(o)}
            />
            <span>{o}</span>
          </label>
        ))}
      </div>
    </Choice>
  );
}

/** Options as tiles with a small preview each: for choices people recognize by sight. */
export function Tiles<T extends string>(
  props: ChoiceProps<T> & { preview: (o: T) => ReactNode }
) {
  const { value, options, onChange, preview } = props;
  const name = useId();
  return (
    <Choice {...props} className="tiles-field">
      <div className="tiles">
        {options.map((o) => (
          <label key={o} className="tile">
            <input
              type="radio"
              name={name}
              value={o}
              checked={o === value}
              onChange={() => onChange(o)}
            />
            <span className="tile-preview" aria-hidden>
              {preview(o)}
            </span>
            <span className="tile-label">{o}</span>
          </label>
        ))}
      </div>
    </Choice>
  );
}

/**
 * Degrees to turn the up arrow. Each arrow shows the way the progress travels,
 * so it points inward from its edge: "from the top" points down. The press
 * point gets its own icon.
 */
const PAD = {
  top: 180,
  left: 90,
  pointer: null,
  right: -90,
  bottom: 0,
} as const;
export type PadValue = keyof typeof PAD;

/**
 * Directions laid out where they point: a cross of edges around the press
 * point. Options a feedback style doesn't support are disabled, not hidden,
 * so the pad keeps its shape.
 */
function PadIcon({ turn }: { turn: number | null }) {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      {turn == null ? (
        <>
          <circle cx="8" cy="8" r="5.25" strokeDasharray="2.2 2.2" />
          <circle cx="8" cy="8" r="1.75" fill="currentColor" stroke="none" />
        </>
      ) : (
        <path
          d="M8 13V3M4 7l4-4 4 4"
          transform={turn ? `rotate(${turn} 8 8)` : undefined}
        />
      )}
    </svg>
  );
}

export function DirectionPad(
  props: Omit<ChoiceProps<PadValue>, "options"> & {
    allowed: readonly PadValue[];
  }
) {
  const { value, onChange, allowed } = props;
  const name = useId();
  return (
    <Choice {...props} className="pad-field">
      <div className="pad">
        {(Object.keys(PAD) as PadValue[]).map((o) => {
          const label =
            o === "pointer" ? "From the press point" : `From the ${o}`;
          return (
            <label key={o} className={`pad-${o}`} title={label}>
              <input
                type="radio"
                name={name}
                value={o}
                aria-label={label}
                checked={o === value}
                disabled={!allowed.includes(o)}
                onChange={() => onChange(o)}
              />
              <PadIcon turn={PAD[o]} />
            </label>
          );
        })}
      </div>
    </Choice>
  );
}

/** A labeled on/off switch row, with an optional hint underneath. */
export function Toggle({
  label,
  hint,
  checked,
  disabled,
  onChange,
}: {
  label: string;
  hint?: string;
  checked: boolean;
  disabled?: boolean;
  onChange: (on: boolean) => void;
}) {
  const hintId = useId();
  return (
    <label className="toggle">
      <span className="toggle-text">
        {label}
        {hint && (
          <span id={hintId} className="field-help toggle-hint">
            {hint}
          </span>
        )}
      </span>
      <input
        type="checkbox"
        role="switch"
        className="toggle-input"
        checked={checked}
        disabled={disabled}
        aria-describedby={hint ? hintId : undefined}
        onChange={(e) => onChange(e.target.checked)}
      />
    </label>
  );
}

export type Bezier = readonly [number, number, number, number];

export const bezierCss = (b: Bezier) => `cubic-bezier(${b.join(", ")})`;

/** Parses "cubic-bezier(a, b, c, d)" or "a, b, c, d"; x values must lie in 0 to 1. */
function parseBezier(text: string): Bezier | null {
  const n = text
    .replace(/cubic-bezier|[()]/g, "")
    .split(",")
    .map((v) => Number(v.trim()));
  if (n.length !== 4 || n.some((v) => v === undefined || Number.isNaN(v)))
    return null;
  if (n[0]! < 0 || n[0]! > 1 || n[2]! < 0 || n[2]! > 1) return null;
  return n as unknown as Bezier;
}

const round = (v: number) => Math.round(v * 100) / 100;
const clamp = (v: number) => Math.min(1, Math.max(0, v));

/**
 * A cubic-bezier editor: drag either handle, or focus it and use the arrow
 * keys (Shift for bigger steps). The text field takes exact values. Time runs
 * left to right, progress bottom to top; the dashed diagonal is linear.
 */
export function BezierEditor({
  value,
  onChange,
}: {
  value: Bezier;
  onChange: (b: Bezier) => void;
}) {
  const svg = useRef<SVGSVGElement>(null);
  const drag = useRef<0 | 1 | null>(null);
  const [text, setText] = useState(bezierCss(value));
  const inputId = useId();
  useEffect(() => setText(bezierCss(value)), [value]);

  // Plot area inside the 120 × 120 viewBox: 10 units of room round it for the handles.
  const X = (v: number) => 10 + v * 100;
  const Y = (v: number) => 110 - v * 100;
  const points = [
    [value[0], value[1]],
    [value[2], value[3]],
  ] as const;

  const set = (i: 0 | 1, x: number, y: number) => {
    const b = [...value] as [number, number, number, number];
    b[i * 2] = round(clamp(x));
    b[i * 2 + 1] = round(clamp(y));
    onChange(b);
  };

  const at = (e: PointerEvent) => {
    const r = svg.current!.getBoundingClientRect();
    return [
      ((e.clientX - r.left) / r.width) * 120,
      ((e.clientY - r.top) / r.height) * 120,
    ] as const;
  };

  const down = (e: PointerEvent<SVGSVGElement>) => {
    const [px, py] = at(e);
    // Grab whichever handle is nearer the press.
    const d = points.map(([x, y]) => Math.hypot(X(x) - px, Y(y) - py));
    drag.current = d[0]! <= d[1]! ? 0 : 1;
    svg.current!.setPointerCapture(e.pointerId);
    move(e);
  };
  const move = (e: PointerEvent<SVGSVGElement>) => {
    if (drag.current == null) return;
    const [px, py] = at(e);
    set(drag.current, (px - 10) / 100, (110 - py) / 100);
  };
  const up = () => (drag.current = null);

  const key = (i: 0 | 1) => (e: KeyboardEvent) => {
    const step = e.shiftKey ? 0.1 : 0.01;
    const [x, y] = points[i];
    const moves: Record<string, [number, number]> = {
      ArrowLeft: [-step, 0],
      ArrowRight: [step, 0],
      ArrowUp: [0, step],
      ArrowDown: [0, -step],
    };
    const m = moves[e.key];
    if (!m) return;
    e.preventDefault();
    set(i, x + m[0], y + m[1]);
  };

  return (
    <div className="bezier">
      <svg
        ref={svg}
        viewBox="0 0 120 120"
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={up}
      >
        <rect
          className="bezier-frame"
          x="10"
          y="10"
          width="100"
          height="100"
          rx="2"
        />
        <path className="bezier-linear" d="M10 110 110 10" />
        <line
          className="bezier-arm"
          x1={X(0)}
          y1={Y(0)}
          x2={X(value[0])}
          y2={Y(value[1])}
        />
        <line
          className="bezier-arm"
          x1={X(1)}
          y1={Y(1)}
          x2={X(value[2])}
          y2={Y(value[3])}
        />
        <path
          className="bezier-curve"
          d={`M${X(0)} ${Y(0)}C${X(value[0])} ${Y(value[1])} ${X(value[2])} ${Y(
            value[3]
          )} ${X(1)} ${Y(1)}`}
        />
        {points.map(([x, y], i) => (
          <circle
            key={i}
            className="bezier-handle"
            cx={X(x)}
            cy={Y(y)}
            r="5"
            tabIndex={0}
            role="slider"
            aria-label={
              i === 0 ? "First control point" : "Second control point"
            }
            aria-valuenow={x}
            aria-valuetext={`time ${x}, progress ${y}`}
            onKeyDown={key(i as 0 | 1)}
          />
        ))}
      </svg>
      <label className="sr-only" htmlFor={inputId}>
        Curve values
      </label>
      <input
        id={inputId}
        className="bezier-input"
        value={text}
        spellCheck={false}
        aria-invalid={parseBezier(text) ? undefined : true}
        onChange={(e) => {
          setText(e.target.value);
          const b = parseBezier(e.target.value);
          if (b) onChange(b);
        }}
        onBlur={() => setText(bezierCss(value))}
      />
    </div>
  );
}
