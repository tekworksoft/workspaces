import type { BillingInterval, Currency } from '@taskforge/shared';
import { useState } from 'react';
import { Link } from 'react-router';
import { Skeleton } from '@/components/ui/skeleton';
import { usePricing, type Plan } from '@/lib/plans';
import { cn } from '@/lib/utils';
import { PricingCards, PricingControls } from './pricing';

const SIGN_UP = '/sign-up?next=%2Fnew';
const SALES_EMAIL: string | undefined = import.meta.env.VITE_SALES_EMAIL;

/**
 * Prices as the database computes them (base price, markup, PKR rate and yearly
 * discount all come from the Super Admin's billing settings), for visitors who
 * are not signed in.
 */
export function PublicPricing({ featured = 'professional' }: { featured?: string }) {
  const pricing = usePricing();
  const [interval, setInterval] = useState<BillingInterval>('month');
  const [currency, setCurrency] = useState<Currency>('USD');

  if (pricing.isPending) {
    return (
      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4" aria-busy="true">
        {[0, 1, 2, 3].map((i) => (
          <Skeleton key={i} className="h-96 rounded-2xl" />
        ))}
      </div>
    );
  }
  if (pricing.isError) {
    return (
      <div className="rounded-2xl border border-border p-8 text-center">
        <p className="text-fg-muted">Prices could not be loaded right now.</p>
        <button
          type="button"
          onClick={() => void pricing.refetch()}
          className="mt-4 rounded-lg border border-border px-4 py-2 text-sm font-medium hover:bg-surface-muted"
        >
          Try again
        </button>
      </div>
    );
  }

  const action = (p: Plan) => {
    const hot = p.code === featured;
    if (p.monthlyPriceUsdCents === null) {
      return SALES_EMAIL ? (
        <a
          href={`mailto:${SALES_EMAIL}?subject=${encodeURIComponent(`TaskForge ${p.name}`)}`}
          className="block rounded-lg border border-border py-2.5 text-center text-sm font-medium transition-colors hover:border-brand-300 hover:bg-surface-muted"
        >
          Contact sales
        </a>
      ) : (
        <p className="py-2.5 text-center text-sm text-fg-muted">Available on request</p>
      );
    }
    return (
      <Link
        to={SIGN_UP}
        className={cn(
          'block rounded-lg py-2.5 text-center text-sm font-medium transition-colors',
          hot
            ? 'bg-gradient-to-b from-brand-500 to-brand-600 text-white hover:to-brand-700'
            : 'border border-border hover:border-brand-300 hover:bg-surface-muted',
        )}
      >
        {p.monthlyPriceUsdCents === 0 ? 'Start free' : 'Start free, upgrade later'}
      </Link>
    );
  };

  return (
    <div className="space-y-8">
      <PricingControls
        catalog={pricing.data}
        interval={interval}
        currency={currency}
        onInterval={setInterval}
        onCurrency={setCurrency}
      />
      <PricingCards
        catalog={pricing.data}
        interval={interval}
        currency={currency}
        featured={featured}
        action={action}
      />
    </div>
  );
}
