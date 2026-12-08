/**
 * Default subscription plans. These are seed values only: the database table
 * `subscription_plans` is the source of truth at runtime, and the Super Admin can
 * change every price, quota and entitlement there. `null` means unlimited/custom.
 */
export const PLAN_CODES = ['free', 'starter', 'professional', 'enterprise'] as const;
export type PlanCode = (typeof PLAN_CODES)[number];

export type FeatureLevel =
  'none' | 'limited' | 'basic' | 'standard' | 'advanced' | 'full' | 'custom';

export interface Entitlements {
  maxMembers: number | null;
  maxProjects: number | null;
  maxActiveTasks: number | null;
  storageBytes: number | null;
  activityRetentionDays: number | null;
  aiRequestsPerMonth: number | null;
  aiDocumentAnalysesPerMonth: number | null;
  importsPerMonth: number | null;
  recordsPerImport: number | null;
  exportsPerMonth: number | null;
  taskViews: FeatureLevel;
  sprintManagement: FeatureLevel;
  customBranding: FeatureLevel;
  customRoles: boolean;
  automation: FeatureLevel;
  reporting: FeatureLevel;
  apiAccess: FeatureLevel;
  sso: boolean;
  prioritySupport: boolean;
}

export interface PlanDefinition {
  code: PlanCode;
  name: string;
  /** Monthly price per workspace, in minor units (cents). `null` = contact sales. */
  monthlyPriceUsdCents: number | null;
  entitlements: Entitlements;
}

const MB = 1024 * 1024;
const GB = 1024 * MB;

export const DEFAULT_PLANS: Readonly<Record<PlanCode, PlanDefinition>> = {
  free: {
    code: 'free',
    name: 'Free',
    monthlyPriceUsdCents: 0,
    entitlements: {
      maxMembers: 5,
      maxProjects: 3,
      maxActiveTasks: 500,
      storageBytes: 250 * MB,
      activityRetentionDays: 30,
      aiRequestsPerMonth: 25,
      aiDocumentAnalysesPerMonth: 5,
      importsPerMonth: 3,
      recordsPerImport: 100,
      exportsPerMonth: 5,
      taskViews: 'basic',
      sprintManagement: 'basic',
      customBranding: 'limited',
      customRoles: false,
      automation: 'limited',
      reporting: 'basic',
      apiAccess: 'none',
      sso: false,
      prioritySupport: false,
    },
  },
  starter: {
    code: 'starter',
    name: 'Starter',
    monthlyPriceUsdCents: 500,
    entitlements: {
      maxMembers: 15,
      maxProjects: 20,
      maxActiveTasks: 10_000,
      storageBytes: 5 * GB,
      activityRetentionDays: 90,
      aiRequestsPerMonth: 250,
      aiDocumentAnalysesPerMonth: 30,
      importsPerMonth: 30,
      recordsPerImport: 2_000,
      exportsPerMonth: 50,
      taskViews: 'advanced',
      sprintManagement: 'full',
      customBranding: 'basic',
      customRoles: false,
      automation: 'standard',
      reporting: 'standard',
      apiAccess: 'limited',
      sso: false,
      prioritySupport: false,
    },
  },
  professional: {
    code: 'professional',
    name: 'Professional',
    monthlyPriceUsdCents: 1_200,
    entitlements: {
      maxMembers: 50,
      maxProjects: 100,
      maxActiveTasks: 100_000,
      storageBytes: 25 * GB,
      activityRetentionDays: 365,
      aiRequestsPerMonth: 1_000,
      aiDocumentAnalysesPerMonth: 150,
      importsPerMonth: 200,
      recordsPerImport: 10_000,
      exportsPerMonth: 500,
      taskViews: 'full',
      sprintManagement: 'full',
      customBranding: 'full',
      customRoles: true,
      automation: 'advanced',
      reporting: 'advanced',
      apiAccess: 'full',
      sso: false,
      prioritySupport: true,
    },
  },
  enterprise: {
    code: 'enterprise',
    name: 'Enterprise',
    monthlyPriceUsdCents: null,
    entitlements: {
      maxMembers: null,
      maxProjects: null,
      maxActiveTasks: null,
      storageBytes: null,
      activityRetentionDays: null,
      aiRequestsPerMonth: null,
      aiDocumentAnalysesPerMonth: null,
      importsPerMonth: null,
      recordsPerImport: null,
      exportsPerMonth: null,
      taskViews: 'full',
      sprintManagement: 'full',
      customBranding: 'full',
      customRoles: true,
      automation: 'custom',
      reporting: 'custom',
      apiAccess: 'full',
      sso: true,
      prioritySupport: true,
    },
  },
};

export type QuotaKey =
  'aiRequestsPerMonth' | 'aiDocumentAnalysesPerMonth' | 'importsPerMonth' | 'exportsPerMonth';

/** Maps a monthly quota entitlement to the metric name stored in `usage_counters`. */
export const QUOTA_METRICS: Readonly<Record<QuotaKey, string>> = {
  aiRequestsPerMonth: 'ai_request',
  aiDocumentAnalysesPerMonth: 'ai_document_analysis',
  importsPerMonth: 'import',
  exportsPerMonth: 'export',
};

export interface UsageSummary {
  used: number;
  limit: number | null;
  remaining: number | null;
  resetsAt: string;
}

export function summarizeUsage(used: number, limit: number | null, resetsAt: Date): UsageSummary {
  return {
    used,
    limit,
    remaining: limit === null ? null : Math.max(limit - used, 0),
    resetsAt: resetsAt.toISOString(),
  };
}

export function formatRemaining(summary: UsageSummary, noun: string): string {
  if (summary.limit === null) return `Unlimited ${noun}`;
  return `${summary.remaining} of ${summary.limit} ${noun} remaining`;
}
