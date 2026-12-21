import { useCallback, useLayoutEffect, useRef } from "react";

/** The nearest ancestor that scrolls vertically, else the page itself. */
export function scrollParent(el: HTMLElement): HTMLElement {
  for (let p = el.parentElement; p; p = p.parentElement) {
    const { overflowY } = getComputedStyle(p);
    if ((overflowY === "auto" || overflowY === "scroll") && p.scrollHeight > p.clientHeight) return p;
  }
  return (document.scrollingElement as HTMLElement | null) ?? document.documentElement;
}

/**
 * Keep a live list pinned to its end marker, like a terminal: when `trigger` changes and the
 * marker was on screen just before, scroll the nearest scroll container so it stays on screen.
 * Only that one container moves, never the page around it (scrollIntoView moves every
 * ancestor), and nothing moves once the reader has scrolled away, e.g. to the inspector.
 * Returns a callback ref for the end marker.
 */
export function useFollowEnd(trigger: unknown, enabled = true) {
  const el = useRef<HTMLDivElement | null>(null);
  const atEnd = useRef(true);
  const io = useRef<IntersectionObserver | null>(null);

  const ref = useCallback((node: HTMLDivElement | null) => {
    io.current?.disconnect();
    io.current = null;
    el.current = node;
    atEnd.current = true;
    if (!node || typeof IntersectionObserver === "undefined") return;
    io.current = new IntersectionObserver(([entry]) => {
      atEnd.current = entry.isIntersecting;
    });
    io.current.observe(node);
  }, []);

  useLayoutEffect(() => {
    const node = el.current;
    if (!enabled || !node || !atEnd.current) return;
    const box = scrollParent(node);
    const page = box === document.scrollingElement || box === document.documentElement;
    const bottom = page ? window.innerHeight : box.getBoundingClientRect().bottom;
    const overshoot = node.getBoundingClientRect().bottom - bottom;
    if (overshoot > 0) box.scrollTop += overshoot;
  }, [trigger, enabled]);

  return ref;
}
