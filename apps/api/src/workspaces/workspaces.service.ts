import { createHash, randomBytes } from 'node:crypto';
import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import type { CreateWorkspaceInput, InviteMembersInput } from '@taskforge/shared';
import type { AuthUser } from '../auth/auth-user.js';
import { ENV, type Env } from '../config/env.js';
import { type Db, DatabaseService } from '../db/database.service.js';
import { withPgErrors } from '../db/pg-errors.js';
import { EmailService } from '../email/email.service.js';
import { buildWorkspaceDefaults } from './workspace-defaults.js';
import { many, single } from '../db/query.js';

export interface WorkspaceSummary {
  id: string;
  slug: string;
  name: string;
  logoPath: string | null;
  role: string;
  permissions: string[];
  planCode: string;
  timezone: string;
  methodology: string;
}

export const hashToken = (token: string) => createHash('sha256').update(token).digest('hex');

@Injectable()
export class WorkspacesService {
  constructor(
    @Inject(DatabaseService) private readonly db: DatabaseService,
    @Inject(EmailService) private readonly email: EmailService,
    @Inject(ENV) private readonly env: Env,
  ) {}

  async create(user: AuthUser, input: CreateWorkspaceInput): Promise<WorkspaceSummary> {
    const id = await withPgErrors(
      this.db.asUser(user, async (db) => {
        const row = await single<{ id: string }>(db, 'select app.create_workspace($1, $2) as id', [
          input,
          buildWorkspaceDefaults(),
        ]);
        return row.id;
      }),
    );
    const ws = await this.getById(user, id);
    await this.email.enqueue([
      {
        template: 'workspace_created',
        to: user.email,
        workspaceId: id,
        dedupeKey: `workspace_created:${id}`,
        params: {
          name: user.email.split('@')[0] ?? '',
          workspaceName: ws.name,
          url: `${this.env.APP_URL}/w/${ws.slug}`,
        },
      },
    ]);
    return ws;
  }

  async listMine(user: AuthUser): Promise<WorkspaceSummary[]> {
    return this.db.asUser(user, (db) => this.query(db, 'm.user_id = auth.uid()', []));
  }

  async getBySlug(user: AuthUser, slug: string): Promise<WorkspaceSummary> {
    const rows = await this.db.asUser(user, (db) => this.query(db, 'w.slug = $1', [slug]));
    if (!rows[0]) throw new NotFoundException({ code: 'NOT_FOUND' });
    return rows[0];
  }

  async getById(user: AuthUser, id: string): Promise<WorkspaceSummary> {
    const rows = await this.db.asUser(user, (db) => this.query(db, 'w.id = $1', [id]));
    if (!rows[0]) throw new NotFoundException({ code: 'NOT_FOUND' });
    return rows[0];
  }

  private async query(db: Db, where: string, params: unknown[]): Promise<WorkspaceSummary[]> {
    const rows = await many<WorkspaceSummary>(
      db,
      `select w.id, w.slug, w.name, w.logo_path as "logoPath", r.key as role, r.permissions,
              s.plan_code as "planCode", w.timezone, w.methodology
         from public.workspaces w
         join public.workspace_members m on m.workspace_id = w.id and m.user_id = auth.uid() and m.status = 'active'
         join public.roles r on r.id = m.role_id
         join public.subscriptions s on s.workspace_id = w.id
        where ${where}
        order by w.name`,
      params,
    );
    return rows;
  }

  async seatUsage(user: AuthUser, workspaceId: string) {
    return withPgErrors(
      this.db.asUser(user, async (db) => {
        const row = await single<{ usage: unknown }>(db, 'select app.seat_usage($1) as usage', [
          workspaceId,
        ]);
        return row.usage;
      }),
    );
  }

  async entitlements(user: AuthUser, workspaceId: string) {
    return withPgErrors(
      this.db.asUser(user, async (db) => {
        const row = await single<{
          ent: unknown;
          ai: unknown;
          docs: unknown;
          storage: unknown;
          member: boolean;
        }>(
          db,
          `select app.is_member($1) as member, app.entitlements($1) as ent,
                  app.usage_summary($1, 'ai_request', 'aiRequestsPerMonth') as ai,
                  app.usage_summary($1, 'ai_document_analysis', 'aiDocumentAnalysesPerMonth') as docs,
                  app.storage_usage($1) as storage`,
          [workspaceId],
        );
        return {
          entitlements: row.ent,
          usage: { aiRequests: row.ai, aiDocumentAnalyses: row.docs, storage: row.storage },
        };
      }),
    );
  }

