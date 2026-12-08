import { useEffect, type RefObject } from 'react';

/**
 * Fades in every `[data-reveal]` element inside `root` the first time it
 * scrolls into view. Elements stay visible without JavaScript-driven motion
 * when the user prefers reduced motion (handled in CSS).
 */
export function useReveal(root: RefObject<HTMLElement | null>): void {
  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const targets = Array.from(el.querySelectorAll<HTMLElement>('[data-reveal]'));
    if (!('IntersectionObserver' in window)) {
      for (const t of targets) t.dataset.reveal = 'shown';
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            (entry.target as HTMLElement).dataset.reveal = 'shown';
            observer.unobserve(entry.target);
          }
        }
      },
      { rootMargin: '0px 0px -8% 0px', threshold: 0.08 },
    );
    for (const t of targets) observer.observe(t);
    return () => {
      observer.disconnect();
    };
  }, [root]);
}
