import {
  PAYMENT_METHOD_LABELS,
  formatMoney,
  formatRemaining,
  hasPermission,
  type BillingInterval,
  type Currency,
} from '@taskforge/shared';
import { useMutation } from '@tanstack/react-query';
import {
  CalendarClock,
  Clock,
  CreditCard,
  Download,
  FileText,
  HardDrive,
  Receipt,
  Sparkles,
  TriangleAlert,
} from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Card, ErrorState, ProgressBar } from '@/components/ui/misc';
import { PageLoader } from '@/components/ui/spinner';
import { apiDownload, errorMessage } from '@/lib/api';
import { formatBytes, planName, usePricing, type Plan } from '@/lib/plans';
import { formatDate } from '@/lib/utils';
import { SeatMeter } from '../members/members-page';
import { useEntitlements, useWorkspace } from '../workspaces/hooks';
import { useBilling, type BillingOverview } from './billing-api';
import { CheckoutDialog } from './checkout-dialog';
import { PricingCards, PricingControls } from './pricing';
import { PaymentStatusPill } from './status-pill';

const SALES_EMAIL: string | undefined = import.meta.env.VITE_SALES_EMAIL;

const PROVIDER_LABEL: Record<BillingOverview['subscription']['provider'], string> = {
  admin: 'Set by TaskForge',
  manual: 'Paid manually',
  paddle: 'Card, renews automatically',
};

function CurrentPlan({ billing }: { billing: BillingOverview }) {
  const s = billing.subscription;
  const lapsed = s.planCode !== s.effectivePlanCode;
  const paid = s.provider !== 'admin' && s.effectivePlanCode !== 'free';
  return (
    <Card className="relative overflow-hidden">
      <div
        aria-hidden
        className="absolute -top-16 -right-16 size-48 rounded-full bg-gradient-to-br from-brand-400/25 to-accent-500/20 blur-2xl"
      />
      <div className="relative flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <span className="flex size-12 items-center justify-center rounded-2xl bg-gradient-to-br from-brand-500 to-accent-500 text-white shadow-[var(--shadow-glow)]">
            <Sparkles className="size-6" aria-hidden />
          </span>
          <div>
            <p className="text-xs font-medium tracking-wide text-fg-muted uppercase">
              Current plan
            </p>
            <p className="text-2xl font-semibold">{planName(s.effectivePlanCode)}</p>
            <p className="text-sm text-fg-muted">
              {s.effectivePlanCode === 'free'
                ? 'Free forever'
                : `${PROVIDER_LABEL[s.provider]}${
                    paid
                      ? ` · ${s.cancelAtPeriodEnd ? 'ends' : s.provider === 'paddle' ? 'renews' : 'paid until'} ${formatDate(s.periodEnd)}`
                      : ''
                  }`}
            </p>
          </div>
        </div>
        {billing.awaitingVerification ? (
          <span className="flex items-center gap-2 rounded-xl bg-warning/15 px-3 py-2 text-sm font-medium text-warning">
            <Clock className="size-4" aria-hidden /> A payment is awaiting verification
          </span>
        ) : null}
      </div>
      {lapsed ? (
        <p className="relative mt-4 flex items-start gap-2 rounded-xl bg-danger/10 p-3 text-sm text-danger">
          <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
          Your {planName(s.planCode)} period ended on {formatDate(s.periodEnd)}, so Free limits
          apply now. Nothing was deleted; renew below to get the higher limits back.
        </p>
      ) : paid && s.provider === 'manual' ? (
        <p className="relative mt-4 flex items-center gap-2 text-xs text-fg-muted">
          <CalendarClock className="size-3.5" aria-hidden /> Renew before {formatDate(s.periodEnd)}{' '}
          to keep your limits; there are {s.graceDays} days of grace after that.
        </p>
      ) : null}
    </Card>
  );
}

