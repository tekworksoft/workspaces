import type { Entitlements } from './plans.js';

/**
 * Price calculation shared by the pricing page, checkout and the server.
 *
 * A plan's base price (set in Plans & limits) is adjusted by the platform-wide
 * markup, converted to PKR at the admin-set rate when needed, and multiplied
 * for annual billing. Tax is a separate line, added to manual payments only:
 * card payments go through Paddle, which charges the buyer's local tax itself.
 *
 * The database has the same formula (`app_private.plan_quote`); a database test
 * checks that both agree, and the database is authoritative for payments.
 */

export const CURRENCIES = ['USD', 'PKR'] as const;
export type Currency = (typeof CURRENCIES)[number];

export const BILLING_INTERVALS = ['month', 'year'] as const;
export type BillingInterval = (typeof BILLING_INTERVALS)[number];

export const MANUAL_METHODS = ['bank_transfer', 'jazzcash', 'easypaisa'] as const;
export type ManualMethod = (typeof MANUAL_METHODS)[number];
export type PaymentMethod = ManualMethod | 'card';

export const PAYMENT_METHOD_LABELS: Readonly<Record<PaymentMethod, string>> = {
  bank_transfer: 'Bank transfer',
  jazzcash: 'JazzCash',
  easypaisa: 'Easypaisa',
  card: 'Card (Paddle)',
};

/** The public part of the billing settings: everything the pricing page needs. */
export interface PricingSettings {
  markupPercent: number;
  taxLabel: string;
  taxPercent: number;
  pkrPerUsd: number;
  annualMonthsCharged: number;
}

export const DEFAULT_PRICING_SETTINGS: PricingSettings = {
  markupPercent: 0,
  taxLabel: 'Tax',
  taxPercent: 0,
  pkrPerUsd: 280,
  annualMonthsCharged: 10,
};

/** Monthly USD price after markup, in cents. `null` = price on request. */
export function finalMonthlyUsdCents(
  baseMonthlyUsdCents: number | null,
  settings: Pick<PricingSettings, 'markupPercent'>,
): number | null {
  if (baseMonthlyUsdCents === null) return null;
  return Math.max(0, Math.round((baseMonthlyUsdCents * (100 + settings.markupPercent)) / 100));
}

/** USD cents to PKR paisa, rounded to the nearest 10 rupees. */
export function usdCentsToPkrMinor(usdCents: number, pkrPerUsd: number): number {
  const rupees = (usdCents / 100) * pkrPerUsd;
  return Math.round(rupees / 10) * 10 * 100;
}

export interface Quote {
  currency: Currency;
  interval: BillingInterval;
  /** Minor units (cents or paisa). */
  subtotal: number;
  tax: number;
  total: number;
  taxLabel: string;
  taxPercent: number;
  markupPercent: number;
}

/**
 * The amount for one billing period. `withTax` adds the admin's tax line, which
 * applies to manual payments only.
 */
export function quotePlan(
  baseMonthlyUsdCents: number | null,
  settings: PricingSettings,
  interval: BillingInterval,
  currency: Currency,
  withTax: boolean,
): Quote | null {
  const monthly = finalMonthlyUsdCents(baseMonthlyUsdCents, settings);
  if (monthly === null) return null;
  const months = interval === 'year' ? settings.annualMonthsCharged : 1;
  const usd = monthly * months;
  const subtotal = currency === 'USD' ? usd : usdCentsToPkrMinor(usd, settings.pkrPerUsd);
  const rawTax = withTax ? (subtotal * settings.taxPercent) / 100 : 0;
  // Whole rupees for PKR, whole cents for USD.
  const tax = currency === 'PKR' ? Math.round(rawTax / 100) * 100 : Math.round(rawTax);
  return {
    currency,
    interval,
    subtotal,
    tax,
    total: subtotal + tax,
    taxLabel: settings.taxLabel,
    taxPercent: withTax ? settings.taxPercent : 0,
    markupPercent: settings.markupPercent,
  };
}

