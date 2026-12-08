import { Inject, Injectable } from '@nestjs/common';
import type {
  AdminAiProviderInput,
  AdminAuditQuery,
  AdminUsersQuery,
  AdminWorkspacesQuery,
} from '@taskforge/shared';
import { AiRouterService } from '../ai/ai-router.service.js';
import type { AuthUser } from '../auth/auth-user.js';
import { DatabaseService } from '../db/database.service.js';
import { withPgErrors } from '../db/pg-errors.js';
import { single } from '../db/query.js';

const KEY_REF = /^[A-Z][A-Z0-9_]{0,62}_API_KEY$/;

interface ProviderRow {
  id: string;
  apiKeyRef: string | null;
  provider: string;
  [key: string]: unknown;
}

/**
 * Platform administration. Authorization lives in the database: every
 * app.admin_* function checks app.is_platform_admin() and audits changes with
 * the admin as actor, so this service only shapes requests and responses.
 */
@Injectable()
export class AdminService {
  constructor(
    @Inject(DatabaseService) private readonly db: DatabaseService,
    @Inject(AiRouterService) private readonly router: AiRouterService,
  ) {}

  private call<T>(user: AuthUser, sql: string, params: unknown[] = []): Promise<T> {
    return withPgErrors(
      this.db.asUser(user, async (db) => (await single<{ v: T }>(db, sql, params)).v),
    );
  }

  me(user: AuthUser) {
    return this.call<string | null>(user, 'select app.my_platform_role() as v').then((role) => ({
      role,
    }));
  }

  overview(user: AuthUser) {
    return this.call<unknown>(user, 'select app.admin_overview() as v');
  }

  /** Paged, sorted and filtered in the database; only one page is sent back. */
  private async page(
    user: AuthUser,
    fn: 'admin_workspaces_page' | 'admin_users_page' | 'admin_audit_page',
    q: { page: number; pageSize: number } & Record<string, unknown>,
  ) {
    const { page, pageSize, ...rest } = q;
    const query = { ...rest, limit: pageSize, offset: (page - 1) * pageSize };
    const result = await this.call<{ total: number; items: unknown[] }>(
      user,
      `select app.${fn}($1) as v`,
      [query],
    );
    return { ...result, page, pageSize };
  }

  workspaces(user: AuthUser, q: AdminWorkspacesQuery) {
    return this.page(user, 'admin_workspaces_page', q);
  }

  storage(user: AuthUser) {
    return this.call<unknown>(user, 'select app.admin_storage_summary() as v');
  }

  workspace(user: AuthUser, id: string) {
    return this.call<unknown>(user, 'select app.admin_workspace($1) as v', [id]);
  }

  async setPlan(
    user: AuthUser,
    id: string,
    planCode: string,
    periodEnd: string | undefined,
    reason: string,
  ) {
    await this.call(user, 'select app.admin_set_plan($1, $2, $3, $4) as v', [
      id,
      planCode,
      periodEnd ?? null,
      reason,
    ]);
    return this.workspace(user, id);
  }

  async setStatus(user: AuthUser, id: string, status: string, reason: string) {
    await this.call(user, 'select app.admin_set_workspace_status($1, $2, $3) as v', [
      id,
      status,
      reason,
    ]);
    return this.workspace(user, id);
  }

  async setOverrides(user: AuthUser, id: string, overrides: unknown, reason: string) {
    await this.call(user, 'select app.admin_set_overrides($1, $2, $3) as v', [
      id,
      overrides,
      reason,
    ]);
    return this.workspace(user, id);
  }

  users(user: AuthUser, q: AdminUsersQuery) {
    return this.page(user, 'admin_users_page', q);
  }

  async setPlatformAdmin(user: AuthUser, userId: string, admin: boolean) {
    await this.call(user, 'select app.admin_set_platform_admin($1, $2) as v', [userId, admin]);
    return { userId, isPlatformAdmin: admin };
  }

  plans(user: AuthUser) {
    return this.call<unknown>(user, 'select app.admin_plans() as v');
  }

  async updatePlan(
    user: AuthUser,
    code: string,
    input: {
      name: string;
      monthlyPriceUsdCents: number | null;
      entitlements: Record<string, unknown>;
      isPublic: boolean;
      isActive: boolean;
    },
  ) {
    await this.call(user, 'select app.admin_update_plan($1, $2, $3, $4, $5, $6) as v', [
      code,
      input.name,
      input.monthlyPriceUsdCents,
      input.entitlements,
      input.isPublic,
      input.isActive,
    ]);
    return this.plans(user);
  }

  /** Adds whether the server actually has each provider's key, without revealing it. */
  async aiProviders(user: AuthUser) {
    const rows = await this.call<ProviderRow[]>(user, 'select app.admin_ai_providers() as v');
    return rows.map((r) => ({
      ...r,
      keyPresent:
        r.provider === 'ollama' ||
        Boolean(r.apiKeyRef && KEY_REF.test(r.apiKeyRef) && process.env[r.apiKeyRef]),
    }));
  }

  async saveAiProvider(user: AuthUser, id: string | null, input: AdminAiProviderInput) {
    await this.call(user, 'select app.admin_save_ai_provider($1, $2) as v', [id, input]);
    this.router.invalidate();
    return this.aiProviders(user);
  }

  async deleteAiProvider(user: AuthUser, id: string) {
    await this.call(user, 'select app.admin_delete_ai_provider($1) as v', [id]);
    this.router.invalidate();
    return this.aiProviders(user);
  }

  audit(user: AuthUser, q: AdminAuditQuery) {
    return this.page(user, 'admin_audit_page', q);
  }
}
