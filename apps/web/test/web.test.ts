import { describe, expect, it } from 'vitest';
import { safeNext } from '../src/features/auth/auth-pages';
import { positionBetween } from '../src/features/tasks/board-view';
import { ApiError } from '../src/lib/api';
import { computeWindow } from '../src/lib/windowing';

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

describe('computeWindow', () => {
  it('renders only visible rows plus overscan', () => {
    const w = computeWindow(10_000, 44, 4400, 440, 5);
    expect(w.start).toBe(95);
    expect(w.end).toBe(115);
    expect(w.offsetTop).toBe(95 * 44);
    expect(w.totalHeight).toBe(440_000);
  });
  it('clamps at the edges', () => {
    const w = computeWindow(3, 44, 0, 800, 10);
    expect(w).toMatchObject({ start: 0, end: 3 });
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
