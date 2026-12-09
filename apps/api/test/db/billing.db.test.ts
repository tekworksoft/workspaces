import { randomUUID } from 'node:crypto';
import { quotePlan, type BillingInterval, type Currency } from '@taskforge/shared';
import { afterAll, describe, expect, it } from 'vitest';
import {
  addMember,
  as,
  asService,
  createUser,
  createWorkspace,
  expectPgError,
  one,
  pool,
} from './helpers.js';

afterAll(() => pool.end());

async function makeAdmin(): Promise<string> {
  const id = await createUser();
  await pool.query('insert into platform_admins (user_id) values ($1)', [id]);
  return id;
}

interface Settings {
  markup: number;
  tax: number;
  rate: number;
  months: number;
}

async function setSettings(s: Settings, methods = ['bank_transfer', 'jazzcash']) {
  await pool.query(
    `update billing_settings set markup_percent = $1, tax_percent = $2, pkr_per_usd = $3,
            annual_months_charged = $4, manual_methods = $5, tax_label = 'GST'`,
    [s.markup, s.tax, s.rate, s.months, methods],
  );
}

const seatLimit = (userId: string, ws: string) =>
  as(
    userId,
    async (db) =>
      (await one<{ v: { limit: number } }>(db, 'select app.seat_usage($1) as v', [ws])).v.limit,
  );

const submit = (
  userId: string,
  ws: string,
  opts: Partial<{
    plan: string;
    interval: string;
    currency: string;
    method: string;
    ref: string;
  }> = {},
) =>
  as(userId, async (db) =>
    one<{ id: string }>(
      db,
      `select app.submit_manual_payment($1, $2, $3, $4, $5, $6, null, null) as id`,
      [
        ws,
        opts.plan ?? 'starter',
        opts.interval ?? 'month',
        opts.currency ?? 'USD',
        opts.method ?? 'bank_transfer',
        opts.ref ?? `REF-${randomUUID().slice(0, 8)}`,
      ],
    ).then((r) => r.id),
  );

describe('pricing', () => {
  it('computes the same quote in the database and in the shared package', async () => {
    const plans = (
      await pool.query<{ code: string; cents: number | null }>(
        `select code, monthly_price_usd_cents as cents from subscription_plans where is_active`,
      )
    ).rows;
    const cases: Settings[] = [
      { markup: 0, tax: 0, rate: 280, months: 10 },
      { markup: 20, tax: 18, rate: 278.5, months: 10 },
      { markup: -12.5, tax: 5, rate: 300.25, months: 12 },
      { markup: 37.33, tax: 17, rate: 281.9, months: 11 },
    ];
    for (const s of cases) {
      await setSettings(s);
      for (const p of plans) {
        for (const interval of ['month', 'year'] as BillingInterval[]) {
          for (const currency of ['USD', 'PKR'] as Currency[]) {
            for (const withTax of [true, false]) {
              const db = await asService((c) =>
                one<{ v: { subtotal: number; tax: number; total: number } | null }>(
                  c,
                  'select app_private.plan_quote($1, $2, $3, $4) as v',
                  [p.code, interval, currency, withTax],
                ),
              );
              const ts = quotePlan(
                p.cents,
                {
                  markupPercent: s.markup,
                  taxPercent: s.tax,
                  pkrPerUsd: s.rate,
                  annualMonthsCharged: s.months,
                  taxLabel: 'GST',
                },
                interval,
                currency,
                withTax,
              );
              expect(db.v === null ? null : { ...db.v }).toEqual(
                ts === null
                  ? null
                  : expect.objectContaining({
                      subtotal: ts.subtotal,
                      tax: ts.tax,
                      total: ts.total,
                    }),
              );
            }
          }
        }
      }
    }
    await setSettings({ markup: 0, tax: 0, rate: 280, months: 10 });
  });

  it('publishes plans and public settings to anonymous visitors, but not costs', async () => {
    const client = await pool.connect();
    try {
      await client.query('begin');
      await client.query('set local role anon');
      const { rows } = await client.query<{
        v: { settings: Record<string, unknown>; plans: unknown[] };
      }>('select public.pricing_catalog() as v');
      expect(rows[0]?.v.plans.length).toBeGreaterThanOrEqual(3);
      expect(rows[0]?.v.settings).toHaveProperty('markupPercent');
      expect(rows[0]?.v.settings).not.toHaveProperty('costModel');
      await expect(client.query('select * from billing_settings')).rejects.toThrow();
    } finally {
      await client.query('rollback');
      client.release();
    }
  });
});

