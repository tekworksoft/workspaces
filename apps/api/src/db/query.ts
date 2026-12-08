import type pg from 'pg';
import type { Db } from './database.service.js';

export type Row = Record<string, unknown>;

export async function many<T extends pg.QueryResultRow = Row>(
  db: Db,
  sql: string,
  params: unknown[] = [],
): Promise<T[]> {
  const result = await db.query<T>(sql, params);
  return result.rows;
}

export async function first<T extends pg.QueryResultRow = Row>(
  db: Db,
  sql: string,
  params: unknown[] = [],
): Promise<T | undefined> {
  return (await many<T>(db, sql, params))[0];
}

/** For statements that always return exactly one row (INSERT ... RETURNING, SELECT fn()). */
export async function single<T extends pg.QueryResultRow = Row>(
  db: Db,
  sql: string,
  params: unknown[] = [],
): Promise<T> {
  const row = await first<T>(db, sql, params);
  if (row === undefined) throw new Error('Query returned no rows');
  return row;
}

export function required<T>(value: T | undefined | null, what: string): T {
  if (value === undefined || value === null) throw new Error(`Missing ${what}`);
  return value;
}

/**
 * Runs queries one after another on a single client. A pg client cannot run
 * queries concurrently (pg queues them and warns), so this replaces Promise.all
 * for several reads inside one transaction while keeping tuple types.
 */
export async function inSequence<T extends unknown[]>(
  ...thunks: { [K in keyof T]: () => Promise<T[K]> }
): Promise<T> {
  const results: unknown[] = [];
  for (const thunk of thunks) results.push(await thunk());
  return results as T;
}
