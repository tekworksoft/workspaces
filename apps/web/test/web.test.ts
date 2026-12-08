import { describe, expect, it } from 'vitest';
import { afterSnapshot, diffSnapshots } from '../src/features/admin/admin-ui';
import { safeNext } from '../src/features/auth/auth-pages';
import { SYSTEM_ROLE_PERMISSIONS } from '@taskforge/shared';
import { areaAllowed } from '../src/features/workspaces/hooks';
import { positionBetween } from '../src/features/tasks/board-view';
import { ApiError } from '../src/lib/api';

describe('safeNext', () => {
  it('keeps same-origin paths', () => {
    expect(safeNext('/w/acme/tasks/1?x=1')).toBe('/w/acme/tasks/1?x=1');
  });
  it('rejects open redirects', () => {
    for (const bad of [
      'https://evil.test',
      '//evil.test',
      '/\\evil.test',
      'javascript:alert(1)',
      null,
    ]) {
      expect(safeNext(bad)).toBe('/');
    }
  });
});

describe('positionBetween', () => {
  it('places a card strictly between its neighbours', () => {
    const p = positionBetween(10, 20);
    expect(p).toBeGreaterThan(10);
    expect(p).toBeLessThan(20);
  });
  it('handles the ends of a column', () => {
    expect(positionBetween(undefined, 5)).toBeLessThan(5);
    expect(positionBetween(5, undefined)).toBeGreaterThan(5);
    expect(Number.isFinite(positionBetween(undefined, undefined))).toBe(true);
  });
});

describe('ApiError', () => {
  it('recognises plan limits from the API error shape', () => {
    const err = new ApiError(403, {
      code: 'SEAT_LIMIT_REACHED',
      error: 'PlanLimit',
      limit: 5,
      used: 5,
    });
    expect(err.isPlanLimit).toBe(true);
    expect(new ApiError(403, { code: 'FORBIDDEN' }).isPlanLimit).toBe(false);
  });
});

describe('import column matching', () => {
  it('recognises common header names', async () => {
    const { autoMap } = await import('../src/features/dashboard/import-dialog');
    expect(autoMap(['Task Name', 'Status', 'Priority', 'Due', 'Tags', 'Notes'])).toEqual({
      title: 0,
      status: 1,
      priority: 2,
      dueDate: 3,
      labels: 4,
      description: 5,
    });
    // Our own export round-trips.
    expect(autoMap(['ID', 'Title', 'Project', 'Status', 'Assignees']).title).toBe(1);
  });
});

describe('date helpers', () => {
  it('does month arithmetic without time-zone drift', async () => {
    const { addDaysIso, addMonthsIso, monthGrid, relativeDay } = await import('../src/lib/dates');
    expect(addDaysIso('2026-12-31', 1)).toBe('2027-01-01');
    expect(addMonthsIso('2026-01-31', 1)).toBe('2026-02-28');
    const grid = monthGrid('2026-12-15', 1);
    expect(grid).toHaveLength(42);
    expect(grid[0]).toBe('2026-11-30'); // December 2026 starts on a Tuesday; weeks start Monday
    expect(grid).toContain('2026-12-31');
    expect(relativeDay('2026-12-09', '2026-12-08')).toBe('Tomorrow');
    expect(relativeDay('2026-12-05', '2026-12-08')).toBe('3 days ago');
    expect(relativeDay('2027-02-01', '2026-12-08')).toBeNull();
  });
});

describe('audit change summary', () => {
  it('lists changed limits when new values sit beside "before"', () => {
    const before = {
      name: 'Starter',
      monthly_price_usd_cents: 500,
      entitlements: { maxProjects: 20, aiRequestsPerMonth: 250, sso: false },
    };
    const metadata = {
      before,
      monthlyPriceUsdCents: 500,
      entitlements: { maxProjects: 15, aiRequestsPerMonth: 300, sso: false },
    };
    const { after, used } = afterSnapshot(metadata, before);
    expect(diffSnapshots(before, after)).toEqual([
      { key: 'maxProjects', from: 20, to: 15 },
      { key: 'aiRequestsPerMonth', from: 250, to: 300 },
    ]);
    expect([...used].sort()).toEqual(['entitlements', 'monthlyPriceUsdCents']);
  });
  it('uses an explicit "after" when present', () => {
    const { after } = afterSnapshot({ before: { a: 1 }, after: { a: 2 } }, { a: 1 });
    expect(diffSnapshots({ a: 1 }, after)).toEqual([{ key: 'a', from: 1, to: 2 }]);
  });
});

describe('workspace areas by role', () => {
  const can = (
    role: keyof typeof SYSTEM_ROLE_PERMISSIONS,
    area: 'members' | 'billing' | 'dashboard',
  ) => areaAllowed(SYSTEM_ROLE_PERMISSIONS[role], area);
  it('keeps members and guests out of member management and billing', () => {
    for (const role of ['member', 'guest', 'project_manager'] as const) {
      expect(can(role, 'members')).toBe(false);
      expect(can(role, 'billing')).toBe(false);
    }
  });
  it('lets owners and admins manage members and see plan usage', () => {
    for (const role of ['owner', 'admin'] as const) {
      expect(can(role, 'members')).toBe(true);
      expect(can(role, 'billing')).toBe(true);
    }
  });
  it('shows the dashboard to members but not guests', () => {
    expect(can('member', 'dashboard')).toBe(true);
    expect(can('guest', 'dashboard')).toBe(false);
  });
});
