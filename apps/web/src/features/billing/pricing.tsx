import {
  annualSavingPercent,
  formatMoney,
  quotePlan,
  type BillingInterval,
  type Currency,
  type Entitlements,
} from '@taskforge/shared';
import { Check, Sparkles } from 'lucide-react';
import type { ReactNode } from 'react';
import { formatBytes, formatLimit, type Plan, type PricingCatalog } from '@/lib/plans';
import { cn } from '@/lib/utils';

/** Limits enforced by the product today; nothing on the roadmap is listed. */
export function planFeatures(e: Entitlements): string[] {
  return [
    `${formatLimit(e.maxMembers)} seats`,
    `${formatLimit(e.maxProjects)} projects`,
    `${formatLimit(e.maxActiveTasks)} active tasks`,
    `${formatBytes(e.storageBytes)} file storage`,
    `${formatLimit(e.aiRequestsPerMonth)} AI requests / month`,
    `${formatLimit(e.aiDocumentAnalysesPerMonth)} AI document analyses / month`,
    `${formatLimit(e.importsPerMonth)} imports · ${formatLimit(e.exportsPerMonth)} exports / month`,
    e.activityRetentionDays === null
      ? 'Unlimited activity history'
      : `${String(e.activityRetentionDays)} days of activity history`,
  ];
}

export const INCLUDED_EVERYWHERE =
  'Every plan includes boards, sprints, the AI assistant, files, dashboards, import and export.';

