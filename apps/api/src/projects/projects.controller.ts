import { Body, Controller, Get, Inject, Param, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { createProjectSchema, uuid, type CreateProjectInput } from '@taskforge/shared';
import { z } from 'zod';
import { type AuthUser, CurrentUser } from '../auth/auth-user.js';
import { ZodPipe } from '../common/zod.pipe.js';
import { ProjectsService } from './projects.service.js';

const id = new ZodPipe(uuid);

@ApiTags('projects')
@ApiBearerAuth()
@Controller()
export class ProjectsController {
  constructor(@Inject(ProjectsService) private readonly projects: ProjectsService) {}

  @Get('workspaces/:workspaceId/projects')
  list(
    @CurrentUser() user: AuthUser,
    @Param('workspaceId', id) workspaceId: string,
    @Query('archived', new ZodPipe(z.enum(['true', 'false']).default('false'))) archived: string,
  ) {
    return this.projects.list(user, workspaceId, archived === 'true');
  }

  @Post('workspaces/:workspaceId/projects')
  create(
    @CurrentUser() user: AuthUser,
    @Param('workspaceId', id) workspaceId: string,
    @Body(new ZodPipe(createProjectSchema)) body: CreateProjectInput,
  ) {
    return this.projects.create(user, workspaceId, body);
  }

  @Get('projects/:projectId')
  get(@CurrentUser() user: AuthUser, @Param('projectId', id) projectId: string) {
    return this.projects.get(user, projectId);
  }

  @Post('projects/:projectId/archive')
  archive(@CurrentUser() user: AuthUser, @Param('projectId', id) projectId: string) {
    return this.projects.setArchived(user, projectId, true);
  }

  @Post('projects/:projectId/restore')
  restore(@CurrentUser() user: AuthUser, @Param('projectId', id) projectId: string) {
    return this.projects.setArchived(user, projectId, false);
  }
}
