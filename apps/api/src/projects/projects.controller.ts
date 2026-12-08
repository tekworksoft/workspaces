import { Body, Controller, Delete, Get, Inject, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import {
  createProjectSchema,
  updateProjectSchema,
  uuid,
  type CreateProjectInput,
  type UpdateProjectInput,
} from '@taskforge/shared';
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

  @Patch('projects/:projectId')
  update(
    @CurrentUser() user: AuthUser,
    @Param('projectId', id) projectId: string,
    @Body(new ZodPipe(updateProjectSchema)) body: UpdateProjectInput,
  ) {
    return this.projects.update(user, projectId, body);
  }

  @Post('projects/:projectId/archive')
  archive(@CurrentUser() user: AuthUser, @Param('projectId', id) projectId: string) {
    return this.projects.setArchived(user, projectId, true);
  }

  @Post('projects/:projectId/restore')
  restore(@CurrentUser() user: AuthUser, @Param('projectId', id) projectId: string) {
    return this.projects.setArchived(user, projectId, false);
  }

  /** Storage paths of every file in the project, so the client can remove them before deleting. */
  @Get('projects/:projectId/file-paths')
  filePaths(@CurrentUser() user: AuthUser, @Param('projectId', id) projectId: string) {
    return this.projects.filePaths(user, projectId);
  }

  @Delete('projects/:projectId')
  remove(
    @CurrentUser() user: AuthUser,
    @Param('projectId', id) projectId: string,
    @Body(new ZodPipe(z.object({ confirm: z.string().max(20) }))) body: { confirm: string },
  ) {
    return this.projects.remove(user, projectId, body.confirm);
  }
}
