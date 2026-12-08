import {
  Body,
  Controller,
  Delete,
  Get,
  Inject,
  Param,
  Patch,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import {
  adminAiProviderSchema,
  adminAuditQuerySchema,
  adminOverridesSchema,
  adminSetPlanSchema,
  adminSetStatusSchema,
  adminUpdatePlanSchema,
  adminUsersQuerySchema,
  adminWorkspacesQuerySchema,
  uuid,
  type AdminAiProviderInput,
  type AdminAuditQuery,
  type AdminUsersQuery,
  type AdminWorkspacesQuery,
} from '@taskforge/shared';
import { z } from 'zod';
import { type AuthUser, CurrentUser } from '../auth/auth-user.js';
import { ZodPipe } from '../common/zod.pipe.js';
import { AdminService } from './admin.service.js';

const id = new ZodPipe(uuid);
const planCode = new ZodPipe(z.string().regex(/^[a-z][a-z0-9_]{1,30}$/));

/** Super Admin endpoints. The database refuses every call from non-admins. */
@ApiTags('admin')
@ApiBearerAuth()
@Controller('admin')
export class AdminController {
  constructor(@Inject(AdminService) private readonly admin: AdminService) {}

  @Get('me')
  me(@CurrentUser() user: AuthUser) {
    return this.admin.me(user);
  }

  @Get('overview')
  overview(@CurrentUser() user: AuthUser) {
    return this.admin.overview(user);
  }

  @Get('workspaces')
  workspaces(
    @CurrentUser() user: AuthUser,
    @Query(new ZodPipe(adminWorkspacesQuerySchema)) q: AdminWorkspacesQuery,
  ) {
    return this.admin.workspaces(user, q);
  }

  @Get('storage')
  storage(@CurrentUser() user: AuthUser) {
    return this.admin.storage(user);
  }

  @Get('workspaces/:workspaceId')
  workspace(@CurrentUser() user: AuthUser, @Param('workspaceId', id) workspaceId: string) {
    return this.admin.workspace(user, workspaceId);
  }

  @Post('workspaces/:workspaceId/plan')
  setPlan(
    @CurrentUser() user: AuthUser,
    @Param('workspaceId', id) workspaceId: string,
    @Body(new ZodPipe(adminSetPlanSchema)) body: z.infer<typeof adminSetPlanSchema>,
  ) {
    return this.admin.setPlan(user, workspaceId, body.planCode, body.periodEnd, body.reason);
  }

  @Post('workspaces/:workspaceId/status')
  setStatus(
    @CurrentUser() user: AuthUser,
    @Param('workspaceId', id) workspaceId: string,
    @Body(new ZodPipe(adminSetStatusSchema)) body: z.infer<typeof adminSetStatusSchema>,
  ) {
    return this.admin.setStatus(user, workspaceId, body.status, body.reason);
  }

  @Post('workspaces/:workspaceId/overrides')
  setOverrides(
    @CurrentUser() user: AuthUser,
    @Param('workspaceId', id) workspaceId: string,
    @Body(new ZodPipe(adminOverridesSchema)) body: z.infer<typeof adminOverridesSchema>,
  ) {
    return this.admin.setOverrides(user, workspaceId, body.overrides, body.reason);
  }

  @Get('users')
  users(
    @CurrentUser() user: AuthUser,
    @Query(new ZodPipe(adminUsersQuerySchema)) q: AdminUsersQuery,
  ) {
    return this.admin.users(user, q);
  }

  @Post('users/:userId/platform-admin')
  setPlatformAdmin(
    @CurrentUser() user: AuthUser,
    @Param('userId', id) userId: string,
    @Body(new ZodPipe(z.object({ admin: z.boolean() }))) body: { admin: boolean },
  ) {
    return this.admin.setPlatformAdmin(user, userId, body.admin);
  }

  @Get('plans')
  plans(@CurrentUser() user: AuthUser) {
    return this.admin.plans(user);
  }

  @Patch('plans/:code')
  updatePlan(
    @CurrentUser() user: AuthUser,
    @Param('code', planCode) code: string,
    @Body(new ZodPipe(adminUpdatePlanSchema)) body: z.infer<typeof adminUpdatePlanSchema>,
  ) {
    return this.admin.updatePlan(user, code, body);
  }

  @Get('ai-providers')
  aiProviders(@CurrentUser() user: AuthUser) {
    return this.admin.aiProviders(user);
  }

  @Post('ai-providers')
  createAiProvider(
    @CurrentUser() user: AuthUser,
    @Body(new ZodPipe(adminAiProviderSchema)) body: AdminAiProviderInput,
  ) {
    return this.admin.saveAiProvider(user, null, body);
  }

  @Put('ai-providers/:providerId')
  updateAiProvider(
    @CurrentUser() user: AuthUser,
    @Param('providerId', id) providerId: string,
    @Body(new ZodPipe(adminAiProviderSchema)) body: AdminAiProviderInput,
  ) {
    return this.admin.saveAiProvider(user, providerId, body);
  }

  @Delete('ai-providers/:providerId')
  deleteAiProvider(@CurrentUser() user: AuthUser, @Param('providerId', id) providerId: string) {
    return this.admin.deleteAiProvider(user, providerId);
  }

  @Get('audit')
  audit(
    @CurrentUser() user: AuthUser,
    @Query(new ZodPipe(adminAuditQuerySchema)) q: AdminAuditQuery,
  ) {
    return this.admin.audit(user, q);
  }
}
