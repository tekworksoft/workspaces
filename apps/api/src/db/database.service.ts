import { Inject, Injectable, type OnModuleDestroy } from '@nestjs/common';
import pg from 'pg';

// DATE columns are calendar days, not instants: keep them as 'YYYY-MM-DD'
// instead of converting to a JavaScript Date at local midnight (which then
// serializes as a UTC timestamp and shifts across time zones).
pg.types.setTypeParser(pg.types.builtins.DATE, (value: string) => value);
import { ENV, type Env } from '../config/env.js';
import type { AuthUser } from '../auth/auth-user.js';

export type Db = pg.PoolClient;

export interface TxOptions {
  /** Attribution recorded on activity entries written in this transaction. */
  activitySource?: 'user' | 'automation' | 'import' | 'ai' | 'system';
  settings?: Record<string, string>;
}

/**
 * All user-initiated queries run through `asUser`: the transaction assumes the
 * `authenticated` role with the caller's JWT claims, so PostgreSQL row-level
 * security applies to the API exactly as it does to direct Supabase clients.
 * `asService` is reserved for metering, audit and background work.
 */
@Injectable()
export class DatabaseService implements OnModuleDestroy {
  readonly pool: pg.Pool;

  constructor(@Inject(ENV) env: Env) {
    this.pool = new pg.Pool({
      connectionString: env.DATABASE_URL,
      max: env.DATABASE_POOL_MAX,
      idleTimeoutMillis: 30_000,
      application_name: 'taskforge-api',
    });
  }

  async asUser<T>(user: AuthUser, fn: (db: Db) => Promise<T>, opts: TxOptions = {}): Promise<T> {
    return this.transaction(async (db) => {
      await db.query(
        `select set_config('request.jwt.claims', $1, true),
                set_config('request.jwt.claim.sub', $2, true),
                set_config('app.activity_source', $3, true)`,
        [JSON.stringify(user.claims), user.id, opts.activitySource ?? 'user'],
      );
      await this.applySettings(db, opts.settings);
      await db.query('set local role authenticated');
      return fn(db);
    });
  }

  async asService<T>(fn: (db: Db) => Promise<T>, opts: TxOptions = {}): Promise<T> {
    return this.transaction(async (db) => {
      await db.query(`select set_config('app.activity_source', $1, true)`, [
        opts.activitySource ?? 'system',
      ]);
      await this.applySettings(db, opts.settings);
      await db.query('set local role service_role');
      return fn(db);
    });
  }

  async ping(): Promise<boolean> {
    const res = await this.pool.query<{ ok: number }>('select 1 as ok');
    return res.rows[0]?.ok === 1;
  }

  private async applySettings(db: Db, settings: Record<string, string> | undefined): Promise<void> {
    for (const [key, value] of Object.entries(settings ?? {})) {
      if (!/^app\.[a-z_]+$/.test(key)) throw new Error(`Refusing unsafe setting name ${key}`);
      await db.query('select set_config($1, $2, true)', [key, value]);
    }
  }

  private async transaction<T>(fn: (db: Db) => Promise<T>): Promise<T> {
    const client = await this.pool.connect();
    try {
      // Set per transaction rather than as a connection parameter, so it also
      // applies through Supabase's transaction pooler.
      await client.query('begin; set local statement_timeout = 15000');
      const result = await fn(client);
      await client.query('commit');
      return result;
    } catch (err) {
      await client.query('rollback').catch(() => undefined);
      throw err;
    } finally {
      client.release();
    }
  }

  async onModuleDestroy(): Promise<void> {
    await this.pool.end();
  }
}
