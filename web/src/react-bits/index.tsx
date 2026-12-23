// Adapted from David Haz's React Bits (see LICENSE.md).
// https://github.com/DavidHDev/react-bits/tree/cdb3385cc53fc8f48b6e8633378e728cf0fbd978/src/ts-default
import type { ReactNode } from "react";

export function GradientText({
  children,
  colors = ["var(--bits-ink)", "var(--bits-end)", "var(--bits-ink)"],
  animationSpeed = 4,
}: {
  children: ReactNode;
  colors?: string[];
  animationSpeed?: number;
}) {
  const gradientStyle = {
    backgroundImage: "linear-gradient(to right, " + colors.join(", ") + ")",
    animationDuration: animationSpeed + "s",
  };
  return (
    <span className="bits-gradient" style={gradientStyle}>
      {children}
    </span>
  );
}

// Squares uses a CSS grid with one diagonal step instead of a continuous canvas loop.
export function Squares() {
  return (
    <div aria-hidden="true" className="bits-squares">
      <span />
    </div>
  );
}

// SpotlightCard is delegated so routed cards, links and buttons retain their
// native elements, refs, and keyboard semantics. No listeners per table row.
export function mountSpotlight() {
  const allowed = window.matchMedia(
    "(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)",
  );
  let active: HTMLElement | null = null;
  let frame = 0;
  function reset() {
    cancelAnimationFrame(frame);
    frame = 0;
    active?.removeAttribute("data-spotlight");
    active?.style.removeProperty("--mouse-x");
    active?.style.removeProperty("--mouse-y");
    active = null;
  }
  function move(event: PointerEvent) {
    if (event.pointerType === "touch") return;
    const target = event.target;
    const next =
      target instanceof Element
        ? target.closest<HTMLElement>(
            ".seo-feature,.seo-start-grid article,.itc-card,.public-page-card,.bits-nav-item,.bits-spot,.seo-button,.itc-btn,.btn-primary:not(:disabled),.card.bg-base-100,.grid > .border.bg-white,.grid > .border.bg-base-100",
          )
        : null;
    if (next !== active) reset();
    if (!next) return;
    active = next;
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(() => {
      if (!next.isConnected) return reset();
      const rect = next.getBoundingClientRect();
      next.style.setProperty("--mouse-x", event.clientX - rect.left + "px");
      next.style.setProperty("--mouse-y", event.clientY - rect.top + "px");
      next.setAttribute("data-spotlight", "");
    });
  }
  function stop() {
    reset();
    document.removeEventListener("pointermove", move);
    document.documentElement.removeEventListener("pointerleave", reset);
    window.removeEventListener("blur", reset);
  }
  function sync() {
    stop();
    if (!allowed.matches) return;
    document.addEventListener("pointermove", move, { passive: true });
    document.documentElement.addEventListener("pointerleave", reset);
    window.addEventListener("blur", reset);
  }
  allowed.addEventListener("change", sync);
  sync();
  return () => {
    stop();
    allowed.removeEventListener("change", sync);
  };
}