function Segmented<T extends string>({
  value,
  onChange,
  options,
  label,
}: {
  value: T;
  onChange: (v: T) => void;
  options: { value: T; label: ReactNode }[];
  label: string;
}) {
  return (
    <div
      role="radiogroup"
      aria-label={label}
      className="inline-flex rounded-xl border border-border bg-surface-raised p-1 shadow-xs"
    >
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={value === o.value}
          onClick={() => {
            onChange(o.value);
          }}
          className={cn(
            'rounded-lg px-3.5 py-1.5 text-sm font-medium transition-all',
            value === o.value
              ? 'bg-gradient-to-b from-brand-500 to-brand-600 text-white shadow-sm'
              : 'text-fg-muted hover:text-fg',
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function PricingControls({
  catalog,
  interval,
  currency,
  onInterval,
  onCurrency,
}: {
  catalog: PricingCatalog;
  interval: BillingInterval;
  currency: Currency;
  onInterval: (v: BillingInterval) => void;
  onCurrency: (v: Currency) => void;
}) {
  const saving = annualSavingPercent(catalog.settings);
  return (
    <div className="flex flex-wrap items-center justify-center gap-3">
      <Segmented
        label="Billing period"
        value={interval}
        onChange={onInterval}
        options={[
          { value: 'month', label: 'Monthly' },
          {
            value: 'year',
            label: (
              <span className="flex items-center gap-1.5">
                Yearly
                {saving > 0 ? (
                  <span className="rounded-full bg-success px-1.5 text-[11px] font-semibold text-white">
                    −{saving}%
                  </span>
                ) : null}
              </span>
            ),
          },
        ]}
      />
      <Segmented
        label="Currency"
        value={currency}
        onChange={onCurrency}
        options={[
          { value: 'USD', label: 'USD $' },
          { value: 'PKR', label: 'PKR Rs' },
        ]}
      />
    </div>
  );
}

/** "$12 / month", "$120 / year", or null for "on request". */
export function priceFor(
  plan: Plan,
  catalog: PricingCatalog,
  interval: BillingInterval,
  currency: Currency,
) {
  return quotePlan(plan.monthlyPriceUsdCents, catalog.settings, interval, currency, false);
}

export function PricingCards({
  catalog,
  interval,
  currency,
  currentPlan,
  action,
  featured = 'professional',
}: {
  catalog: PricingCatalog;
  interval: BillingInterval;
  currency: Currency;
  currentPlan?: string;
  /** Renders the button at the bottom of each card. */
  action: (plan: Plan) => ReactNode;
  featured?: string;
}) {
  const { taxPercent, taxLabel } = catalog.settings;
  return (
    <div className="space-y-4">
      <div
        className={cn(
          'grid gap-5 sm:grid-cols-2',
          catalog.plans.length >= 4 ? 'lg:grid-cols-4' : 'lg:grid-cols-3',
        )}
      >
        {catalog.plans.map((p, i) => {
          const q = priceFor(p, catalog, interval, currency);
          const hot = p.code === featured;
          const current = p.code === currentPlan;
          const perMonth =
            q && interval === 'year' && q.subtotal > 0
              ? formatMoney(
                  currency === 'PKR'
                    ? Math.round(q.subtotal / 12 / 100) * 100
                    : Math.round(q.subtotal / 12),
                  currency,
                )
              : null;
          return (
            <div
              key={p.code}
              style={{ animationDelay: `${String(i * 70)}ms` }}
              className={cn(
                'animate-fade-up relative flex flex-col rounded-2xl border bg-surface-raised p-6 transition-all duration-300 hover:-translate-y-1 hover:shadow-[var(--shadow-soft)]',
                hot ? 'border-brand-500 shadow-[var(--shadow-glow)]' : 'border-border',
                current && 'ring-2 ring-success/50',
              )}
            >
              {hot ? (
                <span className="absolute -top-3 left-6 inline-flex items-center gap-1 rounded-full bg-gradient-to-r from-brand-600 to-accent-500 px-2.5 py-0.5 text-xs font-semibold text-white">
                  <Sparkles className="size-3" aria-hidden /> Most popular
                </span>
              ) : null}
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-semibold">{p.name}</h3>
                {current ? (
                  <span className="rounded-full bg-success/15 px-2 py-0.5 text-xs font-semibold text-success">
                    Current
                  </span>
                ) : null}
              </div>
              <div className="mt-3 min-h-[4.5rem]">
                {q === null ? (
                  <p className="text-3xl font-semibold tracking-tight">Custom</p>
                ) : (
                  <p className="flex items-baseline gap-1">
                    <span
                      key={`${interval}-${currency}`}
                      className="animate-fade-up text-3xl font-semibold tracking-tight"
                    >
                      {formatMoney(q.subtotal, currency)}
                    </span>
                    {q.subtotal > 0 ? (
                      <span className="text-sm text-fg-muted">
                        / {interval === 'year' ? 'year' : 'month'}
                      </span>
                    ) : null}
                  </p>
                )}
                <p className="mt-1 text-xs text-fg-muted">
                  {q === null
                    ? 'Limits and price agreed with you'
                    : q.subtotal === 0
                      ? 'Free forever, no card needed'
                      : perMonth
                        ? `${perMonth} a month, billed yearly · per workspace`
                        : 'per workspace'}
                </p>
              </div>
              <ul className="mt-4 flex-1 space-y-2 text-sm">
                {planFeatures(p.entitlements).map((f) => (
                  <li key={f} className="flex gap-2">
                    <Check className="mt-0.5 size-4 shrink-0 text-success" aria-hidden />
                    <span>{f}</span>
                  </li>
                ))}
              </ul>
              <div className="mt-6">{action(p)}</div>
            </div>
          );
        })}
      </div>
      <p className="text-center text-xs text-fg-muted">
        {INCLUDED_EVERYWHERE}
        {currency === 'PKR'
          ? ` PKR prices use Rs ${catalog.settings.pkrPerUsd.toLocaleString()} per US dollar.`
          : ''}
        {taxPercent > 0
          ? ` ${taxLabel} (${String(taxPercent)}%) is added to bank, JazzCash and Easypaisa payments; card payments include the tax for your country.`
          : ''}{' '}
        Changing plans never deletes your data.
      </p>
    </div>
  );
}
