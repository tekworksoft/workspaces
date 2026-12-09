import { createHmac, timingSafeEqual } from 'node:crypto';
import { z } from 'zod';

/**
 * Minimal Paddle Billing client: creates a checkout transaction with an inline
 * (non-catalog) price, so the amount always equals TaskForge's own price after
 * markup, and verifies webhook signatures.
 *
 * Paddle is the merchant of record: it adds the buyer's local sales tax or VAT
 * itself, so the admin's tax line is not added to card payments.
 */

export interface PaddleConfig {
  apiKey: string;
  environment: 'sandbox' | 'production';
  /** A catalog product ("TaskForge subscription") the inline prices belong to. */
  productId: string;
}

export interface CheckoutRequest {
  workspaceId: string;
  planCode: string;
  planName: string;
  interval: 'month' | 'year';
  amountCents: number;
  userId: string;
  email: string;
}

const transactionResponse = z.object({ data: z.object({ id: z.string().min(1) }) });

export function paddleApiBase(env: PaddleConfig['environment']): string {
  return env === 'production' ? 'https://api.paddle.com' : 'https://sandbox-api.paddle.com';
}

/** The request body for POST /transactions. Exported for tests. */
export function transactionBody(config: PaddleConfig, req: CheckoutRequest) {
  const period = req.interval === 'year' ? 'yearly' : 'monthly';
  return {
    items: [
      {
        quantity: 1,
        price: {
          product_id: config.productId,
          name: `${req.planName} (${period})`,
          description: `TaskForge ${req.planName} plan, billed ${period}`,
          unit_price: { amount: String(req.amountCents), currency_code: 'USD' },
          billing_cycle: { interval: req.interval, frequency: 1 },
          tax_mode: 'account_setting',
        },
      },
    ],
    custom_data: {
      workspace_id: req.workspaceId,
      plan_code: req.planCode,
      interval: req.interval,
      user_id: req.userId,
    },
    customer: { email: req.email },
  };
}

export async function createCheckoutTransaction(
  config: PaddleConfig,
  req: CheckoutRequest,
  fetchImpl: typeof fetch = fetch,
): Promise<string> {
  const res = await fetchImpl(`${paddleApiBase(config.environment)}/transactions`, {
    method: 'POST',
    headers: {
      authorization: `Bearer ${config.apiKey}`,
      'content-type': 'application/json',
    },
    body: JSON.stringify(transactionBody(config, req)),
    signal: AbortSignal.timeout(15_000),
  });
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`Paddle rejected the checkout (${String(res.status)}): ${text.slice(0, 300)}`);
  }
  return transactionResponse.parse(await res.json()).data.id;
}

/**
 * Verifies `Paddle-Signature: ts=<unix>;h1=<hex>` over "<ts>:<raw body>" with the
 * notification destination's secret. Old timestamps are refused to limit replay;
 * processed event ids are also stored, so a replay inside the window is a no-op.
 */
export function verifyPaddleSignature(
  rawBody: Buffer,
  header: string | undefined,
  secret: string,
  now: number = Date.now(),
  toleranceSeconds = 300,
): boolean {
  if (!header || !secret) return false;
  const parts = new Map<string, string[]>();
  for (const piece of header.split(';')) {
    const [k, v] = piece.split('=', 2);
    if (!k || !v) continue;
    parts.set(k.trim(), [...(parts.get(k.trim()) ?? []), v.trim()]);
  }
  const ts = parts.get('ts')?.[0];
  const signatures = parts.get('h1') ?? [];
  if (!ts || !/^\d+$/.test(ts) || signatures.length === 0) return false;
  if (Math.abs(now / 1000 - Number(ts)) > toleranceSeconds) return false;
  const expected = createHmac('sha256', secret).update(`${ts}:`).update(rawBody).digest();
  return signatures.some((sig) => {
    if (!/^[0-9a-f]{64}$/i.test(sig)) return false;
    const given = Buffer.from(sig, 'hex');
    return given.length === expected.length && timingSafeEqual(given, expected);
  });
}

// ---------------------------------------------------------------------------
// Webhook payloads (only the fields TaskForge uses)
// ---------------------------------------------------------------------------

const period = z.object({ starts_at: z.string(), ends_at: z.string() }).nullable().optional();

export const transactionCompletedEvent = z.object({
  event_id: z.string().min(1),
  event_type: z.literal('transaction.completed'),
  data: z.object({
    id: z.string().min(1),
    subscription_id: z.string().nullable().optional(),
    customer_id: z.string().nullable().optional(),
    currency_code: z.string(),
    billing_period: period,
    details: z.object({
      totals: z.object({ grand_total: z.string(), tax: z.string().optional() }),
    }),
  }),
});

export const subscriptionEvent = z.object({
  event_id: z.string().min(1),
  event_type: z.enum([
    'subscription.activated',
    'subscription.updated',
    'subscription.canceled',
    'subscription.past_due',
    'subscription.paused',
    'subscription.resumed',
  ]),
  data: z.object({
    id: z.string().min(1),
    status: z.string(),
    current_billing_period: period,
    scheduled_change: z.object({ action: z.string() }).nullable().optional(),
  }),
});

export const anyEvent = z.object({ event_id: z.string().min(1), event_type: z.string() });
