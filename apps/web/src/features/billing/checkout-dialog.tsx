import {
  PAYMENT_METHOD_LABELS,
  formatMoney,
  quotePlan,
  type BillingInterval,
  type Currency,
  type PaymentMethod,
} from '@taskforge/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Building2,
  CheckCircle2,
  CreditCard,
  FileUp,
  Loader2,
  ShieldCheck,
  Smartphone,
  Wallet,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Field, Input, NativeSelect, Textarea } from '@/components/ui/input';
import { api, errorMessage } from '@/lib/api';
import { env } from '@/lib/env';
import type { Plan, PricingCatalog } from '@/lib/plans';
import { qk } from '@/lib/query';
import { supabase } from '@/lib/supabase';
import { cn } from '@/lib/utils';
import { useBilling, type BillingOverview } from './billing-api';
import { openPaddleCheckout } from './paddle-js';

const METHOD_ICONS: Record<PaymentMethod, typeof CreditCard> = {
  card: CreditCard,
  bank_transfer: Building2,
  jazzcash: Smartphone,
  easypaisa: Wallet,
};

const PROOF_TYPES = ['image/png', 'image/jpeg', 'image/webp', 'application/pdf'];
const PROOF_MAX = 5 * 1024 * 1024;

const ERRORS: Record<string, string> = {
  PAYMENT_ALREADY_PENDING:
    'A payment for this workspace is already waiting for verification. We will confirm it shortly.',
  REFERENCE_ALREADY_USED: 'That reference number has already been submitted.',
  METHOD_NOT_AVAILABLE: 'That payment method is not available right now.',
  CARD_PAYMENTS_DISABLED: 'Card payments are switched off right now.',
  CARD_PAYMENTS_NOT_CONFIGURED: 'Card payments are not set up on this installation yet.',
};
const message = (err: unknown) => {
  const code = (err as { code?: string }).code;
  return (code && ERRORS[code]) ?? errorMessage(err);
};

function Row({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className={cn('flex justify-between gap-4', strong && 'text-base font-semibold')}>
      <span className={strong ? undefined : 'text-fg-muted'}>{label}</span>
      <span className="tabular-nums">{value}</span>
    </div>
  );
}

