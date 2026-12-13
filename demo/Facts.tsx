// Why holdin: the nine selling points as a strip of cards that drifts on its
// own, like a "used by" logo strip.
//
// A real horizontal scroller: wheel, trackpad, touch and mouse drag all take
// over at once, and the drift picks up again from wherever the visitor left
// it. Hovering pauses it and shows arrows that glide card by card (the arrow
// keys do too, when it has focus). Three copies of the cards make the loop
// endless: whenever the position strays a copy's width from the middle, it
// jumps back by exactly that much, which looks like nothing at all. With
// reduced motion there's no drift: it's a strip you scroll.
import { useEffect, useRef, type ReactNode } from "react";
import {
  CaretLeft,
  CaretRight,
  Code,
  Drop,
  FrameCorners,
  HandTap,
  Keyboard,
  Lightning,
  ShieldCheck,
  SquaresFour,
  Stack,
  type Icon,
} from "@phosphor-icons/react";
import "./facts.css";

interface Fact {
  title: string;
  detail: ReactNode;
}

const FACTS: Fact[] = [
  {
    title: "Every framework",
    detail: (
      <>
        React, Vue, Svelte and Solid adapters, HTML attributes, and a{" "}
        <code>&lt;hold-in&gt;</code> web component.
      </>
    ),
  },
  {
    title: "Works with any component",
    detail:
      "It sees input before your framework does, then replays it on completion.",
  },
  {
    title: "Adapts on its own",
    detail:
      "Feedback takes the element's color and shape, and follows transforms and scrolling.",
  },
  {
    title: "Small and fast",
    detail:
      "4.4 kB brotli, no dependencies. A Web Animation keeps time: no JavaScript per frame.",
  },
  {
    title: "Your colors",
    detail: (
      <>
        Any CSS color or variable. On Tailwind v4, a class:{" "}
        <code>hold-primary</code>.
      </>
    ),
  },
  {
    title: "Headless if you want",
    detail: (
      <>
        <code>feedback="none"</code> draws nothing: style <code>--hold-p</code>{" "}
        your way.
      </>
    ),
  },
  {
    title: "Accessible",
    detail:
      "Keyboard holds, a screen reader hint, and assistive clicks pass through.",
  },
  {
    title: "Made for touch",
    detail:
      "No long-press menus or text selection mid-hold. Haptics and sound if you want them.",
  },
  {
    title: "Typed pairings",
    detail:
      "TypeScript rejects options that don't go together, before you run anything.",
  },
];

const SPEED = 56; // px per second: a card passes in about five seconds
const IDLE = 1500; // ms after the visitor's last scroll or drag before the drift resumes
const GLIDE = 320; // ms for an arrow's move to the next card

/*
 * The curve: a card's height depends on where it sits across the strip, flat
 * through the middle and taller toward both edges, like the inside of a curved
 * screen. Widths and gaps never change. Each card becomes a trapezoid whose
 * left and right heights come from the same curve, so a card's outer edge is
 * exactly as tall as its neighbor's inner edge and the outline runs unbroken.
 */
const GAP = 12; // px between cards, as in facts.css
const FLAT = 0.16; // flat within this distance of the center, as a share of the width
const GROW = 0.28; // extra height at the very edge: 1.28× there, on a strip 900px or wider
/**
 * Height factor at position u (0 = left edge of the strip, 1 = right edge).
 * A narrow strip (a phone) shows a card or two, both near an edge, so its
 * curve is gentler: it scales with the strip's width up to 900px.
 */
const heightAt = (u: number, width: number) => {
  // 0 in the flat middle, 1 at the strip's edge, and still rising past it, so
  // a card entering or leaving keeps its taller outer side instead of going
  // flat against a ceiling (that part is hidden past the edge anyway). Capped
  // where a 260px card is fully out, which keeps heights bounded.
  const out = (0.5 + 260 / width - FLAT) / (0.5 - FLAT);
  const s = Math.min(
    Math.max((Math.abs(u - 0.5) - FLAT) / (0.5 - FLAT), 0),
    out
  );
  return 1 + GROW * Math.min(1, width / 900) * s ** 1.5;
};
/**
 * The 2D perspective warp from a w-wide card to a trapezoid of the same width
 * with heights a (left) and b (right), around its left-center point:
 * x → (a/b)·x / (1 + c·x), y → a·y / (1 + c·x), with c = (a/b − 1) / w.
 */
