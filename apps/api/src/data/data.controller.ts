import { Body, Controller, Get, Header, Inject, Param, Post, Query, Res } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { EXPORT_FORMATS, importTasksSchema, uuid, type ExportFormat } from '@taskforge/shared';
import type { Response } from 'express';
import { z } from 'zod';
import { type AuthUser, CurrentUser } from '../auth/auth-user.js';
import { ZodPipe } from '../common/zod.pipe.js';
import { DataService } from './data.service.js';

const id = new ZodPipe(uuid);
const optionalProject = new ZodPipe(uuid.optional());

@ApiTags('data')
@ApiBearerAuth()
@Controller()
export class DataController {
  constructor(@Inject(DataService) private readonly data: DataService) {}

  /**
   * Download of the tasks the caller can see as CSV, Excel, PDF, Word or
   * PowerPoint; one download counts as one export toward the monthly allowance.
   */
  @Get('workspaces/:workspaceId/export/tasks')
  @Header('cache-control', 'no-store')
  async exportTasks(
    @CurrentUser() user: AuthUser,
    @Param('workspaceId', id) workspaceId: string,
    @Query('projectId', optionalProject) projectId: string | undefined,
    @Query('format', new ZodPipe(z.enum(EXPORT_FORMATS).default('csv'))) format: ExportFormat,
    @Res() res: Response,
  ): Promise<void> {
    const out = await this.data.exportTasks(user, workspaceId, projectId, format);
    const date = new Date().toISOString().slice(0, 10);
    res
      .status(200)
      .set({
        'content-type': out.contentType,
        'content-disposition': `attachment; filename="tasks-${date}.${out.extension}"`,
        'x-row-count': String(out.count),
      })
      .send(out.body);
  }

  @Post('workspaces/:workspaceId/import/tasks')
  importTasks(
    @CurrentUser() user: AuthUser,
    @Param('workspaceId', id) workspaceId: string,
    @Body(new ZodPipe(importTasksSchema)) body: z.infer<typeof importTasksSchema>,
  ) {
    return this.data.importTasks(user, workspaceId, body.projectId, body.rows, body.dryRun);
  }

  @Get('workspaces/:workspaceId/dashboard')
  dashboard(
    @CurrentUser() user: AuthUser,
    @Param('workspaceId', id) workspaceId: string,
    @Query('projectId', optionalProject) projectId: string | undefined,
  ) {
    return this.data.dashboard(user, workspaceId, projectId);
  }
}
