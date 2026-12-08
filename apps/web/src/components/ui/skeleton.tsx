import { cn } from '@/lib/utils';

/** Shimmering placeholder shown while content loads. */
export function Skeleton({ className }: { className?: string }) {
  return (
    <span
      aria-hidden
      className={cn(
        'block animate-pulse rounded-lg bg-gradient-to-r from-surface-muted via-border/60 to-surface-muted',
        className,
      )}
    />
  );
}
