import {
  ADMIN_PAYMENT_SORTS,
  DEFAULT_COST_MODEL,
  MANUAL_METHODS,
  PAYMENT_METHOD_LABELS,
  PAYMENT_STATUSES,
  annualSavingPercent,
  billingSettingsSchema,
  estimatePlanCost,
  finalMonthlyUsdCents,
  formatMoney,
  quotePlan,
  type BillingInterval,
  type CostModel,
  type Currency,
  type ManualMethod,
  type PaymentMethod,
  type PaymentStatus,
  type PricingSettings,
} from '@taskforge/shared';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import {
  BadgePercent,
  Banknote,
  CheckCircle2,
  CircleAlert,
  Clock,
  ExternalLink,
  Receipt,
  Save,
  XCircle,
} from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Link } from 'react-router';
import { toast } from 'sonner';
import { WorkspaceBadge } from '@/components/brand';
import { StatTile } from '@/components/charts';
import { ServerDataTable } from '@/components/server-data-table';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Field, Input, Textarea } from '@/components/ui/input';
import { Card, ErrorState } from '@/components/ui/misc';
import { PageLoader } from '@/components/ui/spinner';
import { Switch } from '@/components/ui/switch';
import { api, errorMessage } from '@/lib/api';
import { formatBytes, planName } from '@/lib/plans';
import { supabase } from '@/lib/supabase';
import { tableQueryString, useTableParams } from '@/lib/table-params';
import { cn, formatDate, timeAgo } from '@/lib/utils';
import { PaymentStatusPill } from '../billing/status-pill';
import { AdminHeader, PlanBadge } from './admin-ui';
import { adminKeys, type AdminPlan, type Paged } from './hooks';

// -----------------------------------------------------------------------------
// Payments
// -----------------------------------------------------------------------------

export interface AdminPayment {
  id: string;
  createdAt: string;
  status: PaymentStatus;
  method: PaymentMethod;
  provider: string;
  reference: string | null;
  currency: Currency;
  amount: number;
  subtotal: number;
  tax: number;
  taxLabel: string | null;
  planCode: string;
  interval: BillingInterval;
  proofPath: string | null;
  payerNote: string | null;
  reviewNote: string | null;
  reviewedAt: string | null;
  reviewerName: string | null;
  periodEnd: string | null;
  workspaceId: string;
  workspaceName: string;
  slug: string;
  ownerEmail: string;
  ownerName: string | null;
}

const STATUS_LABELS: Record<PaymentStatus, string> = {
  pending: 'Started',
  awaiting_verification: 'Awaiting verification',
  succeeded: 'Paid',
  rejected: 'Not confirmed',
  failed: 'Failed',
  refunded: 'Refunded',
};