export function BillingPage() {
  const ws = useWorkspace();
  const canManage = hasPermission(ws.permissions, 'workspace.billing.manage');
  const pricing = usePricing();
  const ent = useEntitlements(ws.id);
  const billing = useBilling(ws.id, canManage);
  const [interval, setInterval] = useState<BillingInterval>('month');
  const [currency, setCurrency] = useState<Currency>('USD');
  const [choice, setChoice] = useState<Plan | null>(null);
  const download = useMutation({
    mutationFn: (inv: { id: string; number: string }) =>
      apiDownload(`/workspaces/${ws.id}/billing/invoices/${inv.id}/pdf`, `${inv.number}.pdf`),
    onError: (err) => toast.error(errorMessage(err)),
  });

  if (pricing.isPending || ent.isPending || (canManage && billing.isPending)) return <PageLoader />;
  if (pricing.error)
    return <ErrorState error={errorMessage(pricing.error)} retry={() => void pricing.refetch()} />;
  if (billing.error)
    return <ErrorState error={errorMessage(billing.error)} retry={() => void billing.refetch()} />;
  const ai = ent.data?.usage.aiRequests;
  const storage = ent.data?.usage.storage;
  const current = billing.data?.subscription.effectivePlanCode ?? ws.planCode;

  return (
    <div className="mx-auto max-w-6xl space-y-6 p-6">
      <h1 className="flex items-center gap-2 text-2xl font-semibold">
        <CreditCard className="size-6 text-brand-600" aria-hidden /> Plan & usage
      </h1>
      {billing.data ? <CurrentPlan billing={billing.data} /> : null}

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
              At the limit, new uploads are blocked; nothing is deleted.
            </p>
          </Card>
        ) : null}
        {ai ? (
          <Card className="space-y-1.5">
            <div className="flex justify-between text-sm">
              <span className="flex items-center gap-1.5 font-medium">
                <Sparkles className="size-4 text-accent-500" aria-hidden /> AI requests
              </span>
              <span className="text-fg-muted">{formatRemaining(ai, 'AI requests')}</span>
            </div>
            {ai.limit === null ? null : (
              <ProgressBar value={ai.used} max={ai.limit} label="AI requests used" />
            )}
            <p className="text-xs text-fg-muted">Resets {formatDate(ai.resetsAt)}</p>
          </Card>
        ) : null}
      </div>

      <section className="space-y-5 pt-2">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold">Plans</h2>
            <p className="text-sm text-fg-muted">
              {canManage
                ? 'Prices are per workspace. Pick a plan to see how to pay.'
                : 'Only the workspace owner or an admin can change the plan.'}
            </p>
          </div>
          <PricingControls
            catalog={pricing.data}
            interval={interval}
            currency={currency}
            onInterval={setInterval}
            onCurrency={setCurrency}
          />
        </div>
        <PricingCards
          catalog={pricing.data}
          interval={interval}
          currency={currency}
          currentPlan={current}
          action={(p) => {
            if (p.code === current)
              return (
                <Button variant="secondary" className="w-full" disabled>
                  Your plan
                </Button>
              );
            if (p.monthlyPriceUsdCents === 0)
              return (
                <p className="text-center text-xs text-fg-muted">
                  Paid plans return to Free when they are not renewed.
                </p>
              );
            if (p.monthlyPriceUsdCents === null)
              return SALES_EMAIL ? (
                <Button asChild variant="secondary" className="w-full">
                  <a
                    href={`mailto:${SALES_EMAIL}?subject=${encodeURIComponent(`Enterprise plan for ${ws.name}`)}`}
                  >
                    Contact sales
                  </a>
                </Button>
              ) : (
                <p className="text-center text-xs text-fg-muted">Contact us for Enterprise.</p>
              );
            return (
              <Button
                className="w-full"
                variant={p.code === 'professional' ? 'primary' : 'secondary'}
                disabled={!canManage || billing.data?.awaitingVerification}
                onClick={() => {
                  setChoice(p);
                }}
              >
                {billing.data?.subscription.planCode === p.code ? 'Renew' : `Choose ${p.name}`}
              </Button>
            );
          }}
        />
      </section>

      {billing.data && (billing.data.payments.length > 0 || billing.data.invoices.length > 0) ? (
        <div className="grid gap-5 lg:grid-cols-[1.4fr_1fr]">
          <Card className="p-0">
            <h2 className="flex items-center gap-2 border-b border-border px-5 py-3.5 font-semibold">
              <Receipt className="size-4 text-brand-600" aria-hidden /> Payments
            </h2>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <caption className="sr-only">Payments</caption>
                <thead className="text-left text-xs text-fg-muted">
                  <tr>
                    <th className="px-5 py-2 font-medium">Date</th>
                    <th className="px-2 py-2 font-medium">Plan</th>
                    <th className="px-2 py-2 font-medium">Method</th>
                    <th className="px-2 py-2 text-right font-medium">Amount</th>
                    <th className="px-5 py-2 font-medium">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {billing.data.payments.map((p) => (
                    <tr key={p.id} className="border-t border-border align-top">
                      <td className="px-5 py-2.5 whitespace-nowrap">{formatDate(p.createdAt)}</td>
                      <td className="px-2 py-2.5">
                        {p.planCode ? planName(p.planCode) : '—'}
                        <span className="block text-xs text-fg-muted">
                          {p.interval === 'year' ? 'Yearly' : 'Monthly'}
                        </span>
                      </td>
                      <td className="px-2 py-2.5">
                        {p.method ? PAYMENT_METHOD_LABELS[p.method] : p.provider}
                        {p.reference ? (
                          <span className="block max-w-36 truncate text-xs text-fg-muted">
                            {p.reference}
                          </span>
                        ) : null}
                      </td>
                      <td className="px-2 py-2.5 text-right tabular-nums">
                        {formatMoney(p.amount, p.currency)}
                      </td>
                      <td className="px-5 py-2.5">
                        <PaymentStatusPill status={p.status} />
                        {p.reviewNote && p.status === 'rejected' ? (
                          <span className="mt-1 block max-w-48 text-xs text-fg-muted">
                            {p.reviewNote}
                          </span>
                        ) : null}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
          <Card className="p-0">
            <h2 className="flex items-center gap-2 border-b border-border px-5 py-3.5 font-semibold">
              <FileText className="size-4 text-brand-600" aria-hidden /> Invoices
            </h2>
            {billing.data.invoices.length === 0 ? (
              <p className="p-5 text-sm text-fg-muted">
                Invoices appear here once a payment is confirmed.
              </p>
            ) : (
              <ul className="divide-y divide-border">
                {billing.data.invoices.map((inv) => (
                  <li
                    key={inv.id}
                    className="flex items-center justify-between gap-3 px-5 py-3 text-sm"
                  >
                    <span>
                      <span className="block font-medium">{inv.number}</span>
                      <span className="text-xs text-fg-muted">
                        {formatDate(inv.issuedAt)} · {formatMoney(inv.amount, inv.currency)}
                      </span>
                    </span>
                    <Button
                      size="sm"
                      variant="secondary"
                      aria-label={`Download invoice ${inv.number}`}
                      loading={download.isPending && download.variables.id === inv.id}
                      onClick={() => {
                        download.mutate(inv);
                      }}
                    >
                      <Download className="size-4" aria-hidden /> PDF
                    </Button>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      ) : null}

      {choice && billing.data ? (
        <CheckoutDialog
          workspaceId={ws.id}
          plan={choice}
          catalog={pricing.data}
          overview={billing.data}
          interval={interval}
          currency={currency}
          onClose={() => {
            setChoice(null);
          }}
        />
      ) : null}
    </div>
  );
}
