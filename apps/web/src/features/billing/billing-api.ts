import type {
  BillingInterval,
  Currency,
  ManualMethod,
  PaymentMethod,
  PaymentStatus,
} from '@taskforge/shared';
import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { qk } from '@/lib/query';

export interface BillingPayment {
  id: string;
  createdAt: string;
  planCode: string | null;
  interval: BillingInterval | null;
  method: PaymentMethod | null;
  provider: string;
  reference: string | null;
  currency: Currency;
  amount: number;
  subtotal: number | null;
  tax: number;
  status: PaymentStatus;
  reviewNote: string | null;
  periodEnd: string | null;
}

export interface BillingInvoice {
  id: string;
  number: string;
  issuedAt: string;
  amount: number;
  currency: Currency;
  status: string;
  periodStart: string | null;
  periodEnd: string | null;
}

export interface BillingOverview {
  subscription: {
    planCode: string;
    effectivePlanCode: string;
    status: string;
    interval: BillingInterval;
    currency: Currency;
    provider: 'admin' | 'manual' | 'paddle';
    periodStart: string;
    periodEnd: string;
    cancelAtPeriodEnd: boolean;
    graceDays: number;
  };
  payments: BillingPayment[];
  invoices: BillingInvoice[];
  manualMethods: ManualMethod[];
  manualInstructions: string;
  cardEnabled: boolean;
  awaitingVerification: boolean;
}

export function useBilling(workspaceId: string, enabled = true, poll = false) {
  return useQuery({
    queryKey: qk.billing(workspaceId),
    enabled,
    refetchInterval: poll ? 3000 : false,
    queryFn: () => api<BillingOverview>(`/workspaces/${workspaceId}/billing`),
  });
}