export function AdminPaymentsPage() {
  const [params, update] = useTableParams({
    sorts: ADMIN_PAYMENT_SORTS,
    defaultSort: 'created',
    filterKeys: ['status', 'method'],
  });
  const qs = tableQueryString(params);
  const q = useQuery({
    queryKey: adminKeys.payments(qs),
    placeholderData: keepPreviousData,
    queryFn: () => api<Paged<AdminPayment> & { awaiting: number }>(`/admin/payments?${qs}`),
  });
  const [reviewing, setReviewing] = useState<AdminPayment | null>(null);
  const awaiting = q.data?.awaiting;

  const columns: ColumnDef<AdminPayment>[] = [
    {
      id: 'created',
      header: 'Submitted',
      sortDescFirst: true,
      meta: { label: 'Submitted', className: 'whitespace-nowrap' },
      cell: ({ row }) => (
        <span title={new Date(row.original.createdAt).toLocaleString()}>
          <span className="block font-medium">{timeAgo(row.original.createdAt)}</span>
          <span className="block text-xs text-fg-muted">{formatDate(row.original.createdAt)}</span>
        </span>
      ),
    },
    {
      id: 'workspace',
      header: 'Workspace',
      enableHiding: false,
      meta: { label: 'Workspace' },
      cell: ({ row }) => (
        <Link
          to={`/admin/workspaces/${row.original.workspaceId}`}
          className="group flex items-center gap-3"
        >
          <WorkspaceBadge name={row.original.workspaceName} size="sm" />
          <span className="min-w-0">
            <span className="block max-w-48 truncate font-semibold group-hover:text-brand-700">
              {row.original.workspaceName}
            </span>
            <span className="block max-w-48 truncate text-xs text-fg-muted">
              {row.original.ownerEmail}
            </span>
          </span>
        </Link>
      ),
    },
    {
      id: 'plan',
      header: 'Plan',
      enableSorting: false,
      meta: { label: 'Plan' },
      cell: ({ row }) => (
        <span className="flex flex-col items-start gap-1">
          <PlanBadge code={row.original.planCode} />
          <span className="text-xs text-fg-muted">
            {row.original.interval === 'year' ? 'Yearly' : 'Monthly'}
          </span>
        </span>
      ),
    },
    {
      id: 'amount',
      header: 'Amount',
      meta: { label: 'Amount', className: 'whitespace-nowrap' },
      cell: ({ row }) => (
        <span>
          <span className="block font-semibold tabular-nums">
            {formatMoney(row.original.amount, row.original.currency)}
          </span>
          {row.original.tax > 0 ? (
            <span className="block text-xs text-fg-muted">
              incl. {row.original.taxLabel ?? 'tax'}{' '}
              {formatMoney(row.original.tax, row.original.currency)}
            </span>
          ) : null}
        </span>
      ),
    },
    {
      id: 'method',
      header: 'Method',
      enableSorting: false,
      meta: { label: 'Method' },
      cell: ({ row }) => (
        <span>
          <span className="block">{PAYMENT_METHOD_LABELS[row.original.method]}</span>
          {row.original.reference ? (
            <span className="block max-w-40 truncate font-mono text-xs text-fg-muted">
              {row.original.reference}
            </span>
          ) : null}
        </span>
      ),
    },
    {
      id: 'status',
      header: 'Status',
      meta: { label: 'Status' },
      cell: ({ row }) => <PaymentStatusPill status={row.original.status} />,
    },
    {
      id: 'actions',
      header: '',
      enableSorting: false,
      enableHiding: false,
      meta: { label: 'Actions', className: 'text-right' },
      cell: ({ row }) => (
        <Button
          size="sm"
          variant={row.original.status === 'awaiting_verification' ? 'primary' : 'secondary'}
          onClick={() => {
            setReviewing(row.original);
          }}
        >
          {row.original.status === 'awaiting_verification' ? 'Review' : 'Details'}
        </Button>
      ),
    },
  ];

  return (
    <div className="mx-auto max-w-7xl p-6 lg:p-8">
      <AdminHeader
        icon={Receipt}
        title="Payments"
        subtitle="Card payments are confirmed by Paddle automatically. Bank transfer, JazzCash and Easypaisa payments start the plan only after you approve them here."
        actions={
          <Button asChild variant="secondary">
            <Link to="/admin/billing">
              <BadgePercent aria-hidden /> Billing &amp; pricing
            </Link>
          </Button>
        }
      />
      <div className="mb-5 grid gap-4 sm:grid-cols-2">
        <button
          type="button"
          className="text-left"
          onClick={() => {
            update({ filters: { status: 'awaiting_verification', method: '' } });
          }}
        >
          <StatTile
            icon={<Clock />}
            accent="amber"
            tone={awaiting ? 'warning' : 'default'}
            label="Waiting for you"
            value={awaiting ?? '—'}
            hint="Click to show only these"
          />
        </button>
        <StatTile
          icon={<Banknote />}
          accent="emerald"
          label="Payments matching the filters"
          value={q.data?.total ?? '—'}
        />
      </div>
      {q.error ? <ErrorState error={errorMessage(q.error)} retry={() => void q.refetch()} /> : null}
      <ServerDataTable
        caption="Payments"
        columns={columns}
        data={q.data?.items ?? []}
        total={q.data?.total ?? 0}
        params={params}
        onChange={update}
        loading={q.isPending}
        fetching={q.isFetching && !q.isPending}
        getRowId={(p) => p.id}
        searchPlaceholder="Search workspace, owner email or reference…"
        facets={[
          {
            key: 'status',
            label: 'Status',
            options: PAYMENT_STATUSES.map((s) => ({ value: s, label: STATUS_LABELS[s] })),
          },
          {
            key: 'method',
            label: 'Method',
            options: ([...MANUAL_METHODS, 'card'] as const).map((m) => ({
              value: m,
              label: PAYMENT_METHOD_LABELS[m],
            })),
          },
        ]}
        empty="No payments match these filters."
      />
      {reviewing ? (
        <ReviewDialog
          payment={reviewing}
          onClose={() => {
            setReviewing(null);
          }}
        />
      ) : null}
    </div>
  );
}

