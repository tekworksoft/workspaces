import {
  DEFAULT_PLANS,
  DEFAULT_PRICING_SETTINGS,
  PLAN_CODES,
  type Entitlements,
  type ManualMethod,
  type PlanCode,
  type PricingSettings,
} from '@taskforge/shared';
import { useQuery } from '@tanstack/react-query';
import { qk } from './query';
import { supabase } from './supabase';

export interface Plan {
  code: string;
  name: string;
  monthlyPriceUsdCents: number | null;
  entitlements: Entitlements;
}

/** Plans are administered in the database; public, active plans are readable by anyone. */
export function usePlans() {
  return useQuery({
    queryKey: qk.plans,
    staleTime: 5 * 60_000,
    queryFn: async (): Promise<Plan[]> => {
      const { data, error } = await supabase
        .from('subscription_plans')
        .select('code, name, monthly_price_usd_cents, entitlements')
        .order('sort_order');
      if (error) throw new Error(error.message);
      return (
        data as {
          code: string;
          name: string;
          monthly_price_usd_cents: number | null;
          entitlements: Entitlements;
        }[]
      ).map((p) => ({
        code: p.code,
        name: p.name,
        monthlyPriceUsdCents: p.monthly_price_usd_cents,
        entitlements: p.entitlements,
      }));
    },
  });
}

export interface PricingCatalog {
  settings: PricingSettings & { cardEnabled: boolean; manualMethods: ManualMethod[] };
  plans: Plan[];
}

/**
 * Public plans plus the platform pricing settings (markup, tax, PKR rate). Prices
 * shown to customers are always computed from these with the shared formula.
 */
export function usePricing() {
  return useQuery({
    queryKey: qk.pricing,
    staleTime: 5 * 60_000,
    queryFn: async (): Promise<PricingCatalog> => {
      const res: { data: unknown; error: { message: string } | null } =
        await supabase.rpc('pricing_catalog');
      if (res.error) throw new Error(res.error.message);
      const v = res.data as {
        settings: Record<string, unknown> | null;
        plans: Plan[];
      };
      const s = v.settings ?? {};
      const n = (value: unknown, fallback: number) =>
        typeof value === 'number' || typeof value === 'string' ? Number(value) : fallback;
      return {
        settings: {
          markupPercent: n(s.markupPercent, DEFAULT_PRICING_SETTINGS.markupPercent),
          taxLabel: typeof s.taxLabel === 'string' ? s.taxLabel : DEFAULT_PRICING_SETTINGS.taxLabel,
          taxPercent: n(s.taxPercent, 0),
          pkrPerUsd: n(s.pkrPerUsd, DEFAULT_PRICING_SETTINGS.pkrPerUsd),
          annualMonthsCharged: n(
            s.annualMonthsCharged,
            DEFAULT_PRICING_SETTINGS.annualMonthsCharged,
          ),
          cardEnabled: s.cardEnabled === true,
          manualMethods: Array.isArray(s.manualMethods)
            ? (s.manualMethods as PricingCatalog['settings']['manualMethods'])
            : [],
        },
        plans: v.plans,
      };
    },
  });
}

export function isPlanCode(code: string): code is PlanCode {
  return (PLAN_CODES as readonly string[]).includes(code);
}

export function planName(code: string): string {
  return isPlanCode(code) ? DEFAULT_PLANS[code].name : code;
}

export function formatPrice(cents: number | null): string {
  if (cents === null) return 'Custom';
  if (cents === 0) return '$0';
  return `$${(cents / 100).toFixed(cents % 100 === 0 ? 0 : 2)}`;
}

export function formatLimit(value: number | null, unit = ''): string {
  return value === null ? 'Unlimited' : `${value.toLocaleString()}${unit}`;
}

export function formatBytes(bytes: number | null): string {
  if (bytes === null) return 'Unlimited';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 ** 2) return `${Math.round(bytes / 1024)} KB`;
  if (bytes < 1024 ** 3) return `${Math.round((bytes / 1024 ** 2) * 10) / 10} MB`;
  return `${Math.round((bytes / 1024 ** 3) * 10) / 10} GB`;
}
