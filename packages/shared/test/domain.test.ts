import { describe, expect, it } from 'vitest';
import {
  completionBlockers,
  createWorkspaceSchema,
  DEFAULT_PLANS,
  DEFAULT_WORKFLOW_SETTINGS,
  formatRemaining,
  isTransitionAllowed,
  isValidWorkspaceSlug,
  neutralizeSpreadsheetValue,
  SYSTEM_ROLE_PERMISSIONS,
  slugify,
  summarizeUsage,
  toCsv,
  updateTaskSchema,
} from '../src/index.js';

describe('plans', () => {
  it('free plan allows five seats in total', () => {
    expect(DEFAULT_PLANS.free.entitlements.maxMembers).toBe(5);
  });
  it('formats remaining usage', () => {
    const s = summarizeUsage(7, 25, new Date('2027-01-01T00:00:00Z'));
    expect(formatRemaining(s, 'AI requests')).toBe('18 of 25 AI requests remaining');
    expect(formatRemaining(summarizeUsage(9, null, new Date()), 'AI requests')).toBe(
      'Unlimited AI requests',
    );
  });
});

describe('roles', () => {
  it('admins never get owner-only permissions', () => {
    expect(SYSTEM_ROLE_PERMISSIONS.admin.has('workspace.billing.manage')).toBe(false);
    expect(SYSTEM_ROLE_PERMISSIONS.admin.has('workspace.delete')).toBe(false);
    expect(SYSTEM_ROLE_PERMISSIONS.owner.has('workspace.delete')).toBe(true);
  });
  it('guests only comment, and only on resources shared with them', () => {
    expect([...SYSTEM_ROLE_PERMISSIONS.guest].sort()).toEqual([
      'comments.create',
      'workspace.read',
    ]);
  });
  it('members cannot invite or change roles', () => {
    expect(SYSTEM_ROLE_PERMISSIONS.member.has('members.invite')).toBe(false);
    expect(SYSTEM_ROLE_PERMISSIONS.member.has('members.role.assign')).toBe(false);
  });
});

describe('workflow', () => {
  it('blocks completion until requirements are met', () => {
    const settings = {
      ...DEFAULT_WORKFLOW_SETTINGS,
      requireReviewerApproval: true,
      requireTestingEvidence: true,
    };
    expect(
      completionBlockers({
        settings,
        resolutionState: 'submitted',
        hasResolutionSummary: false,
        hasTestingEvidence: false,
      }),
    ).toEqual([
      'resolution_notes_required',
      'testing_evidence_required',
      'reviewer_approval_required',
    ]);
    expect(
      completionBlockers({
        settings,
        resolutionState: 'approved',
        hasResolutionSummary: true,
        hasTestingEvidence: true,
      }),
    ).toEqual([]);
  });
  it('allows any transition when none are configured', () => {
    expect(isTransitionAllowed([], 'todo', 'completed')).toBe(true);
    expect(isTransitionAllowed([{ from: 'todo', to: 'in_progress' }], 'todo', 'completed')).toBe(
      false,
    );
  });
});

describe('csv', () => {
  it.each(['=HYPERLINK("x")', '+1', '-2+3', '@SUM(A1)', '\tcmd'])('neutralises formula %s', (v) => {
    expect(neutralizeSpreadsheetValue(v).startsWith("'")).toBe(true);
  });
  it('quotes and escapes cells', () => {
    expect(toCsv(['a', 'b'], [['x,y', 'say "hi"']])).toBe('a,b\r\n"x,y","say ""hi"""');
  });
});

describe('slugs', () => {
  it('slugifies names', () => {
    expect(slugify('Acme Café — Design Team!')).toBe('acme-cafe-design-team');
  });
  it('rejects reserved and malformed slugs', () => {
    expect(isValidWorkspaceSlug('admin')).toBe(false);
    expect(isValidWorkspaceSlug('a')).toBe(false);
    expect(isValidWorkspaceSlug('-acme')).toBe(false);
    expect(isValidWorkspaceSlug('ac--me')).toBe(false);
    expect(isValidWorkspaceSlug('acme-labs')).toBe(true);
  });
});

describe('schemas', () => {
  it('validates workspace creation', () => {
    const ok = createWorkspaceSchema.safeParse({
      name: 'Acme',
      slug: 'Acme-Labs',
      organizationType: 'software',
      teamSize: '2-5',
      timezone: 'Asia/Karachi',
      language: 'en',
      methodology: 'scrum',
    });
    expect(ok.success && ok.data.slug).toBe('acme-labs');
    expect(
      createWorkspaceSchema.safeParse({ ...(ok.success ? ok.data : {}), timezone: 'Mars/Base' })
        .success,
    ).toBe(false);
  });
  it('rejects mass assignment of unknown task fields', () => {
    expect(updateTaskSchema.safeParse({ expectedVersion: 1, workspaceId: 'x' }).success).toBe(
      false,
    );
    expect(updateTaskSchema.safeParse({ title: 'x' }).success).toBe(false);
  });
});

describe('parseCsv', () => {
  it('handles quotes, escaped quotes, embedded newlines and BOM', async () => {
    const { parseCsv } = await import('../src/utils/csv.js');
    const rows = parseCsv('\uFEFFtitle,notes\r\n"Fix ""login""","line 1\nline 2"\nPlain,\n\n');
    expect(rows).toEqual([
      ['title', 'notes'],
      ['Fix "login"', 'line 1\nline 2'],
      ['Plain', ''],
    ]);
  });
  it('round-trips with toCsv and keeps formulas neutralized', async () => {
    const { parseCsv, toCsv } = await import('../src/utils/csv.js');
    const csv = toCsv(['a', 'b'], [['=SUM(A1)', 'x,y']]);
    expect(parseCsv(csv)).toEqual([
      ['a', 'b'],
      ["'=SUM(A1)", 'x,y'],
    ]);
  });
});