function Detail({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <dt className="text-xs font-medium text-fg-muted">{label}</dt>
      <dd className="mt-0.5 text-sm">{children}</dd>
    </div>
  );
}

function ReceiptPreview({ path }: { path: string }) {
  const url = useQuery({
    queryKey: ['admin', 'payment-proof', path],
    staleTime: 4 * 60_000,
    queryFn: async () => {
      const { data, error } = await supabase.storage
        .from('payment-proofs')
        .createSignedUrl(path, 300);
      if (error) throw new Error(error.message);
      return data.signedUrl;
    },
  });
  const isImage = /\.(png|jpe?g|webp)$/i.test(path);
  if (url.isPending) return <p className="text-sm text-fg-muted">Loading receipt…</p>;
  if (url.isError) {
    return <p className="text-sm text-danger">The receipt could not be opened.</p>;
  }
  return (
    <div className="space-y-2">
      {isImage ? (
        <a href={url.data} target="_blank" rel="noreferrer">
          <img
            src={url.data}
            alt="Payment receipt"
            className="max-h-80 w-full rounded-xl border border-border bg-surface-muted object-contain"
          />
        </a>
      ) : null}
      <a
        href={url.data}
        target="_blank"
        rel="noreferrer"
        className="inline-flex items-center gap-1.5 text-sm font-medium text-brand-600 hover:underline"
      >
        <ExternalLink className="size-4" aria-hidden /> Open receipt in a new tab
      </a>
    </div>
  );
}

function ReviewDialog({ payment: p, onClose }: { payment: AdminPayment; onClose: () => void }) {
  const qc = useQueryClient();
  const [note, setNote] = useState('');
  const [rejecting, setRejecting] = useState(false);
  const canReview = p.status === 'awaiting_verification';
  const review = useMutation({
    mutationFn: (approve: boolean) =>
      api(`/admin/payments/${p.id}/review`, {
        method: 'POST',
        body: { approve, ...(note.trim() ? { note: note.trim() } : {}) },
      }),
    onSuccess: (_r, approve) => {
      void qc.invalidateQueries({ queryKey: ['admin', 'payments'] });
      void qc.invalidateQueries({ queryKey: adminKeys.overview });
      toast.success(
        approve
          ? `${planName(p.planCode)} started for ${p.workspaceName}. The owner has been emailed.`
          : 'Payment marked as not confirmed. The owner has been emailed the reason.',
      );
      onClose();
    },
    onError: (e) => toast.error(errorMessage(e)),
  });
  return (
    <Dialog
      open
      onOpenChange={(o) => {
        if (!o) onClose();
      }}
      size="lg"
      icon={<Receipt />}
      title={`${formatMoney(p.amount, p.currency)} from ${p.workspaceName}`}
      description={
        canReview
          ? 'Check that the money has arrived in your account with this reference before approving.'
          : `Status: ${STATUS_LABELS[p.status]}`
      }
      footer={
        canReview ? (
          rejecting ? (
            <>
              <Button
                variant="ghost"
                onClick={() => {
                  setRejecting(false);
                }}
              >
                Back
              </Button>
              <Button
                variant="danger"
                disabled={note.trim().length < 3 || review.isPending}
                onClick={() => {
                  review.mutate(false);
                }}
              >
                <XCircle aria-hidden /> Mark as not confirmed
              </Button>
            </>
          ) : (
            <>
              <Button
                variant="secondary"
                onClick={() => {
                  setRejecting(true);
                }}
              >
                Not received
              </Button>
              <Button
                disabled={review.isPending}
                onClick={() => {
                  review.mutate(true);
                }}
              >
                <CheckCircle2 aria-hidden /> Approve and start plan
              </Button>
            </>
          )
        ) : (
          <Button variant="secondary" onClick={onClose}>
            Close
          </Button>
        )
      }
    >
      <div className="space-y-5">
        <dl className="grid gap-4 sm:grid-cols-3">
          <Detail label="Plan">
            {planName(p.planCode)}, {p.interval === 'year' ? 'yearly' : 'monthly'}
          </Detail>
          <Detail label="Method">{PAYMENT_METHOD_LABELS[p.method]}</Detail>
          <Detail label="Reference">
            <span className="font-mono break-all">{p.reference ?? '—'}</span>
          </Detail>
          <Detail label="Price">{formatMoney(p.subtotal, p.currency)}</Detail>
          <Detail label={p.taxLabel ?? 'Tax'}>{formatMoney(p.tax, p.currency)}</Detail>
          <Detail label="Total">
            <strong>{formatMoney(p.amount, p.currency)}</strong>
          </Detail>
          <Detail label="Owner">
            {p.ownerName ? `${p.ownerName} · ` : ''}
            {p.ownerEmail}
          </Detail>
          <Detail label="Submitted">{new Date(p.createdAt).toLocaleString()}</Detail>
          {p.periodEnd ? <Detail label="Paid until">{formatDate(p.periodEnd)}</Detail> : null}
        </dl>
        {p.payerNote ? (
          <div className="rounded-xl bg-surface-muted p-3 text-sm">
            <p className="text-xs font-medium text-fg-muted">Note from the customer</p>
            <p className="mt-1 whitespace-pre-wrap">{p.payerNote}</p>
          </div>
        ) : null}
        {p.proofPath ? (
          <ReceiptPreview path={p.proofPath} />
        ) : p.method !== 'card' ? (
          <p className="text-sm text-fg-muted">No receipt was attached.</p>
        ) : null}
        {p.reviewNote || p.reviewedAt ? (
          <div className="rounded-xl border border-border p-3 text-sm">
            <p className="text-xs font-medium text-fg-muted">
              Reviewed{p.reviewerName ? ` by ${p.reviewerName}` : ''}
              {p.reviewedAt ? ` on ${new Date(p.reviewedAt).toLocaleString()}` : ''}
            </p>
            {p.reviewNote ? <p className="mt-1">{p.reviewNote}</p> : null}
          </div>
        ) : null}
        {canReview ? (
          <Field
            label={rejecting ? 'Reason (sent to the customer)' : 'Note (optional, kept in the log)'}
            {...(rejecting
              ? { hint: 'For example: no transfer with this reference arrived.' }
              : {})}
          >
            {(props) => (
              <Textarea
                {...props}
                rows={2}
                maxLength={500}
                value={note}
                onChange={(e) => {
                  setNote(e.target.value);
                }}
              />
            )}
          </Field>
        ) : null}
      </div>
    </Dialog>
  );
}

