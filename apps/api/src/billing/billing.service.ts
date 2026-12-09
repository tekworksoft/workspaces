import {
  BadRequestException,
  Inject,
  Injectable,
  Logger,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import {
  formatMoney,
  type AdminPaymentsQuery,
  type BillingSettingsInput,
  type CardCheckoutInput,
  type Currency,
  type ManualPaymentInput,
  type ReviewPaymentInput,
} from '@taskforge/shared';
import type { AuthUser } from '../auth/auth-user.js';
import { ENV, type Env } from '../config/env.js';
import { DatabaseService } from '../db/database.service.js';
import { withPgErrors } from '../db/pg-errors.js';
import { single } from '../db/query.js';
import { EmailService } from '../email/email.service.js';
import { invoicePdf, type InvoiceData } from './invoice-pdf.js';
import {
  anyEvent,
  createCheckoutTransaction,
  subscriptionEvent,
  transactionCompletedEvent,
  verifyPaddleSignature,
  type PaddleConfig,
} from './paddle.js';

export interface ReviewResult {
  workspaceId: string;
  workspaceName: string;
  ownerEmail: string;
  ownerName: string | null;
  planName: string | null;
  status: string;
  amount: number;
  currency: Currency;
  periodEnd: string | null;
  reviewNote: string | null;
  invoiceNumber: string | null;
}

interface Quote {
  subtotal: number;
  tax: number;
  total: number;
}

/**
 * Payments. A subscription is activated only by the database after either an
 * admin approves a manual payment, or Paddle's signed webhook reports a
 * completed transaction; the browser can never activate a plan.
 */
@Injectable()
export class BillingService {
  private readonly log = new Logger(BillingService.name);

  constructor(
    @Inject(ENV) private readonly env: Env,
    @Inject(DatabaseService) private readonly db: DatabaseService,
    @Inject(EmailService) private readonly email: EmailService,
  ) {}

  private call<T>(user: AuthUser, sql: string, params: unknown[] = []): Promise<T> {
    return withPgErrors(
      this.db.asUser(user, async (db) => (await single<{ v: T }>(db, sql, params)).v),
    );
  }

  /** Paddle is usable only when every key is configured on the server. */
  paddleConfig(): PaddleConfig | null {
    const { PADDLE_API_KEY, PADDLE_PRODUCT_ID, PADDLE_WEBHOOK_SECRET, PADDLE_ENVIRONMENT } =
      this.env;
    if (!PADDLE_API_KEY || !PADDLE_PRODUCT_ID || !PADDLE_WEBHOOK_SECRET) return null;
    return {
      apiKey: PADDLE_API_KEY,
      productId: PADDLE_PRODUCT_ID,
      environment: PADDLE_ENVIRONMENT,
    };
  }

  async overview(user: AuthUser, workspaceId: string) {
    const v = await this.call<Record<string, unknown>>(
      user,
      'select app.billing_overview($1) as v',
      [workspaceId],
    );
    // Card checkout needs both the admin switch and the server keys.
    return { ...v, cardEnabled: v.cardEnabled === true && this.paddleConfig() !== null };
  }

  async submitManual(user: AuthUser, workspaceId: string, input: ManualPaymentInput) {
    const id = await this.call<string>(
      user,
      'select app.submit_manual_payment($1, $2, $3, $4, $5, $6, $7, $8) as v',
      [
        workspaceId,
        input.planCode,
        input.interval,
        input.currency,
        input.method,
        input.reference,
        input.proofPath ?? null,
        input.note ?? null,
      ],
    );
    return { id };
  }

  /**
   * Creates a Paddle transaction at TaskForge's own price (after markup) and
   * records it as a pending payment. The browser opens Paddle's checkout with the
   * returned id; nothing is activated until the signed webhook arrives.
   */
  async cardCheckout(user: AuthUser, workspaceId: string, input: CardCheckoutInput) {
    const config = this.paddleConfig();
    if (!config) throw new ServiceUnavailableException({ code: 'CARD_PAYMENTS_NOT_CONFIGURED' });
    const quote = await withPgErrors(
      this.db.asUser(user, async (db) => {
        // Permission and plan checks as the user; the quote itself is service-side.
        await db.query('select app.billing_overview($1)', [workspaceId]);
        const row = await single<{ enabled: boolean; name: string | null }>(
          db,
          `select coalesce((public.pricing_catalog() -> 'settings' ->> 'cardEnabled')::boolean, false) as enabled,
                  (select name from public.subscription_plans where code = $1 and is_active) as name`,
          [input.planCode],
        );
        return row;
      }),
    );
    if (!quote.enabled) throw new BadRequestException({ code: 'CARD_PAYMENTS_DISABLED' });
    if (!quote.name || input.planCode === 'free') {
      throw new BadRequestException({ code: 'UNKNOWN_PLAN' });
    }
    const price = await this.db.asService(async (db) =>
      single<{ v: Quote | null }>(db, `select app_private.plan_quote($1, $2, 'USD', false) as v`, [
        input.planCode,
        input.interval,
      ]),
    );
    if (!price.v) throw new BadRequestException({ code: 'CONTACT_SALES' });
    const transactionId = await createCheckoutTransaction(config, {
      workspaceId,
      planCode: input.planCode,
      planName: quote.name,
      interval: input.interval,
      amountCents: price.v.total,
      userId: user.id,
      email: user.email,
    });
    await this.db.asService((db) =>
      db.query('select app_private.paddle_checkout_created($1, $2, $3, $4, $5, $6)', [
        workspaceId,
        input.planCode,
        input.interval,
        transactionId,
        price.v?.total ?? 0,
        user.id,
      ]),
    );
    return { transactionId, environment: config.environment };
  }

  async invoice(user: AuthUser, workspaceId: string, invoiceId: string) {
    const data = await this.call<InvoiceData>(user, 'select app.billing_invoice($1, $2) as v', [
      workspaceId,
      invoiceId,
    ]);
    return { number: data.number, pdf: await invoicePdf(data) };
  }

  // ---------------------------------------------------------------------------
  // Paddle webhooks
  // ---------------------------------------------------------------------------

  async paddleWebhook(rawBody: Buffer | undefined, signature: string | undefined) {
    const config = this.paddleConfig();
    if (!config || !this.env.PADDLE_WEBHOOK_SECRET) {
      throw new ServiceUnavailableException({ code: 'CARD_PAYMENTS_NOT_CONFIGURED' });
    }
    if (!rawBody || !verifyPaddleSignature(rawBody, signature, this.env.PADDLE_WEBHOOK_SECRET)) {
      throw new UnauthorizedException({ code: 'INVALID_SIGNATURE' });
    }
    let payload: unknown;
    try {
      payload = JSON.parse(rawBody.toString('utf8'));
    } catch {
      throw new BadRequestException({ code: 'INVALID_JSON' });
    }
    const event = anyEvent.parse(payload);

    if (event.event_type === 'transaction.completed') {
      const e = transactionCompletedEvent.parse(payload);
      const totals = e.data.details.totals;
      await this.db.asService((db) =>
        db.query(
          `select app_private.paddle_transaction_completed($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
          [
            e.event_id,
            e.data.id,
            e.data.subscription_id ?? null,
            e.data.customer_id ?? null,
            Number(totals.grand_total),
            Number(totals.tax ?? '0'),
            e.data.currency_code,
            e.data.billing_period?.starts_at ?? null,
            e.data.billing_period?.ends_at ?? null,
            payload,
          ],
        ),
      );
      return { received: true };
    }

    const sub = subscriptionEvent.safeParse(payload);
    if (sub.success) {
      const d = sub.data.data;
      await this.db.asService((db) =>
        db.query(`select app_private.paddle_subscription_changed($1, $2, $3, $4, $5)`, [
          sub.data.event_id,
          d.id,
          d.status,
          d.current_billing_period?.ends_at ?? null,
          d.scheduled_change?.action === 'cancel',
        ]),
      );
      return { received: true };
    }

    // Other events are acknowledged so Paddle stops retrying them.
    this.log.log(`Ignored Paddle event ${event.event_type}`);
    return { received: true, ignored: true };
  }

  // ---------------------------------------------------------------------------
  // Super Admin
  // ---------------------------------------------------------------------------

  async adminPayments(user: AuthUser, q: AdminPaymentsQuery) {
    const { page, pageSize, ...rest } = q;
    const result = await this.call<{ total: number; awaiting: number; items: unknown[] }>(
      user,
      'select app.admin_payments_page($1) as v',
      [{ ...rest, limit: pageSize, offset: (page - 1) * pageSize }],
    );
    return { ...result, page, pageSize };
  }

  async review(user: AuthUser, paymentId: string, input: ReviewPaymentInput) {
    const r = await this.call<ReviewResult>(
      user,
      'select app.admin_review_payment($1, $2, $3) as v',
      [paymentId, input.approve, input.note ?? null],
    );
    const url = `${this.env.APP_URL}/w/${r.workspaceId}/billing`;
    const common = {
      name: r.ownerName ?? r.ownerEmail,
      workspaceName: r.workspaceName,
      amount: formatMoney(r.amount, r.currency),
      url,
    };
    await this.email.enqueue([
      input.approve
        ? {
            template: 'payment_approved',
            to: r.ownerEmail,
            workspaceId: r.workspaceId,
            dedupeKey: `payment_approved:${paymentId}`,
            params: {
              ...common,
              planName: r.planName ?? '',
              periodEnd: r.periodEnd ? r.periodEnd.slice(0, 10) : '',
              invoiceNumber: r.invoiceNumber ?? '',
            },
          }
        : {
            template: 'payment_rejected',
            to: r.ownerEmail,
            workspaceId: r.workspaceId,
            dedupeKey: `payment_rejected:${paymentId}`,
            params: { ...common, reason: r.reviewNote ?? '' },
          },
    ]);
    return r;
  }

  async settings(user: AuthUser) {
    const v = await this.call<Record<string, unknown>>(
      user,
      'select app.admin_billing_settings() as v',
    );
    return {
      ...v,
      paddle: {
        configured: this.paddleConfig() !== null,
        environment: this.env.PADDLE_ENVIRONMENT,
      },
    };
  }

  async updateSettings(user: AuthUser, input: BillingSettingsInput) {
    const { reason, ...settings } = input;
    await this.call(user, 'select app.admin_update_billing_settings($1, $2) as v', [
      settings,
      reason,
    ]);
    return this.settings(user);
  }
}