const warp = (a: number, b: number, w: number) =>
  `matrix3d(${a / b},0,0,${(a / b - 1) / w},0,${a},0,0,0,0,1,0,0,0,0,1)`;

/** One Phosphor icon per point, in FACTS order, so each card is easy to tell apart. */
const ICONS: Icon[] = [
  Stack, // every framework
  SquaresFour, // any component
  FrameCorners, // adapts to the element
  Lightning, // small and fast
  Drop, // your colors
  Code, // headless: your own styles
  Keyboard, // accessible
  HandTap, // made for touch
  ShieldCheck, // typed pairings
];

function Cards({ copy }: { copy?: boolean }) {
  return (
    <ul className="facts-set" aria-hidden={copy || undefined}>
      {FACTS.map((f, i) => {
        const Glyph = ICONS[i]!;
        return (
          <li key={f.title} className="fact">
            <div className="fact-head">
              <span className="fact-icon">
                <Glyph size={16} aria-hidden />
              </span>
              <h3>{f.title}</h3>
            </div>
            <p>{f.detail}</p>
          </li>
        );
      })}
    </ul>
  );
}

export function Facts() {
  const viewport = useRef<HTMLDivElement>(null);
  const go = useRef<(dir: 1 | -1) => void>(() => {});

  useEffect(() => {
    const el = viewport.current!;
    const sets = el.querySelectorAll<HTMLElement>(".facts-set");
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const span = () => sets[1]!.offsetLeft - sets[0]!.offsetLeft; // one copy, gap included

    let pos = span(); // start on the middle copy, with room both ways
    let written = -1;
    let last = performance.now();
    let hover = false;
    let focus = false;
    let drag: { x: number; pos: number } | null = null;
    let busyUntil = 0;
    let touchUntil = 0;
    let glide: { from: number; to: number; start: number } | null = null;

    const write = () => {
      el.scrollLeft = pos;
      written = el.scrollLeft;
    };
    const wrap = () => {
      const w = span();
      if (pos < w * 0.5) pos += w;
      else if (pos > w * 1.5) pos -= w;
    };
    write();

    // Reshape the cards in view to the curve; off-screen ones are left alone.
    const cards = [...el.querySelectorAll<HTMLElement>(".fact")];
    const shaped = new Map<HTMLElement, string>();
    const shape = () => {
      if (reduce) return;
      const v = el.clientWidth;
      for (const card of cards) {
        const x = card.offsetLeft - el.scrollLeft; // layout position, untouched by the warp
        const w = card.offsetWidth;
        if (x + w < -w || x > v + w) continue;
        // Each side's height is taken at the middle of the gap beside it, so
        // neighbors' facing sides match exactly and the outline is unbroken.
        const t = warp(
          heightAt((x - GAP / 2) / v, v),
          heightAt((x + w + GAP / 2) / v, v),
          w
        );
        if (shaped.get(card) !== t)
          shaped.set(card, (card.style.transform = t));
      }
    };
    shape();

    let raf = requestAnimationFrame(function frame(now) {
      const dt = Math.min(now - last, 64); // a background tab doesn't jump ahead
      last = now;
      if (glide) {
        const t = Math.min((now - glide.start) / GLIDE, 1);
        pos = glide.from + (glide.to - glide.from) * (1 - (1 - t) ** 3); // ease-out
        if (t === 1) (glide = null), wrap();
        write();
      } else if (!reduce && !hover && !focus && !drag && now > busyUntil) {
        pos += (SPEED * dt) / 1000;
        wrap();
        write();
      }
      shape(); // every frame: drift, glide, drag, wheel and swipe all move the cards
      raf = requestAnimationFrame(frame);
    });

    // The visitor scrolled (wheel, trackpad, swipe): follow them, then idle.
    const onScroll = () => {
      if (Math.abs(el.scrollLeft - written) <= 1) return;
      pos = el.scrollLeft;
      written = pos;
      glide = null;
      busyUntil = performance.now() + IDLE;
      // Mid-swipe, moving the scroll position would kill the touch momentum.
      if (performance.now() > touchUntil) {
        const before = pos;
        wrap();
        if (pos !== before) write();
      }
    };

    // Arrows and keys: glide so the next card lines up just inside the faded edge.
    go.current = (dir) => {
      const card = el.querySelector<HTMLElement>(".fact")!;
      const step = span() / FACTS.length;
      const inset = el.clientWidth * 0.08 - card.offsetLeft;
      const k = Math.round((pos + inset) / step) + dir;
      glide = { from: pos, to: k * step - inset, start: performance.now() };
      busyUntil = performance.now() + IDLE;
    };

    const down = (e: PointerEvent) => {
      if (e.pointerType === "touch") {
        touchUntil = Infinity;
        return;
      }
      if (e.button !== 0 || (e.target as HTMLElement).closest("button")) return;
      drag = { x: e.clientX, pos };
      glide = null;
      el.setPointerCapture(e.pointerId);
      el.dataset.dragging = "";
    };
    const move = (e: PointerEvent) => {
      if (!drag) return;
      pos = drag.pos - (e.clientX - drag.x);
      write();
    };
    const up = (e: PointerEvent) => {
      if (e.pointerType === "touch") touchUntil = performance.now() + IDLE;
      if (!drag) return;
      drag = null;
      delete el.dataset.dragging;
      wrap();
      write();
      busyUntil = performance.now() + IDLE;
    };
    const key = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
        e.preventDefault();
        go.current(e.key === "ArrowRight" ? 1 : -1);
      }
    };
    const section = el.closest("section")!;
    const enter = (e: PointerEvent) =>
      e.pointerType === "mouse" && (hover = true);
    const leave = () => (hover = false);
    // Keyboard focus pauses it; a mouse click on an arrow (which focuses it in some browsers) doesn't.
    const fin = () => (focus = !!section.querySelector(":focus-visible"));
    const fout = (e: FocusEvent) =>
      !section.contains(e.relatedTarget as Node) && (focus = false);

    el.addEventListener("scroll", onScroll, { passive: true });
    el.addEventListener("pointerdown", down);
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerup", up);
    el.addEventListener("pointercancel", up);
    el.addEventListener("keydown", key);
    section.addEventListener("pointerenter", enter);
    section.addEventListener("pointerleave", leave);
    section.addEventListener("focusin", fin);
    section.addEventListener("focusout", fout);
    return () => {
      cancelAnimationFrame(raf);
      el.removeEventListener("scroll", onScroll);
      el.removeEventListener("pointerdown", down);
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerup", up);
      el.removeEventListener("pointercancel", up);
      el.removeEventListener("keydown", key);
      section.removeEventListener("pointerenter", enter);
      section.removeEventListener("pointerleave", leave);
      section.removeEventListener("focusin", fin);
      section.removeEventListener("focusout", fout);
    };
  }, []);

  return (
    <section
      className="facts rise"
      style={{ animationDelay: "180ms" }}
      aria-labelledby="facts-title"
    >
      <h2 id="facts-title" className="sr-only">
        Why holdin
      </h2>
      <div className="facts-stage">
        <div
          className="facts-viewport"
          ref={viewport}
          tabIndex={0}
          aria-label="Why holdin. Use the arrow keys to move between cards."
        >
          <div className="facts-track">
            <Cards copy />
            <Cards />
            <Cards copy />
          </div>
        </div>
        <button
          type="button"
          className="facts-arrow"
          data-dir="prev"
          aria-label="Previous card"
          onClick={() => go.current(-1)}
        >
          <CaretLeft size={16} weight="bold" aria-hidden />
        </button>
        <button
          type="button"
          className="facts-arrow"
          data-dir="next"
          aria-label="Next card"
          onClick={() => go.current(1)}
        >
          <CaretRight size={16} weight="bold" aria-hidden />
        </button>
      </div>
    </section>
  );
}