// -----------------------------------------------------------------------------
// Billing & pricing settings
// -----------------------------------------------------------------------------

interface AdminBillingSettings extends PricingSettings {
  graceDays: number;
  manualMethods: ManualMethod[];
  manualInstructions: string;
  sellerDetails: string;
  cardEnabled: boolean;
  costModel: CostModel;
  updatedAt: string;
  measuredAi: { requests: number; avgCostUsd: number };
  revenue30d: Partial<Record<Currency, number>>;
  paddle: { configured: boolean; environment: 'sandbox' | 'production' };
}

/** Form state: numbers are kept as typed text until saving. */
interface Draft {
  markupPercent: string;
  taxLabel: string;
  taxPercent: string;
  pkrPerUsd: string;
  annualMonthsCharged: string;
  graceDays: string;
  manualMethods: ManualMethod[];
  manualInstructions: string;
  sellerDetails: string;
  cardEnabled: boolean;
  cost: Record<keyof CostModel, string>;
  reason: string;
}

function toDraft(s: AdminBillingSettings): Draft {
  const cost = { ...DEFAULT_COST_MODEL, ...s.costModel };
  return {
    markupPercent: String(s.markupPercent),
    taxLabel: s.taxLabel,
    taxPercent: String(s.taxPercent),
    pkrPerUsd: String(s.pkrPerUsd),
    annualMonthsCharged: String(s.annualMonthsCharged),
    graceDays: String(s.graceDays),
    manualMethods: s.manualMethods,
    manualInstructions: s.manualInstructions,
    sellerDetails: s.sellerDetails,
    cardEnabled: s.cardEnabled,
    cost: Object.fromEntries(Object.entries(cost).map(([k, v]) => [k, String(v)])) as Draft['cost'],
    reason: '',
  };
}

function num(v: string): number {
  return v.trim() === '' ? Number.NaN : Number(v);
}

function fromDraft(d: Draft) {
  return {
    markupPercent: num(d.markupPercent),
    taxLabel: d.taxLabel,
    taxPercent: num(d.taxPercent),
    pkrPerUsd: num(d.pkrPerUsd),
    annualMonthsCharged: num(d.annualMonthsCharged),
    graceDays: num(d.graceDays),
    manualMethods: d.manualMethods,
    manualInstructions: d.manualInstructions,
    sellerDetails: d.sellerDetails,
    cardEnabled: d.cardEnabled,
    costModel: Object.fromEntries(
      Object.entries(d.cost).map(([k, v]) => [k, num(v)]),
    ) as unknown as CostModel,
    reason: d.reason,
  };
}