describe('manual payments', () => {
  it('lets only billing managers pay, and refuses unavailable methods and duplicates', async () => {
    await setSettings({ markup: 0, tax: 0, rate: 280, months: 10 });
    const owner = await createUser();
    const ws = await createWorkspace(owner);
    const member = await addMember(owner, ws, 'member');

    await expectPgError(submit(member, ws), '42501', 'BILLING_PERMISSION_REQUIRED');
    await expectPgError(
      submit(owner, ws, { method: 'easypaisa' }),
      '22023',
      'METHOD_NOT_AVAILABLE',
    );
    await expectPgError(submit(owner, ws, { plan: 'free' }), '22023', 'FREE_PLAN_NEEDS_NO_PAYMENT');
    await expectPgError(submit(owner, ws, { plan: 'enterprise' }), '22023', 'CONTACT_SALES');

    await submit(owner, ws, { ref: 'SAME-REF-1' });
    await expectPgError(submit(owner, ws), '22023', 'PAYMENT_ALREADY_PENDING');

    // The same receipt cannot be reused by another workspace.
    const other = await createUser();
    const ws2 = await createWorkspace(other);
    await expectPgError(
      submit(other, ws2, { ref: 'SAME-REF-1' }),
      '22023',
      'REFERENCE_ALREADY_USED',
    );
  });

  it('activates the plan only when a Super Admin approves, with tax and an invoice', async () => {
    await setSettings({ markup: 25, tax: 18, rate: 280, months: 10 });
    const admin = await makeAdmin();
    const owner = await createUser();
    const ws = await createWorkspace(owner);
    const paymentId = await submit(owner, ws, { currency: 'PKR' });

    // Waiting for verification changes nothing.
    expect(await seatLimit(owner, ws)).toBe(5);
    const pending = await as(owner, (db) =>
      one<{
        v: {
          payments: { amount: number; subtotal: number; tax: number; status: string }[];
          awaitingVerification: boolean;
        };
      }>(db, 'select app.billing_overview($1) as v', [ws]),
    );
    // Starter $12 + 25% = $15 → Rs 4,200; GST 18% = Rs 756.
    expect(pending.v.payments[0]).toMatchObject({
      status: 'awaiting_verification',
      subtotal: 420000,
      tax: 75600,
      amount: 495600,
    });
    expect(pending.v.awaitingVerification).toBe(true);

    await expectPgError(
      as(owner, (db) => db.query('select app.admin_review_payment($1, true, null)', [paymentId])),
      '42501',
      'PLATFORM_ADMIN_REQUIRED',
    );
    await expectPgError(
      as(admin, (db) =>
        db.query('select app.admin_review_payment($1, false, $2)', [paymentId, '']),
      ),
      '22023',
      'REASON_REQUIRED',
    );
    const result = await as(admin, (db) =>
      one<{ v: { status: string; invoiceNumber: string; ownerEmail: string } }>(
        db,
        'select app.admin_review_payment($1, true, null) as v',
        [paymentId],
      ),
    );
    expect(result.v.status).toBe('succeeded');
    expect(result.v.invoiceNumber).toMatch(/^TF-\d{4}-\d{6}$/);
    expect(await seatLimit(owner, ws)).toBe(15);

    // Reviewing twice is refused.
    await expectPgError(
      as(admin, (db) => db.query('select app.admin_review_payment($1, true, null)', [paymentId])),
      '22023',
      'PAYMENT_NOT_AWAITING',
    );

    const overview = await as(owner, (db) =>
      one<{
        v: {
          subscription: { provider: string; effectivePlanCode: string };
          invoices: { id: string; amount: number }[];
        };
      }>(db, 'select app.billing_overview($1) as v', [ws]),
    );
    expect(overview.v.subscription).toMatchObject({
      provider: 'manual',
      effectivePlanCode: 'starter',
    });
    expect(overview.v.invoices[0]?.amount).toBe(495600);
    const invoice = await as(owner, (db) =>
      one<{ v: { lineItems: { description: string }[] } }>(
        db,
        'select app.billing_invoice($1, $2) as v',
        [ws, overview.v.invoices[0]?.id],
      ),
    );
    expect(invoice.v.lineItems.map((l) => l.description)).toEqual([
      'TaskForge Starter plan, 1 month',
      'GST (18.00%)',
    ]);
    await setSettings({ markup: 0, tax: 0, rate: 280, months: 10 });
  });

  it('extends an early renewal, and lapses to Free after the grace days without deleting data', async () => {
    await setSettings({ markup: 0, tax: 0, rate: 280, months: 10 });
    const admin = await makeAdmin();
    const owner = await createUser();
    const ws = await createWorkspace(owner);
    const first = await submit(owner, ws);
    await as(admin, (db) => db.query('select app.admin_review_payment($1, true, null)', [first]));
    const before = (
      await pool.query<{ end: Date }>(
        'select current_period_end as end from subscriptions where workspace_id = $1',
        [ws],
      )
    ).rows[0]!;
    const second = await submit(owner, ws);
    await as(admin, (db) => db.query('select app.admin_review_payment($1, true, null)', [second]));
    const after = (
      await pool.query<{ start: Date; end: Date }>(
        'select current_period_start as start, current_period_end as end from subscriptions where workspace_id = $1',
        [ws],
      )
    ).rows[0]!;
    expect(after.start.getTime()).toBe(before.end.getTime());

    // Period over and grace used up: back to Free limits.
    await pool.query(
      `update subscriptions set current_period_end = now() - interval '4 days' where workspace_id = $1`,
      [ws],
    );
    expect(await seatLimit(owner, ws)).toBe(5);
    // Within the grace days the paid plan still applies.
    await pool.query(
      `update subscriptions set current_period_end = now() - interval '2 days' where workspace_id = $1`,
      [ws],
    );
    expect(await seatLimit(owner, ws)).toBe(15);

    // A plan set by an admin (no payment) does not lapse.
    await as(admin, (db) =>
      db.query(
        `select app.admin_set_plan($1, 'professional', now() - interval '1 year', 'Partner')`,
        [ws],
      ),
    );
    expect(await seatLimit(owner, ws)).toBe(50);
  });

  it('rejects with a reason the owner can read', async () => {
    const admin = await makeAdmin();
    const owner = await createUser();
    const ws = await createWorkspace(owner);
    const id = await submit(owner, ws);
    await as(admin, (db) =>
      db.query('select app.admin_review_payment($1, false, $2)', [id, 'No transfer found']),
    );
    const v = await as(owner, (db) =>
      one<{ v: { payments: { status: string; reviewNote: string }[] } }>(
        db,
        'select app.billing_overview($1) as v',
        [ws],
      ),
    );
    expect(v.v.payments[0]).toMatchObject({ status: 'rejected', reviewNote: 'No transfer found' });
    // A new attempt is allowed after a rejection.
    await submit(owner, ws);

    const slug = (
      await pool.query<{ slug: string }>('select slug from workspaces where id = $1', [ws])
    ).rows[0]!.slug;
    const page = await as(admin, (db) =>
      one<{
        v: { total: number; awaiting: number; items: { workspaceId: string; status: string }[] };
      }>(db, 'select app.admin_payments_page($1) as v', [{ search: slug, limit: 10, offset: 0 }]),
    );
    expect(page.v.items.map((i) => i.status).sort()).toEqual(['awaiting_verification', 'rejected']);
    expect(page.v.awaiting).toBeGreaterThanOrEqual(1);
  });
});

