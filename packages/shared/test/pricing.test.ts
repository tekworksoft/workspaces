import { describe, expect, it } from 'vitest';
import {
  DEFAULT_COST_MODEL,
  DEFAULT_PLANS,
  annualSavingPercent,
  estimatePlanCost,
  finalMonthlyUsdCents,
  formatMoney,
  quotePlan,
  usdCentsToPkrMinor,
} from '../src/index.js';

const settings = {
  markupPercent: 0,
  taxLabel: 'GST',
  taxPercent: 0,
  pkrPerUsd: 280,
  annualMonthsCharged: 10,
};

describe('pricing', () => {
  it('applies the markup to the base price, and leaves custom prices alone', () => {
    expect(finalMonthlyUsdCents(1200, { markupPercent: 25 })).toBe(1500);
    expect(finalMonthlyUsdCents(1200, { markupPercent: -50 })).toBe(600);
    expect(finalMonthlyUsdCents(null, { markupPercent: 25 })).toBeNull();
    expect(finalMonthlyUsdCents(0, { markupPercent: 25 })).toBe(0);
  });

  it('converts to PKR rounded to 10 rupees and charges 10 months for a year', () => {
    expect(usdCentsToPkrMinor(1200, 280)).toBe(336_000);
    expect(usdCentsToPkrMinor(999, 278.5)).toBe(278_000);
    expect(quotePlan(1200, settings, 'year', 'USD', false)?.total).toBe(12_000);
    expect(annualSavingPercent(settings)).toBe(17);
  });

  it('adds tax as a separate line only when asked', () => {
    const q = quotePlan(1200, { ...settings, taxPercent: 18 }, 'month', 'PKR', true);
    expect(q).toMatchObject({ subtotal: 336_000, tax: 60_500, total: 396_500, taxPercent: 18 });
    expect(quotePlan(1200, { ...settings, taxPercent: 18 }, 'month', 'USD', false)?.tax).toBe(0);
    expect(quotePlan(null, settings, 'month', 'USD', true)).toBeNull();
  });

  it('formats money', () => {
    expect(formatMoney(1200, 'USD')).toBe('$12');
    expect(formatMoney(1080, 'USD')).toBe('$10.80');
    expect(formatMoney(336_000, 'PKR')).toBe('Rs 3,360');
  });

  it('estimates worst-case cost and margin per plan', () => {
    const pro = DEFAULT_PLANS.professional;
    const est = estimatePlanCost(pro.entitlements, pro.monthlyPriceUsdCents, DEFAULT_COST_MODEL);
    // 450 AI requests x $0.04 + 80 documents x $0.06 + 25 GB x $0.021 + 5% + $0.50 of $39
    expect(est.aiUsd).toBeCloseTo(18);
    expect(est.documentsUsd).toBeCloseTo(4.8);
    expect(est.storageUsd).toBeCloseTo(0.525);
    expect(est.paymentFeeUsd).toBeCloseTo(2.45);
    expect(est.marginUsd).toBeGreaterThan(10);
    // Every paid default plan covers its own worst case.
    for (const plan of Object.values(DEFAULT_PLANS)) {
      const e = estimatePlanCost(plan.entitlements, plan.monthlyPriceUsdCents, DEFAULT_COST_MODEL);
      if (plan.monthlyPriceUsdCents) expect(e.marginUsd).toBeGreaterThan(0);
    }
  });
});