  /**
   * Invites are all-or-nothing: if the batch would exceed the seat limit the
   * transaction rolls back and the client receives SEAT_LIMIT_REACHED with usage.
   */
  async invite(user: AuthUser, workspaceId: string, input: InviteMembersInput) {
    const created = await withPgErrors(
      this.db.asUser(user, async (db) => {
        const out: { id: string; email: string; role: string; token: string }[] = [];
        for (const inv of input.invitations) {
          const token = randomBytes(32).toString('base64url');
          const row = await single<{ id: string }>(
            db,
            'select app.invite_member($1, $2, $3, $4) as id',
            [workspaceId, inv.email, inv.role, hashToken(token)],
          );
          out.push({ id: row.id, email: inv.email, role: inv.role, token });
        }
        const rows = await many<{ name: string; inviter: string }>(
          db,
          `select w.name, p.display_name as inviter from public.workspaces w, public.profiles p
            where w.id = $1 and p.id = auth.uid()`,
          [workspaceId],
        );
        return {
          invitations: out,
          workspaceName: rows[0]?.name ?? '',
          inviterName: rows[0]?.inviter ?? '',
        };
      }),
    );
    await this.email.enqueue(
      created.invitations.map((inv) => ({
        template: 'workspace_invitation',
        to: inv.email,
        workspaceId,
        dedupeKey: `invitation:${inv.id}`,
        params: {
          inviterName: created.inviterName,
          workspaceName: created.workspaceName,
          roleName: inv.role.replace('_', ' '),
          url: `${this.env.APP_URL}/invite/${inv.token}`,
        },
      })),
    );
    // The inviter may share the link directly (e.g. when email is delayed); the
    // token is only ever stored hashed, so this response is the one place it exists.
    return created.invitations.map(({ id, email, role, token }) => ({
      id,
      email,
      role,
      url: `${this.env.APP_URL}/invite/${token}`,
    }));
  }

  async acceptInvitation(user: AuthUser, token: string): Promise<WorkspaceSummary> {
    const id = await withPgErrors(
      this.db.asUser(user, async (db) => {
        const row = await single<{ id: string }>(db, 'select app.accept_invitation($1) as id', [
          hashToken(token),
        ]);
        return row.id;
      }),
    );
    return this.getById(user, id);
  }

  async listMembers(user: AuthUser, workspaceId: string) {
    return this.db.asUser(user, async (db) => {
      const rows = await many(
        db,
        `select m.user_id as "userId", p.display_name as "displayName", p.email, p.avatar_url as "avatarUrl",
                r.key as role, r.name as "roleName", m.status, m.joined_at as "joinedAt"
           from public.workspace_members m
           join public.profiles p on p.id = m.user_id
           join public.roles r on r.id = m.role_id
          where m.workspace_id = $1
          order by p.display_name`,
        [workspaceId],
      );
      return rows;
    });
  }

  async listInvitations(user: AuthUser, workspaceId: string) {
    return this.db.asUser(user, async (db) => {
      const rows = await many(
        db,
        `select i.id, i.email, r.key as role, i.status, i.expires_at as "expiresAt", i.created_at as "createdAt"
           from public.invitations i join public.roles r on r.id = i.role_id
          where i.workspace_id = $1 and i.status = 'pending' and i.expires_at > now()
          order by i.created_at desc`,
        [workspaceId],
      );
      return rows;
    });
  }

  async revokeInvitation(user: AuthUser, invitationId: string): Promise<void> {
    await withPgErrors(
      this.db.asUser(user, (db) => db.query('select app.revoke_invitation($1)', [invitationId])),
    );
  }

  async changeRole(
    user: AuthUser,
    workspaceId: string,
    userId: string,
    role: string,
  ): Promise<void> {
    await withPgErrors(
      this.db.asUser(user, (db) =>
        db.query('select app.change_member_role($1, $2, $3)', [workspaceId, userId, role]),
      ),
    );
  }

  async removeMember(user: AuthUser, workspaceId: string, userId: string): Promise<void> {
    await withPgErrors(
      this.db.asUser(user, (db) =>
        db.query('select app.remove_member($1, $2)', [workspaceId, userId]),
      ),
    );
  }
}
