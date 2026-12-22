import { useCallback, useEffect, useLayoutEffect, useRef } from "react";

/** The nearest ancestor that scrolls vertically, else the page itself. */
export function scrollParent(el: HTMLElement): HTMLElement {
  for (let p = el.parentElement; p; p = p.parentElement) {
    const { overflowY } = getComputedStyle(p);
    if ((overflowY === "auto" || overflowY === "scroll") && p.scrollHeight > p.clientHeight) return p;
  }
  return (document.scrollingElement as HTMLElement | null) ?? document.documentElement;
}

/** How far the marker sits below the visible bottom of its scroll container (negative: above). */
function belowFold(node: HTMLElement): { box: HTMLElement; gap: number } {
  const box = scrollParent(node);
  const page = box === document.scrollingElement || box === document.documentElement;
  const bottom = page ? window.innerHeight : box.getBoundingClientRect().bottom;
  return { box, gap: node.getBoundingClientRect().bottom - bottom };
}

/** Within this many pixels of the end still counts as "at the end" (a resize, a growing footer). */
const SLACK = 48;

/**
 * Keep a live list pinned to its end marker, like a terminal: when `trigger` changes and the
 * reader was at the end, scroll the nearest scroll container so the marker stays on screen.
 * Only that one container moves, never the page around it (scrollIntoView moves every
 * ancestor), and nothing moves once the reader has scrolled away, e.g. to the inspector.
 * Turning `enabled` on (opening a collapsed log) follows again. Returns a callback ref.
 */
export function useFollowEnd(trigger: unknown, enabled = true) {
  const el = useRef<HTMLDivElement | null>(null);
  const atEnd = useRef(true);
  const wasEnabled = useRef(enabled);

  const ref = useCallback((node: HTMLDivElement | null) => {
    el.current = node;
    atEnd.current = true;
  }, []);

  useEffect(() => {
    // Only the reader moves away from the end: content growth alone never clears atEnd. A scroll
    // of another box (an agent log inside the thread) says nothing about this one.
    const update = (e: Event) => {
      const node = el.current;
      if (!node || node.offsetParent === null) return;
      const { box, gap } = belowFold(node);
      const scrolled = e.target === document ? document.scrollingElement : e.target;
      if (e.type === "scroll" && scrolled !== box) return;
      atEnd.current = gap <= SLACK;
    };
    document.addEventListener("scroll", update, { capture: true, passive: true });
    window.addEventListener("resize", update);
    return () => {
      document.removeEventListener("scroll", update, { capture: true });
      window.removeEventListener("resize", update);
    };
  }, []);

  useLayoutEffect(() => {
    if (enabled && !wasEnabled.current) atEnd.current = true;
    wasEnabled.current = enabled;
    const node = el.current;
    if (!enabled || !node || !atEnd.current) return;
    const { box, gap } = belowFold(node);
    if (gap > 0) box.scrollTop += gap;
  }, [trigger, enabled]);

  return ref;
}
