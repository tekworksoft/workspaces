import type { ComponentProps, ReactNode } from 'react';
import { cn, initials } from '@/lib/utils';

export function Badge({
  className,
  color,
  ...props
}: ComponentProps<'span'> & { color?: string | null }) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-full border border-border px-2 py-0.5 text-xs font-medium whitespace-nowrap',
        className,
      )}
      style={
        color ? { borderColor: `${color}55`, backgroundColor: `${color}18`, color } : undefined
      }
      {...props}
    />
  );
}

export function Avatar({
  name,
  url,
  size = 24,
}: {
  name: string;
  url?: string | null;
  size?: number;
}) {
  const style = { width: size, height: size, fontSize: Math.max(10, size * 0.4) };
  if (url && /^https:\/\//.test(url)) {
    return (
      <img
        src={url}
        alt=""
        title={name}
        style={style}
        className="shrink-0 rounded-full object-cover"
      />
    );
  }
  return (
    <span
      title={name}
      aria-hidden
      style={style}
      className="inline-flex shrink-0 items-center justify-center rounded-full bg-brand-100 font-semibold text-brand-700"
    >
      {initials(name)}
    </span>
  );
}

export function EmptyState({
  icon,
  title,
  children,
  action,
}: {
  icon?: ReactNode;
  title: string;
  children?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 rounded-xl border border-dashed border-border p-10 text-center">
      {icon ? <div className="text-fg-muted [&_svg]:size-8">{icon}</div> : null}
      <h3 className="font-semibold">{title}</h3>
      {children ? <div className="max-w-md text-sm text-fg-muted">{children}</div> : null}
      {action}
    </div>
  );
}

export function ErrorState({ error, retry }: { error: string; retry?: () => void }) {
  return (
    <div role="alert" className="rounded-lg border border-danger/40 bg-danger/5 p-4 text-sm">
      <p className="text-danger">{error}</p>
      {retry ? (
        <button
          type="button"
          onClick={retry}
          className="mt-2 font-medium text-brand-600 hover:underline"
        >
          Try again
        </button>
      ) : null}
    </div>
  );
}

export function Card({ className, ...props }: ComponentProps<'div'>) {
  return (
    <div
      className={cn(
        'rounded-2xl border border-border bg-surface-raised p-5 shadow-[var(--shadow-soft)]',
        className,
      )}
      {...props}
    />
  );
}

export function ProgressBar({ value, max, label }: { value: number; max: number; label: string }) {
  const pct = max > 0 ? Math.min(100, Math.round((value / max) * 100)) : 0;
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuenow={value}
      aria-valuemin={0}
      aria-valuemax={max}
      className="h-1.5 w-full overflow-hidden rounded-full bg-surface-muted"
    >
      <div
        className={cn(
          'h-full rounded-full',
          pct >= 100 ? 'bg-danger' : pct >= 80 ? 'bg-warning' : 'bg-brand-500',
        )}
        style={{ width: `${pct}%` }}
      />
    </div>
  );
}