const COST_FIELDS: { key: keyof CostModel; label: string; hint: string; step: string }[] = [
  {
    key: 'fixedMonthlyUsd',
    label: 'Fixed hosting per month (USD)',
    hint: 'Supabase Pro $25 + Vercel Pro $20 by default',
    step: '1',
  },
  {
    key: 'aiRequestUsd',
    label: 'Cost of one AI request (USD)',
    hint: 'Average provider cost',
    step: '0.001',
  },
  {
    key: 'aiDocumentUsd',
    label: 'Extra cost of a document analysis (USD)',
    hint: 'Reading an attached file',
    step: '0.001',
  },
  {
    key: 'storageGbUsd',
    label: 'Storage per GB per month (USD)',
    hint: 'Beyond the 100 GB Supabase Pro includes',
    step: '0.001',
  },
  {
    key: 'paymentFeePercent',
    label: 'Card fee (%)',
    hint: 'Paddle: 5%',
    step: '0.1',
  },
  {
    key: 'paymentFeeFixedUsd',
    label: 'Card fee per payment (USD)',
    hint: 'Paddle: $0.50',
    step: '0.01',
  },
];

function usd(n: number): string {
  return `$${n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export function AdminBillingSettingsPage() {
  const q = useQuery({
    queryKey: adminKeys.billingSettings,
    queryFn: () => api<AdminBillingSettings>('/admin/billing-settings'),
  });
  const plans = useQuery({
    queryKey: adminKeys.plans,
    queryFn: () => api<AdminPlan[]>('/admin/plans'),
  });
  if (q.error) {
    return (
      <div className="p-8">
        <ErrorState error={errorMessage(q.error)} retry={() => void q.refetch()} />
      </div>
    );
  }
  if (!q.data) return <PageLoader />;
  return <BillingSettingsForm key={q.data.updatedAt} settings={q.data} plans={plans.data ?? []} />;
}

function BillingSettingsForm({
  settings,
  plans,
}: {
  settings: AdminBillingSettings;
  plans: AdminPlan[];
}) {
  const qc = useQueryClient();
  const [d, setD] = useState<Draft>(() => toDraft(settings));
  const set = <K extends keyof Draft>(key: K, value: Draft[K]) => {
    setD((prev) => ({ ...prev, [key]: value }));
  };
  const parsed = billingSettingsSchema.safeParse(fromDraft(d));
  const errors: Record<string, string> = {};
  if (!parsed.success) {
    for (const issue of parsed.error.issues) {
      const key = issue.path.join('.');
      errors[key] ??= issue.message;
    }
  }
  const value = fromDraft(d);
  const valid = (n: number) => Number.isFinite(n);
  const preview: PricingSettings = {
    markupPercent: valid(value.markupPercent) ? value.markupPercent : 0,
    taxLabel: value.taxLabel || 'Tax',
    taxPercent: valid(value.taxPercent) ? value.taxPercent : 0,
    pkrPerUsd: valid(value.pkrPerUsd) && value.pkrPerUsd > 0 ? value.pkrPerUsd : 1,
    annualMonthsCharged: valid(value.annualMonthsCharged)
      ? Math.min(12, Math.max(1, value.annualMonthsCharged))
      : 12,
  };
  const cost = Object.fromEntries(
    Object.entries(value.costModel).map(([k, v]: [string, number]) => [k, valid(v) ? v : 0]),
  ) as unknown as CostModel;

  const save = useMutation({
    mutationFn: () => {
      if (!parsed.success) throw new Error('Check the highlighted fields.');
      return api<AdminBillingSettings>('/admin/billing-settings', {
        method: 'PUT',
        body: parsed.data,
      });
    },
    onSuccess: (next) => {
      qc.setQueryData(adminKeys.billingSettings, next);
      void qc.invalidateQueries({ queryKey: ['pricing'] });
      toast.success('Billing settings saved. New prices apply to the next checkout.');
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  const numberField = (
    key: 'markupPercent' | 'taxPercent' | 'pkrPerUsd' | 'annualMonthsCharged' | 'graceDays',
    label: string,
    hint: string,
    step = '1',
  ) => (
    <Field label={label} hint={hint} error={errors[key]}>
      {(props) => (
        <Input
          {...props}
          type="number"
          inputMode="decimal"
          step={step}
          value={d[key]}
          onChange={(e) => {
            set(key, e.target.value);
          }}
        />
      )}
    </Field>
  );

  const priced = plans.filter((p) => p.monthlyPriceUsdCents !== null);
  const saving = annualSavingPercent(preview);

  return (
    <div className="mx-auto max-w-6xl space-y-6 p-6 lg:p-8">
      <AdminHeader
        icon={BadgePercent}
        title="Billing & pricing"
        subtitle="One markup applies to every plan's base price. Tax is added to bank, JazzCash and Easypaisa payments; Paddle adds tax for card payments itself."
        actions={
          <Button
            disabled={save.isPending || !parsed.success}
            onClick={() => {
              save.mutate();
            }}
          >
            <Save aria-hidden /> Save changes
          </Button>
        }
      />

      <div className="grid gap-4 sm:grid-cols-3">
        <StatTile
          icon={<Banknote />}
          accent="emerald"
          label="Paid in the last 30 days (USD)"
          value={formatMoney(settings.revenue30d.USD ?? 0, 'USD')}
        />
        <StatTile
          icon={<Banknote />}
          accent="sky"
          label="Paid in the last 30 days (PKR)"
          value={formatMoney(settings.revenue30d.PKR ?? 0, 'PKR')}
        />
        <StatTile
          icon={<Receipt />}
          accent="violet"
          label="Measured AI cost per request"
          value={settings.measuredAi.requests > 0 ? usd(settings.measuredAi.avgCostUsd) : '—'}
          hint={
            settings.measuredAi.requests > 0
              ? `Average of ${settings.measuredAi.requests.toLocaleString()} requests in 30 days`
              : 'No AI requests in the last 30 days'
          }
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="space-y-4">
          <h2 className="font-semibold">Prices</h2>
          <div className="grid gap-4 sm:grid-cols-2">
            {numberField(
              'markupPercent',
              'Markup on all plans (%)',
              'Added to every base price. Use a negative number for a discount.',
              '0.5',
            )}
            {numberField(
              'annualMonthsCharged',
              'Yearly plan charges (months)',
              saving > 0
                ? `Customers save ${String(saving)}% by paying yearly`
                : 'No yearly saving',
            )}
            {numberField(
              'pkrPerUsd',
              'Rupees per US dollar',
              'PKR prices are rounded to the nearest Rs 10',
              '0.01',
            )}
            {numberField(
              'graceDays',
              'Grace days after a period ends',
              'Then the workspace moves to Free limits; nothing is deleted',
            )}
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field
              label="Tax name"
              hint="Shown on invoices, e.g. Sales tax"
              error={errors.taxLabel}
            >
              {(props) => (
                <Input
                  {...props}
                  maxLength={40}
                  value={d.taxLabel}
                  onChange={(e) => {
                    set('taxLabel', e.target.value);
                  }}
                />
              )}
            </Field>
            {numberField(
              'taxPercent',
              'Tax on manual payments (%)',
              'Added on top of the price at checkout',
              '0.5',
            )}
          </div>
        </Card>

        <Card className="space-y-4">
          <h2 className="font-semibold">How customers pay</h2>
          <div className="flex items-start justify-between gap-4 rounded-xl border border-border p-3">
            <div className="text-sm">
              <p className="font-medium">Card payments (Paddle)</p>
              <p className="mt-0.5 text-fg-muted">
                {settings.paddle.configured ? (
                  <>
                    <CheckCircle2 className="mr-1 inline size-4 text-success" aria-hidden />
                    Connected ({settings.paddle.environment})
                  </>
                ) : (
                  <>
                    <CircleAlert className="mr-1 inline size-4 text-warning" aria-hidden />
                    Not set up on the server. Add the Paddle keys to the API environment first.
                  </>
                )}
              </p>
            </div>
            <Switch
              label="Accept card payments"
              checked={d.cardEnabled}
              disabled={!settings.paddle.configured && !d.cardEnabled}
              onChange={(v) => {
                set('cardEnabled', v);
              }}
            />
          </div>
          <fieldset className="space-y-2">
            <legend className="text-sm font-medium">Manual payment methods</legend>
            <div className="flex flex-wrap gap-2">
              {MANUAL_METHODS.map((m) => {
                const on = d.manualMethods.includes(m);
                return (
                  <label
                    key={m}
                    className={cn(
                      'flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-sm transition-colors',
                      on ? 'border-brand-500 bg-brand-500/5' : 'border-border',
                    )}
                  >
                    <input
                      type="checkbox"
                      className="accent-brand-600"
                      checked={on}
                      onChange={(e) => {
                        set(
                          'manualMethods',
                          e.target.checked
                            ? [...d.manualMethods, m]
                            : d.manualMethods.filter((x) => x !== m),
                        );
                      }}
                    />
                    {PAYMENT_METHOD_LABELS[m]}
                  </label>
                );
              })}
            </div>
          </fieldset>
          <Field
            label="Payment instructions"
            hint="Account title, IBAN, JazzCash or Easypaisa number. Shown at checkout."
            error={errors.manualInstructions}
          >
            {(props) => (
              <Textarea
                {...props}
                rows={4}
                maxLength={4000}
                value={d.manualInstructions}
                onChange={(e) => {
                  set('manualInstructions', e.target.value);
                }}
              />
            )}
          </Field>
          <Field
            label="Seller details on invoices"
            hint="Business name, address, tax number"
            error={errors.sellerDetails}
          >
            {(props) => (
              <Textarea
                {...props}
                rows={3}
                maxLength={1000}
                value={d.sellerDetails}
                onChange={(e) => {
                  set('sellerDetails', e.target.value);
                }}
              />
            )}
          </Field>
        </Card>
      </div>

      <Card className="overflow-hidden p-0">
        <div className="border-b border-border px-5 py-3.5">
          <h2 className="font-semibold">Price preview</h2>
          <p className="text-sm text-fg-muted">
            What customers will see with the settings above. Base prices are set per plan in{' '}
            <Link to="/admin/plans" className="text-brand-600 hover:underline">
              Plans &amp; limits
            </Link>
            .
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-surface-muted text-left text-xs text-fg-muted">
              <tr>
                <th className="px-5 py-2.5 font-medium">Plan</th>
                <th className="px-5 py-2.5 font-medium">Base / month</th>
                <th className="px-5 py-2.5 font-medium">Customer pays / month</th>
                <th className="px-5 py-2.5 font-medium">Per year</th>
                <th className="px-5 py-2.5 font-medium">PKR / month</th>
                <th className="px-5 py-2.5 font-medium">PKR with {preview.taxLabel}</th>
              </tr>
            </thead>
            <tbody>
              {plans.map((p) => {
                const m = quotePlan(p.monthlyPriceUsdCents, preview, 'month', 'USD', false);
                const y = quotePlan(p.monthlyPriceUsdCents, preview, 'year', 'USD', false);
                const pk = quotePlan(p.monthlyPriceUsdCents, preview, 'month', 'PKR', true);
                return (
                  <tr key={p.code} className="border-t border-border">
                    <td className="px-5 py-3">
                      <PlanBadge code={p.code} />
                    </td>
                    <td className="px-5 py-3 text-fg-muted tabular-nums">
                      {p.monthlyPriceUsdCents === null
                        ? 'On request'
                        : formatMoney(p.monthlyPriceUsdCents, 'USD')}
                    </td>
                    <td className="px-5 py-3 font-semibold tabular-nums">
                      {m ? formatMoney(m.subtotal, 'USD') : '—'}
                    </td>
                    <td className="px-5 py-3 tabular-nums">
                      {y ? formatMoney(y.subtotal, 'USD') : '—'}
                    </td>
                    <td className="px-5 py-3 tabular-nums">
                      {pk ? formatMoney(pk.subtotal, 'PKR') : '—'}
                    </td>
                    <td className="px-5 py-3 tabular-nums">
                      {pk ? formatMoney(pk.total, 'PKR') : '—'}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>

      <Card className="space-y-5">
        <div>
          <h2 className="font-semibold">Cost and margin</h2>
          <p className="text-sm text-fg-muted">
            The most one workspace can cost you in a month if it uses its whole AI allowance and
            storage, against the monthly price after markup. Most workspaces use far less.
          </p>
        </div>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {COST_FIELDS.map((f) => (
            <Field key={f.key} label={f.label} hint={f.hint} error={errors[`costModel.${f.key}`]}>
              {(props) => (
                <Input
                  {...props}
                  type="number"
                  inputMode="decimal"
                  step={f.step}
                  value={d.cost[f.key]}
                  onChange={(e) => {
                    set('cost', { ...d.cost, [f.key]: e.target.value });
                  }}
                />
              )}
            </Field>
          ))}
        </div>
        {settings.measuredAi.requests > 0 ? (
          <p className="rounded-xl bg-surface-muted p-3 text-sm">
            Your AI providers actually cost {usd(settings.measuredAi.avgCostUsd)} per request on
            average over the last 30 days, against {usd(cost.aiRequestUsd)} assumed here.
          </p>
        ) : null}
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-left text-xs text-fg-muted">
              <tr>
                <th className="py-2 pr-4 font-medium">Plan</th>
                <th className="py-2 pr-4 font-medium">AI</th>
                <th className="py-2 pr-4 font-medium">Documents</th>
                <th className="py-2 pr-4 font-medium">Storage</th>
                <th className="py-2 pr-4 font-medium">Card fee</th>
                <th className="py-2 pr-4 font-medium">Worst-case cost</th>
                <th className="py-2 pr-4 font-medium">Price</th>
                <th className="py-2 font-medium">Margin</th>
              </tr>
            </thead>
            <tbody>
              {priced.map((p) => {
                const e = p.entitlements as {
                  aiRequestsPerMonth: number | null;
                  aiDocumentAnalysesPerMonth: number | null;
                  storageBytes: number | null;
                };
                const price = finalMonthlyUsdCents(p.monthlyPriceUsdCents, preview);
                const est = estimatePlanCost(e, price, cost);
                const margin = est.marginUsd ?? 0;
                return (
                  <tr key={p.code} className="border-t border-border">
                    <td className="py-2.5 pr-4">
                      <PlanBadge code={p.code} />
                      <span className="mt-1 block text-xs text-fg-muted">
                        {e.aiRequestsPerMonth ?? '∞'} AI ·{' '}
                        {e.storageBytes === null ? '∞' : formatBytes(e.storageBytes)}
                      </span>
                    </td>
                    <td className="py-2.5 pr-4 tabular-nums">{usd(est.aiUsd)}</td>
                    <td className="py-2.5 pr-4 tabular-nums">{usd(est.documentsUsd)}</td>
                    <td className="py-2.5 pr-4 tabular-nums">{usd(est.storageUsd)}</td>
                    <td className="py-2.5 pr-4 tabular-nums">{usd(est.paymentFeeUsd)}</td>
                    <td className="py-2.5 pr-4 font-medium tabular-nums">{usd(est.totalUsd)}</td>
                    <td className="py-2.5 pr-4 tabular-nums">
                      {price === null ? '—' : usd(price / 100)}
                    </td>
                    <td
                      className={cn(
                        'py-2.5 font-semibold tabular-nums',
                        margin < 0 ? 'text-danger' : 'text-success',
                      )}
                    >
                      {price === 0 ? '—' : usd(margin)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <p className="text-sm text-fg-muted">
          Fixed hosting of {usd(cost.fixedMonthlyUsd)} a month is shared by all workspaces and is
          not in the per-plan figures.
          {(() => {
            const starter = priced.find((p) => p.code === 'starter');
            if (!starter) return null;
            const e = starter.entitlements as {
              aiRequestsPerMonth: number | null;
              aiDocumentAnalysesPerMonth: number | null;
              storageBytes: number | null;
            };
            const est = estimatePlanCost(
              e,
              finalMonthlyUsdCents(starter.monthlyPriceUsdCents, preview),
              cost,
            );
            const m = est.marginUsd ?? 0;
            return m > 0
              ? ` Even at full use, ${String(Math.ceil(cost.fixedMonthlyUsd / m))} Starter workspaces cover it.`
              : ' At full use, Starter does not cover its own costs: raise its price or lower its allowances.';
          })()}
        </p>
      </Card>

      <Card className="flex flex-wrap items-end gap-4">
        <div className="min-w-64 flex-1">
          <Field
            label="Reason for this change"
            hint="Kept in the audit log with the old and new values"
            error={d.reason ? errors.reason : undefined}
          >
            {(props) => (
              <Input
                {...props}
                maxLength={500}
                value={d.reason}
                onChange={(e) => {
                  set('reason', e.target.value);
                }}
              />
            )}
          </Field>
        </div>
        <Button
          disabled={save.isPending || !parsed.success}
          onClick={() => {
            save.mutate();
          }}
        >
          <Save aria-hidden /> Save changes
        </Button>
        <p className="w-full text-xs text-fg-muted">
          Last changed {timeAgo(settings.updatedAt)}. Changes apply to new checkouts and renewals;
          payments already submitted keep the price they were quoted.
        </p>
      </Card>
    </div>
  );
}
