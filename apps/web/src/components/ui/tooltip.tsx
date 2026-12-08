import { Tooltip as T } from 'radix-ui';
import type { ReactNode } from 'react';

export const TooltipProvider = T.Provider;

/** Short hint on hover/focus. The trigger must be focusable (a button or link). */
export function Tooltip({
  content,
  children,
  side = 'top',
}: {
  content: ReactNode;
  children: ReactNode;
  side?: 'top' | 'bottom' | 'left' | 'right';
}) {
  return (
    <T.Root delayDuration={250}>
      <T.Trigger asChild>{children}</T.Trigger>
      <T.Portal>
        <T.Content
          side={side}
          sideOffset={6}
          className="z-50 max-w-xs animate-fade-in rounded-lg bg-[oklch(0.22_0.02_270)] px-2.5 py-1.5 text-xs text-white shadow-lg"
        >
          {content}
          <T.Arrow className="fill-[oklch(0.22_0.02_270)]" />
        </T.Content>
      </T.Portal>
    </T.Root>
  );
}
