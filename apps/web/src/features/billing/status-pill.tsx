import type { PaymentStatus } from '@taskforge/shared';
import { cn } from '@/lib/utils';

const STATUS_STYLE: Record<PaymentStatus, [string, string]> = {
  pending: ['Started', 'bg-surface-muted text-fg-muted'],
  awaiting_verification: ['Awaiting verification', 'bg-warning/15 text-warning'],
  succeeded: ['Paid', 'bg-success/15 text-success'],
  rejected: ['Not confirmed', 'bg-danger/10 text-danger'],
  failed: ['Failed', 'bg-danger/10 text-danger'],
  refunded: ['Refunded', 'bg-surface-muted text-fg-muted'],
};

export function PaymentStatusPill({ status }: { status: PaymentStatus }) {
  const [label, cls] = STATUS_STYLE[status];
  return (
    <span className={cn('rounded-full px-2 py-0.5 text-xs font-semibold whitespace-nowrap', cls)}>
      {label}
    </span>
  );
}