describe('Paddle', () => {
  it('activates from a completed transaction once, renews by subscription, and cancels', async () => {
    const owner = await createUser();
    const ws = await createWorkspace(owner);
    const txn = `txn_${randomUUID()}`;
    await asService((db) =>
      db.query(
        `select app_private.paddle_checkout_created($1, 'professional', 'month', $2, 3900, $3)`,
        [ws, txn, owner],
      ),
    );
    // A created checkout is not a payment.
    expect(await seatLimit(owner, ws)).toBe(5);

    const complete = (eventId: string, transactionId: string) =>
      asService((db) =>
        one<{ v: unknown }>(
          db,
          `select app_private.paddle_transaction_completed($1, $2, 'sub_1' || $3, 'ctm_1', 4290, 390, 'USD',
                  now(), now() + interval '1 month', '{}'::jsonb) as v`,
          [eventId, transactionId, ws],
        ),
      );
    const eventId = `evt_${randomUUID()}`;
    expect((await complete(eventId, txn)).v).not.toBeNull();
    expect(await seatLimit(owner, ws)).toBe(50);
    // Paddle retries the same event: nothing happens twice.
    expect((await complete(eventId, txn)).v).toBeNull();
    const payments = await pool.query('select * from payments where workspace_id = $1', [ws]);
    expect(payments.rowCount).toBe(1);

    // Renewal: a transaction TaskForge did not create, matched by subscription id.
    await complete(`evt_${randomUUID()}`, `txn_${randomUUID()}`);
    expect(
      (await pool.query('select * from invoices where workspace_id = $1', [ws])).rowCount,
    ).toBe(2);

    const changed = await asService((db) =>
      one<{ v: boolean }>(
        db,
        `select app_private.paddle_subscription_changed($1, 'sub_1' || $2, 'canceled', now(), false) as v`,
        [`evt_${randomUUID()}`, ws],
      ),
    );
    expect(changed.v).toBe(true);
    expect(await seatLimit(owner, ws)).toBe(5);
  });

  it('refuses unknown transactions and is not callable by users', async () => {
    const owner = await createUser();
    await expectPgError(
      asService((db) =>
        db.query(
          `select app_private.paddle_transaction_completed($1, 'txn_unknown', 'sub_unknown', null, 1, 0, 'USD', null, null, '{}')`,
          [`evt_${randomUUID()}`],
        ),
      ),
      'P0002',
      'UNKNOWN_PADDLE_TRANSACTION',
    );
    await expectPgError(
      as(owner, (db) =>
        db.query(`select app_private.paddle_subscription_changed('e', 's', 'active', null, false)`),
      ),
      '42501',
    );
  });
});
