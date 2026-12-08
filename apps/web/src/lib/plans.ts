import { DEFAULT_PLANS, PLAN_CODES, type Entitlements, type PlanCode } from '@taskforge/shared';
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
