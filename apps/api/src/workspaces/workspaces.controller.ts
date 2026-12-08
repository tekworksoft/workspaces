import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Inject,
  Param,
  Patch,
  Post,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import {
  acceptInvitationSchema,
  createWorkspaceSchema,
  INVITABLE_ROLES,
  inviteMembersSchema,
  uuid,
} from '@taskforge/shared';
import { z } from 'zod';
import { type AuthUser, CurrentUser } from '../auth/auth-user.js';
import { ZodPipe } from '../common/zod.pipe.js';
import { WorkspacesService } from './workspaces.service.js';

const id = new ZodPipe(uuid);

@ApiTags('workspaces')
@ApiBearerAuth()
@Controller()
export class WorkspacesController {
  constructor(@Inject(WorkspacesService) private readonly workspaces: WorkspacesService) {}

  @Post('workspaces')
  create(
    @CurrentUser() user: AuthUser,
    @Body(new ZodPipe(createWorkspaceSchema)) body: z.infer<typeof createWorkspaceSchema>,
  ) {
    return this.workspaces.create(user, body);
  }

  @Get('workspaces')
  list(@CurrentUser() user: AuthUser) {
    return this.workspaces.listMine(user);
  }

  @Get('workspaces/by-slug/:slug')
  bySlug(
    @CurrentUser() user: AuthUser,
    @Param('slug', new ZodPipe(z.string().max(48))) slug: string,
  ) {
    return this.workspaces.getBySlug(user, slug);
  }

  @Get('workspaces/:workspaceId/seats')
  seats(@CurrentUser() user: AuthUser, @Param('workspaceId', id) workspaceId: string) {
    return this.workspaces.seatUsage(user, workspaceId);
  }

  @Get('workspaces/:workspaceId/entitlements')
  entitlements(@CurrentUser() user: AuthUser, @Param('workspaceId', id) workspaceId: string) {
    return this.workspaces.entitlements(user, workspaceId);
  }

  @Get('workspaces/:workspaceId/members')
  members(@CurrentUser() user: AuthUser, @Param('workspaceId', id) workspaceId: string) {
    return this.workspaces.listMembers(user, workspaceId);
  }

  @Patch('workspaces/:workspaceId/members/:userId')
  @HttpCode(204)
  changeRole(
    @CurrentUser() user: AuthUser,
    @Param('workspaceId', id) workspaceId: string,
    @Param('userId', id) userId: string,
    @Body(new ZodPipe(z.object({ role: z.enum(INVITABLE_ROLES) }))) body: { role: string },
  ) {
    return this.workspaces.changeRole(user, workspaceId, userId, body.role);
  }

  @Delete('workspaces/:workspaceId/members/:userId')
  @HttpCode(204)
  removeMember(
    @CurrentUser() user: AuthUser,
    @Param('workspaceId', id) workspaceId: string,
    @Param('userId', id) userId: string,
  ) {
    return this.workspaces.removeMember(user, workspaceId, userId);
  }

  @Get('workspaces/:workspaceId/invitations')
  invitations(@CurrentUser() user: AuthUser, @Param('workspaceId', id) workspaceId: string) {
    return this.workspaces.listInvitations(user, workspaceId);
  }

  @Post('workspaces/:workspaceId/invitations')
  invite(
    @CurrentUser() user: AuthUser,
    @Param('workspaceId', id) workspaceId: string,
    @Body(new ZodPipe(inviteMembersSchema)) body: z.infer<typeof inviteMembersSchema>,
  ) {
    return this.workspaces.invite(user, workspaceId, body);
  }

  @Delete('invitations/:invitationId')
  @HttpCode(204)
  revoke(@CurrentUser() user: AuthUser, @Param('invitationId', id) invitationId: string) {
    return this.workspaces.revokeInvitation(user, invitationId);
  }

  @Post('invitations/accept')
  accept(
    @CurrentUser() user: AuthUser,
    @Body(new ZodPipe(acceptInvitationSchema)) body: { token: string },
  ) {
    return this.workspaces.acceptInvitation(user, body.token);
  }
}
