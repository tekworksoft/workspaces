import { z } from 'zod';
import { BILLING_INTERVALS, CURRENCIES, MANUAL_METHODS } from '../pricing.js';
import { PAGE_SIZES } from './admin.js';

const planCode = z.string().regex(/^[a-z][a-z0-9_]{1,30}$/);

/** A workspace owner reports a bank transfer, JazzCash or Easypaisa payment. */
export const manualPaymentSchema = z
  .object({
    planCode,
    interval: z.enum(BILLING_INTERVALS),
    currency: z.enum(CURRENCIES),
    method: z.enum(MANUAL_METHODS),
    reference: z.string().trim().min(3, 'Enter the transaction or reference number').max(120),
    /** Storage path of an uploaded receipt in the `payment-proofs` bucket. */
    proofPath: z.string().max(500).optional(),
    note: z.string().trim().max(1000).optional(),
  })
  .strict();
export type ManualPaymentInput = z.infer<typeof manualPaymentSchema>;

/** Starts a card checkout through Paddle (USD only). */
export const cardCheckoutSchema = z
  .object({ planCode, interval: z.enum(BILLING_INTERVALS) })
  .strict();
export type CardCheckoutInput = z.infer<typeof cardCheckoutSchema>;

export const PAYMENT_STATUSES = [
  'pending',
  'awaiting_verification',
  'succeeded',
  'rejected',
  'failed',
  'refunded',
] as const;
export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];

export const reviewPaymentSchema = z
  .object({
    approve: z.boolean(),
    note: z.string().trim().max(500).optional(),
  })
  .strict()
  .refine((v) => v.approve || (v.note && v.note.length >= 3), {
    error: 'Give a reason for rejecting (the workspace owner sees it)',
    path: ['note'],
  });
export type ReviewPaymentInput = z.infer<typeof reviewPaymentSchema>;

export const ADMIN_PAYMENT_SORTS = ['created', 'amount', 'workspace', 'status'] as const;
export const adminPaymentsQuerySchema = z.object({
  search: z.string().trim().max(200).optional(),
  status: z.enum(PAYMENT_STATUSES).optional(),
  method: z.enum([...MANUAL_METHODS, 'card']).optional(),
  sort: z.enum(ADMIN_PAYMENT_SORTS).default('created'),
  dir: z.enum(['asc', 'desc']).default('desc'),
  page: z.coerce.number().int().min(1).max(100_000).default(1),
  pageSize: z.coerce
    .number()
    .int()
    .refine((n) => (PAGE_SIZES as readonly number[]).includes(n), 'Unsupported page size')
    .default(25),
});
export type AdminPaymentsQuery = z.infer<typeof adminPaymentsQuerySchema>;

const money = z.number().min(0).max(100_000);

export const costModelSchema = z
  .object({
    fixedMonthlyUsd: money,
    aiRequestUsd: z.number().min(0).max(10),
    aiDocumentUsd: z.number().min(0).max(10),
    storageGbUsd: z.number().min(0).max(10),
    paymentFeePercent: z.number().min(0).max(50),
    paymentFeeFixedUsd: z.number().min(0).max(10),
  })
  .strict();

export const billingSettingsSchema = z
  .object({
    markupPercent: z.number().min(-90).max(1000),
    taxLabel: z.string().trim().min(1).max(40),
    taxPercent: z.number().min(0).max(100),
    pkrPerUsd: z.number().gt(0).max(100_000),
    annualMonthsCharged: z.number().int().min(1).max(12),
    graceDays: z.number().int().min(0).max(60),
    manualMethods: z.array(z.enum(MANUAL_METHODS)).max(MANUAL_METHODS.length),
    manualInstructions: z.string().trim().max(4000),
    sellerDetails: z.string().trim().max(1000),
    cardEnabled: z.boolean(),
    costModel: costModelSchema,
    reason: z.string().trim().min(3, 'Give a reason (it is kept in the audit log)').max(500),
  })
  .strict();
export type BillingSettingsInput = z.infer<typeof billingSettingsSchema>;
