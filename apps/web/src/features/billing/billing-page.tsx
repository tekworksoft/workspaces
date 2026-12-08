import { formatRemaining, hasPermission } from '@taskforge/shared';
import { Check, CreditCard, HardDrive } from 'lucide-react';
import { Badge, Card, ErrorState, ProgressBar } from '@/components/ui/misc';
import { PageLoader } from '@/components/ui/spinner';
import { errorMessage } from '@/lib/api';
import { formatBytes, formatLimit, formatPrice, usePlans, type Plan } from '@/lib/plans';
import { formatDate } from '@/lib/utils';
import { SeatMeter } from '../members/members-page';
import { useEntitlements, useWorkspace } from '../workspaces/hooks';

const SUPPORT_EMAIL: string | undefined = import.meta.env.VITE_SALES_EMAIL;

const ROWS: { label: string; value: (p: Plan) => string }[] = [
  {
    label: 'Seats (members + pending invites)',
    value: (p) => formatLimit(p.entitlements.maxMembers),
  },
  { label: 'Projects', value: (p) => formatLimit(p.entitlements.maxProjects) },
  { label: 'Active tasks', value: (p) => formatLimit(p.entitlements.maxActiveTasks) },
  { label: 'Storage', value: (p) => formatBytes(p.entitlements.storageBytes) },
  {
    label: 'Activity history',
    value: (p) =>
      p.entitlements.activityRetentionDays === null
        ? 'Unlimited'
        : `${p.entitlements.activityRetentionDays} days`,
  },
  { label: 'AI requests / month', value: (p) => formatLimit(p.entitlements.aiRequestsPerMonth) },
  {
    label: 'AI document analyses / month',
    value: (p) => formatLimit(p.entitlements.aiDocumentAnalysesPerMonth),
  },
  { label: 'Imports / month', value: (p) => formatLimit(p.entitlements.importsPerMonth) },
  { label: 'Exports / month', value: (p) => formatLimit(p.entitlements.exportsPerMonth) },
  { label: 'Custom roles', value: (p) => (p.entitlements.customRoles ? 'Yes' : '—') },
  { label: 'SSO', value: (p) => (p.entitlements.sso ? 'Yes' : '—') },
  { label: 'Priority support', value: (p) => (p.entitlements.prioritySupport ? 'Yes' : '—') },
];

export function BillingPage() {
  const ws = useWorkspace();
  const plans = usePlans();
  const ent = useEntitlements(ws.id);
  const canManage = hasPermission(ws.permissions, 'workspace.billing.manage');

  if (plans.isPending || ent.isPending) return <PageLoader />;
  if (plans.error)
    return <ErrorState error={errorMessage(plans.error)} retry={() => void plans.refetch()} />;
  const ai = ent.data?.usage.aiRequests;
  const storage = ent.data?.usage.storage;

  return (
    <div className="mx-auto max-w-5xl space-y-6 p-6">
      <h1 className="flex items-center gap-2 text-2xl font-semibold">
        <CreditCard className="size-6" aria-hidden /> Plan & usage
      </h1>
      <div className="grid gap-4 md:grid-cols-3">
        <Card>
          <SeatMeter workspaceId={ws.id} />
        </Card>
        {storage ? (
          <Card className="space-y-1.5">
            <div className="flex items-center justify-between gap-2 text-sm">
              <span className="flex items-center gap-1.5 font-medium">
                <HardDrive className="size-4 text-brand-600" aria-hidden /> File storage
              </span>
              <span className="text-fg-muted">
                {formatBytes(storage.used)}
                {storage.limit === null ? ' · unlimited' : ` of ${formatBytes(storage.limit)}`}
              </span>
            </div>
            {storage.limit === null ? null : (
              <ProgressBar
                value={storage.used}
                max={Math.max(storage.limit, 1)}
                label="File storage used"
              />
            )}
            <p className="text-xs text-fg-muted">
              Files attached to tasks. At the limit, new uploads are blocked; nothing is deleted.
            </p>
          </Card>
        ) : null}
        {ai ? (
          <Card className="space-y-1.5">
            <div className="flex justify-between text-sm">
              <span className="font-medium">AI requests</span>
              <span className="text-fg-muted">{formatRemaining(ai, 'AI requests')}</span>
            </div>
            {ai.limit === null ? null : (
              <ProgressBar value={ai.used} max={ai.limit} label="AI requests used" />
            )}
            <p className="text-xs text-fg-muted">Resets {formatDate(ai.resetsAt)}</p>
          </Card>
        ) : null}
      </div>
      <div className="overflow-x-auto rounded-xl border border-border">
        <table className="w-full min-w-[640px] text-sm">
          <caption className="sr-only">Plan comparison</caption>
          <thead>
            <tr className="border-b border-border">
              <th className="p-4 text-left font-medium text-fg-muted">Per workspace</th>
              {plans.data.map((p) => (
                <th key={p.code} className="p-4 text-left align-top" scope="col">
                  <div className="flex items-center gap-2 font-semibold">
                    {p.name} {p.code === ws.planCode ? <Badge>Current</Badge> : null}
                  </div>
                  <div className="text-xl font-semibold">
                    {formatPrice(p.monthlyPriceUsdCents)}
                    {p.monthlyPriceUsdCents ? (
                      <span className="text-xs font-normal text-fg-muted"> /month</span>
                    ) : null}
                  </div>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {ROWS.map((row) => (
              <tr key={row.label} className="border-b border-border last:border-0">
                <th scope="row" className="p-3 pl-4 text-left font-normal text-fg-muted">
                  {row.label}
                </th>
                {plans.data.map((p) => (
                  <td key={p.code} className="p-3">
                    {row.value(p) === 'Yes' ? (
                      <Check className="size-4 text-success" aria-label="Included" />
                    ) : (
                      row.value(p)
                    )}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Card className="text-sm">
        {canManage ? (
          SUPPORT_EMAIL ? (
            <p>
              To change plans, email{' '}
              <a
                className="text-brand-600 hover:underline"
                href={`mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent(`Plan change for ${ws.name} (${ws.slug})`)}`}
              >
                {SUPPORT_EMAIL}
              </a>
              . Your plan is activated only after the payment is verified on our side.
            </p>
          ) : (
            <p className="text-fg-muted">
              Online checkout is not enabled on this installation yet. A platform administrator can
              change this workspace&apos;s plan after verifying payment.
            </p>
          )
        ) : (
          <p className="text-fg-muted">Only the workspace owner can change the plan.</p>
        )}
        <p className="mt-2 text-xs text-fg-muted">
          Downgrading never deletes data. If usage is above a lower plan&apos;s limits, existing
          items stay; only new ones are blocked.
        </p>
      </Card>
    </div>
  );
}