/** "$12", "$10.80", "Rs 3,360". */
export function formatMoney(minor: number, currency: Currency): string {
  if (currency === 'PKR') return `Rs ${Math.round(minor / 100).toLocaleString('en-US')}`;
  const dollars = minor / 100;
  return `$${dollars.toLocaleString('en-US', {
    minimumFractionDigits: minor % 100 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  })}`;
}

/** Percentage saved by paying yearly, e.g. 17 for 10 months charged out of 12. */
export function annualSavingPercent(
  settings: Pick<PricingSettings, 'annualMonthsCharged'>,
): number {
  return Math.round(((12 - settings.annualMonthsCharged) / 12) * 100);
}

// -----------------------------------------------------------------------------
// Cost model: what one workspace can cost the platform at full use of its plan.
// -----------------------------------------------------------------------------

export interface CostModel {
  /** Fixed hosting per month (e.g. Supabase Pro + Vercel Pro), in USD. */
  fixedMonthlyUsd: number;
  /** Average AI provider cost of one request, in USD. */
  aiRequestUsd: number;
  /** Extra AI cost of one document analysis, in USD. */
  aiDocumentUsd: number;
  /** File storage cost per GB per month, in USD. */
  storageGbUsd: number;
  /** Card payment fee: percentage plus a fixed amount per payment, in USD. */
  paymentFeePercent: number;
  paymentFeeFixedUsd: number;
}

/**
 * Defaults, checked December 2026:
 * - Supabase Pro $25/month (8 GB database, 100 GB file storage included).
 * - Vercel Pro $20/month per member (Hobby does not allow commercial use).
 * - About $0.021 per GB-month of file storage beyond Supabase's included amount.
 * - AI: about $0.04 per request with a large Claude model and typical task context;
 *   a document analysis adds up to about $0.06. Smaller models cost much less.
 * - Paddle: 5% + $0.50 per payment.
 * The Super Admin can change every figure; the actual average AI cost is shown
 * next to the estimate once there is usage.
 */
export const DEFAULT_COST_MODEL: CostModel = {
  fixedMonthlyUsd: 45,
  aiRequestUsd: 0.04,
  aiDocumentUsd: 0.06,
  storageGbUsd: 0.021,
  paymentFeePercent: 5,
  paymentFeeFixedUsd: 0.5,
};

export interface PlanCostEstimate {
  aiUsd: number;
  documentsUsd: number;
  storageUsd: number;
  paymentFeeUsd: number;
  totalUsd: number;
  /** Monthly price after markup minus the variable costs; `null` when not priced. */
  marginUsd: number | null;
}

const GB = 1024 ** 3;

/**
 * Worst case: every AI request, document analysis and byte of storage used.
 * Unlimited allowances are left out (they have no ceiling to estimate).
 */
export function estimatePlanCost(
  entitlements: Pick<
    Entitlements,
    'aiRequestsPerMonth' | 'aiDocumentAnalysesPerMonth' | 'storageBytes'
  >,
  finalMonthlyCents: number | null,
  cost: CostModel,
): PlanCostEstimate {
  const aiUsd = (entitlements.aiRequestsPerMonth ?? 0) * cost.aiRequestUsd;
  const documentsUsd = (entitlements.aiDocumentAnalysesPerMonth ?? 0) * cost.aiDocumentUsd;
  const storageUsd = ((entitlements.storageBytes ?? 0) / GB) * cost.storageGbUsd;
  const price = finalMonthlyCents === null ? null : finalMonthlyCents / 100;
  const paymentFeeUsd =
    price && price > 0 ? (price * cost.paymentFeePercent) / 100 + cost.paymentFeeFixedUsd : 0;
  const totalUsd = aiUsd + documentsUsd + storageUsd + paymentFeeUsd;
  return {
    aiUsd,
    documentsUsd,
    storageUsd,
    paymentFeeUsd,
    totalUsd,
    marginUsd: price === null ? null : price - totalUsd,
  };
}