export function CheckoutDialog({
  workspaceId,
  plan,
  catalog,
  overview,
  interval: initialInterval,
  currency: initialCurrency,
  onClose,
}: {
  workspaceId: string;
  plan: Plan;
  catalog: PricingCatalog;
  overview: BillingOverview;
  interval: BillingInterval;
  currency: Currency;
  onClose: () => void;
}) {
  const qc = useQueryClient();
  const cardReady = overview.cardEnabled && Boolean(env.VITE_PADDLE_CLIENT_TOKEN);
  const methods: PaymentMethod[] = [
    ...(cardReady ? (['card'] as const) : []),
    ...overview.manualMethods,
  ];
  const [method, setMethod] = useState<PaymentMethod | undefined>(methods[0]);
  const [interval, setInterval] = useState(initialInterval);
  const [currency, setCurrency] = useState<Currency>(initialCurrency);
  const [reference, setReference] = useState('');
  const [note, setNote] = useState('');
  const [proof, setProof] = useState<File | null>(null);
  const [error, setError] = useState<string>();
  const [waitingForPaddle, setWaitingForPaddle] = useState(false);

  const isCard = method === 'card';
  // Paddle charges in USD and adds the buyer's tax itself.
  const effectiveCurrency: Currency = isCard ? 'USD' : currency;
  const quote = quotePlan(
    plan.monthlyPriceUsdCents,
    catalog.settings,
    interval,
    effectiveCurrency,
    !isCard,
  );

  // After Paddle's checkout completes, wait for the webhook to activate the plan.
  const poll = useBilling(workspaceId, waitingForPaddle, waitingForPaddle);
  const activated = waitingForPaddle && poll.data?.subscription.effectivePlanCode === plan.code;
  useEffect(() => {
    if (activated) {
      toast.success(`${plan.name} is active. Thank you!`);
      void qc.invalidateQueries();
    }
  }, [activated, plan.name, qc]);

  const manual = useMutation({
    mutationFn: async () => {
      if (!method || isCard) throw new Error('Choose how you paid');
      let proofPath: string | undefined;
      if (proof) {
        const safe = proof.name.replace(/[^\w.-]+/g, '_').slice(-80);
        proofPath = `${workspaceId}/${crypto.randomUUID()}-${safe}`;
        const up = await supabase.storage
          .from('payment-proofs')
          .upload(proofPath, proof, { contentType: proof.type, upsert: false });
        if (up.error) throw new Error(`Receipt upload failed: ${up.error.message}`);
      }
      return api(`/workspaces/${workspaceId}/billing/manual-payments`, {
        method: 'POST',
        body: {
          planCode: plan.code,
          interval,
          currency,
          method,
          reference: reference.trim(),
          ...(proofPath ? { proofPath } : {}),
          ...(note.trim() ? { note: note.trim() } : {}),
        },
      });
    },
    onSuccess: () => {
      toast.success('Payment details sent. We will email you once it is verified.');
      void qc.invalidateQueries({ queryKey: qk.billing(workspaceId) });
      onClose();
    },
    onError: (err) => {
      setError(message(err));
    },
  });

  const card = useMutation({
    mutationFn: async () => {
      const token = env.VITE_PADDLE_CLIENT_TOKEN;
      if (!token) throw new Error('Card payments are not set up on this installation yet.');
      const res = await api<{ transactionId: string; environment: 'sandbox' | 'production' }>(
        `/workspaces/${workspaceId}/billing/card-checkout`,
        { method: 'POST', body: { planCode: plan.code, interval } },
      );
      await openPaddleCheckout({
        token,
        environment: res.environment,
        transactionId: res.transactionId,
        onEvent: (e) => {
          if (e.name === 'checkout.completed') setWaitingForPaddle(true);
        },
      });
    },
    onError: (err) => {
      setError(message(err));
    },
  });

  const proofError =
    proof && !PROOF_TYPES.includes(proof.type)
      ? 'Upload a PNG, JPG, WebP or PDF file.'
      : proof && proof.size > PROOF_MAX
        ? 'The receipt must be 5 MB or smaller.'
        : undefined;

  if (waitingForPaddle) {
    return (
      <Dialog
        open
        onOpenChange={(o) => {
          if (!o) onClose();
        }}
        title={activated ? 'You are all set' : 'Confirming your payment'}
        icon={
          activated ? (
            <CheckCircle2 className="size-5" />
          ) : (
            <Loader2 className="size-5 animate-spin" />
          )
        }
        tone={activated ? 'success' : 'brand'}
        size="sm"
        footer={<Button onClick={onClose}>{activated ? 'Done' : 'Close'}</Button>}
      >
        <p className="text-sm text-fg-muted">
          {activated
            ? `${plan.name} is now active for this workspace. Your invoice is on this page.`
            : 'Paddle has taken your payment. The plan switches on as soon as Paddle confirms it to us, usually within a minute. You can close this window.'}
        </p>
      </Dialog>
    );
  }

  return (
    <Dialog
      open
      onOpenChange={(o) => {
        if (!o) onClose();
      }}
      size="lg"
      title={`Upgrade to ${plan.name}`}
      description="Your plan is switched on after the payment is confirmed. Nothing in your workspace changes until then."
      icon={<ShieldCheck className="size-5" />}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          {isCard ? (
            <Button
              loading={card.isPending}
              disabled={!quote}
              onClick={() => {
                setError(undefined);
                card.mutate();
              }}
            >
              <CreditCard className="size-4" aria-hidden /> Pay{' '}
              {quote ? formatMoney(quote.total, 'USD') : ''} by card
            </Button>
          ) : (
            <Button
              loading={manual.isPending}
              disabled={!method || reference.trim().length < 3 || Boolean(proofError) || !quote}
              onClick={() => {
                setError(undefined);
                manual.mutate();
              }}
            >
              I have paid. Send for verification
            </Button>
          )}
        </>
      }
    >
      <div className="space-y-5">
        {methods.length === 0 ? (
          <p className="rounded-xl border border-warning/40 bg-warning/10 p-3 text-sm">
            No payment method is available yet. Please contact us to upgrade.
          </p>
        ) : (
          <div>
            <p className="mb-2 text-sm font-medium">How would you like to pay?</p>
            <div
              role="radiogroup"
              aria-label="Payment method"
              className="grid gap-2 sm:grid-cols-2"
            >
              {methods.map((m) => {
                const Icon = METHOD_ICONS[m];
                return (
                  <button
                    key={m}
                    type="button"
                    role="radio"
                    aria-checked={method === m}
                    onClick={() => {
                      setMethod(m);
                    }}
                    className={cn(
                      'flex items-center gap-3 rounded-xl border p-3 text-left text-sm transition-all',
                      method === m
                        ? 'border-brand-500 bg-brand-50 shadow-sm dark:bg-brand-500/10'
                        : 'border-border hover:border-brand-300',
                    )}
                  >
                    <span className="flex size-9 items-center justify-center rounded-lg bg-surface-muted">
                      <Icon className="size-4 text-brand-600" aria-hidden />
                    </span>
                    <span>
                      <span className="block font-medium">{PAYMENT_METHOD_LABELS[m]}</span>
                      <span className="block text-xs text-fg-muted">
                        {m === 'card'
                          ? 'Instant · USD · secure checkout by Paddle'
                          : 'Confirmed by our team, usually within a working day'}
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Billing period">
            {(p) => (
              <NativeSelect
                {...p}
                value={interval}
                onChange={(e) => {
                  setInterval(e.target.value as BillingInterval);
                }}
              >
                <option value="month">Monthly</option>
                <option value="year">Yearly</option>
              </NativeSelect>
            )}
          </Field>
          <Field label="Currency" hint={isCard ? 'Card payments are charged in USD.' : undefined}>
            {(p) => (
              <NativeSelect
                {...p}
                value={effectiveCurrency}
                disabled={isCard}
                onChange={(e) => {
                  setCurrency(e.target.value as Currency);
                }}
              >
                <option value="USD">US dollar (USD)</option>
                <option value="PKR">Pakistani rupee (PKR)</option>
              </NativeSelect>
            )}
          </Field>
        </div>

        {quote ? (
          <div className="space-y-1.5 rounded-xl border border-border bg-surface-muted/60 p-4 text-sm">
            <Row
              label={`${plan.name}, ${interval === 'year' ? '1 year' : '1 month'}`}
              value={formatMoney(quote.subtotal, effectiveCurrency)}
            />
            {isCard ? (
              <Row label="Tax" value="Added by Paddle for your country" />
            ) : quote.tax > 0 ? (
              <Row
                label={`${quote.taxLabel} (${String(quote.taxPercent)}%)`}
                value={formatMoney(quote.tax, effectiveCurrency)}
              />
            ) : null}
            <div className="border-t border-border pt-1.5">
              <Row
                strong
                label={isCard ? 'Total before tax' : 'Total to pay'}
                value={formatMoney(quote.total, effectiveCurrency)}
              />
            </div>
          </div>
        ) : null}

        {method && !isCard ? (
          <div className="space-y-4">
            <div className="rounded-xl border border-brand-200 bg-brand-50/60 p-4 text-sm dark:border-brand-500/30 dark:bg-brand-500/10">
              <p className="mb-1 font-medium">How to pay by {PAYMENT_METHOD_LABELS[method]}</p>
              <p className="whitespace-pre-wrap text-fg-muted">
                {overview.manualInstructions.trim() ||
                  'Our account details have not been published yet. Please contact us for them.'}
              </p>
              <p className="mt-2 text-xs text-fg-muted">
                Please send exactly{' '}
                {quote ? formatMoney(quote.total, effectiveCurrency) : 'the total'} and keep the
                transaction ID.
              </p>
            </div>
            <Field label="Transaction ID or reference" hint="As shown on your receipt or bank SMS.">
              {(p) => (
                <Input
                  {...p}
                  value={reference}
                  maxLength={120}
                  onChange={(e) => {
                    setReference(e.target.value);
                  }}
                  placeholder="e.g. IBFT 123456789"
                />
              )}
            </Field>
            <Field
              label="Receipt (optional)"
              error={proofError}
              hint="Screenshot or PDF, up to 5 MB."
            >
              {(p) => (
                <label
                  htmlFor={p.id}
                  className="flex cursor-pointer items-center gap-3 rounded-xl border border-dashed border-border p-3 text-sm hover:border-brand-400"
                >
                  <FileUp className="size-5 text-brand-600" aria-hidden />
                  <span className="truncate">{proof ? proof.name : 'Choose a file…'}</span>
                  <input
                    {...p}
                    type="file"
                    accept={PROOF_TYPES.join(',')}
                    className="sr-only"
                    onChange={(e) => {
                      setProof(e.target.files?.[0] ?? null);
                    }}
                  />
                </label>
              )}
            </Field>
            <Field label="Note for our team (optional)">
              {(p) => (
                <Textarea
                  {...p}
                  rows={2}
                  maxLength={1000}
                  value={note}
                  onChange={(e) => {
                    setNote(e.target.value);
                  }}
                />
              )}
            </Field>
          </div>
        ) : null}

        {error ? (
          <p role="alert" className="rounded-lg bg-danger/10 p-3 text-sm text-danger">
            {error}
          </p>
        ) : null}
      </div>
    </Dialog>
  );
}
