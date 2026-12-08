import { useEffect, useState, type RefObject } from 'react';

export interface WindowRange {
  start: number;
  end: number;
  offsetTop: number;
  totalHeight: number;
}

/** Visible slice of a fixed-row-height list, plus overscan rows on both sides. */
export function computeWindow(
  count: number,
  rowHeight: number,
  scrollTop: number,
  viewport: number,
  overscan: number,
): WindowRange {
  const first = Math.max(0, Math.floor(scrollTop / rowHeight) - overscan);
  const last = Math.min(count, Math.ceil((scrollTop + viewport) / rowHeight) + overscan);
  return { start: first, end: last, offsetTop: first * rowHeight, totalHeight: count * rowHeight };
}

/** Renders only the rows in view so very long task lists stay responsive. */
export function useFixedWindow(
  ref: RefObject<HTMLElement | null>,
  count: number,
  rowHeight: number,
  overscan = 10,
): WindowRange {
  const [view, setView] = useState({ scrollTop: 0, height: 800 });
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let frame = 0;
    const measure = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        setView({ scrollTop: el.scrollTop, height: el.clientHeight });
      });
    };
    measure();
    el.addEventListener('scroll', measure, { passive: true });
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => {
      cancelAnimationFrame(frame);
      el.removeEventListener('scroll', measure);
      observer.disconnect();
    };
  }, [ref]);
  return computeWindow(count, rowHeight, view.scrollTop, view.height, overscan);
}
