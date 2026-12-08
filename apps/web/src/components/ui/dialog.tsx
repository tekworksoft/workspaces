import { X } from 'lucide-react';
import { Dialog as D } from 'radix-ui';
import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

const SIZES = {
  sm: 'max-w-md',
  md: 'max-w-lg',
  lg: 'max-w-2xl',
  xl: 'max-w-4xl',
} as const;

const TONES = {
  brand: 'bg-gradient-to-br from-brand-500 to-accent-500 text-white shadow-[var(--shadow-glow)]',
  danger: 'bg-danger/10 text-danger',
  warning: 'bg-warning/15 text-warning',
  success: 'bg-success/10 text-success',
} as const;

/**
 * The app's one modal: centered on screen, with a fixed header and footer and
 * a body that scrolls on its own, so actions stay visible with long content.
 * Escape, the close button and a click outside all close it.
 */
export function Dialog({
  open,
  onOpenChange,
  title,
  description,
  children,
  footer,
  className,
  size = 'md',
  icon,
  tone = 'brand',
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: ReactNode;
  children?: ReactNode;
  footer?: ReactNode;
  className?: string;
  size?: keyof typeof SIZES;
  /** Optional icon shown in a badge beside the title. */
  icon?: ReactNode;
  tone?: keyof typeof TONES;
}) {
  return (
    <D.Root open={open} onOpenChange={onOpenChange}>
      <D.Portal>
        <D.Overlay className="fixed inset-0 z-40 animate-fade-in bg-[oklch(0.18_0.03_275/0.5)] backdrop-blur-sm" />
        <D.Content
          data-slot="dialog"
          className={cn(
            'fixed top-1/2 left-1/2 z-50 flex max-h-[min(90vh,52rem)] w-[calc(100vw-2rem)] -translate-x-1/2 -translate-y-1/2 animate-dialog-in flex-col overflow-hidden rounded-2xl border border-border bg-surface-raised shadow-[0_24px_80px_-12px_oklch(0.2_0.05_275/0.45)] focus:outline-none',
            SIZES[size],
            className,
          )}
        >
          <div className="flex shrink-0 items-start gap-3 px-6 pt-6 pb-4 pr-14">
            {icon ? (
              <span
                className={cn(
                  'flex size-10 shrink-0 items-center justify-center rounded-xl [&_svg]:size-5',
                  TONES[tone],
                )}
              >
                {icon}
              </span>
            ) : null}
            <div className="min-w-0">
              <D.Title className="text-lg leading-snug font-semibold">{title}</D.Title>
              {description ? (
                <D.Description className="mt-1 text-sm text-fg-muted">{description}</D.Description>
              ) : (
                <D.Description className="sr-only">{title}</D.Description>
              )}
            </div>
          </div>
          {children !== undefined && children !== null ? (
            <div className="min-h-0 flex-1 overflow-y-auto px-6 pb-2">{children}</div>
          ) : null}
          {footer ? (
            <div className="mt-2 flex shrink-0 flex-wrap justify-end gap-2 border-t border-border bg-surface-muted/50 px-6 py-4">
              {footer}
            </div>
          ) : (
            <div className="h-4 shrink-0" />
          )}
          <D.Close
            className="absolute top-4 right-4 rounded-lg p-1.5 text-fg-muted transition hover:rotate-90 hover:bg-surface-muted hover:text-fg"
            aria-label="Close"
          >
            <X className="size-4" />
          </D.Close>
        </D.Content>
      </D.Portal>
    </D.Root>
  );
}
