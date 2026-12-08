import { LoaderCircle } from 'lucide-react';
import { cn } from '@/lib/utils';

export function Spinner({ className, label }: { className?: string; label?: string }) {
  return (
    <span role="status" className="inline-flex items-center gap-2">
      <LoaderCircle className={cn('size-4 animate-spin', className)} aria-hidden />
      <span className={label ? 'text-sm text-fg-muted' : 'sr-only'}>{label ?? 'Loading'}</span>
    </span>
  );
}

export function PageLoader() {
  return (
    <div className="flex h-full min-h-48 items-center justify-center">
      <Spinner label="Loading…" />
    </div>
  );
}
