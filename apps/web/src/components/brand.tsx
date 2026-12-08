import { CheckSquare } from 'lucide-react';
import { cn } from '@/lib/utils';

/** The TaskForge mark and word, used in every header. */
export function Logo({ light, className }: { light?: boolean; className?: string }) {
  return (
    <span
      className={cn(
        'flex items-center gap-2 text-lg font-semibold',
        light && 'text-white',
        className,
      )}
    >
      <span className="flex size-8 items-center justify-center rounded-xl bg-gradient-to-br from-brand-500 to-accent-500 text-white shadow-[var(--shadow-glow)]">
        <CheckSquare className="size-4" aria-hidden />
      </span>
      TaskForge
    </span>
  );
}

const GRADIENTS = [
  'from-brand-500 to-accent-500',
  'from-sky-500 to-indigo-500',
  'from-emerald-500 to-teal-500',
  'from-amber-500 to-orange-500',
  'from-rose-500 to-pink-500',
  'from-violet-500 to-fuchsia-500',
] as const;

/** A stable gradient for a name, so a workspace always gets the same colour. */
export function gradientFor(name: string): string {
  let hash = 0;
  for (const ch of name) hash = (hash * 31 + ch.charCodeAt(0)) | 0;
  return GRADIENTS[Math.abs(hash) % GRADIENTS.length] ?? GRADIENTS[0];
}

/** A rounded square with a workspace's initial on its gradient. */
export function WorkspaceBadge({
  name,
  size = 'md',
  className,
}: {
  name: string;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}) {
  return (
    <span
      aria-hidden
      className={cn(
        'flex shrink-0 items-center justify-center bg-gradient-to-br font-semibold text-white shadow-sm',
        gradientFor(name),
        size === 'sm' && 'size-8 rounded-lg text-sm',
        size === 'md' && 'size-11 rounded-xl text-base',
        size === 'lg' && 'size-14 rounded-2xl text-xl',
        className,
      )}
    >
      {name.slice(0, 1).toUpperCase()}
    </span>
  );
}
