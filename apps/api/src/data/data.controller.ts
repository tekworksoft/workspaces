import { Body, Controller, Get, Header, Inject, Param, Post, Query, Res } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { importTasksSchema, uuid } from '@taskforge/shared';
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

  /** CSV download of the tasks the caller can see; counts toward the monthly export allowance. */
  @Get('workspaces/:workspaceId/export/tasks')
  @Header('cache-control', 'no-store')
  async exportTasks(
    @CurrentUser() user: AuthUser,
    @Param('workspaceId', id) workspaceId: string,
    @Query('projectId', optionalProject) projectId: string | undefined,
    @Res() res: Response,
  ): Promise<void> {
    const { csv, count } = await this.data.exportTasks(user, workspaceId, projectId);
    const date = new Date().toISOString().slice(0, 10);
    res
      .status(200)
      .set({
        'content-type': 'text/csv; charset=utf-8',
        'content-disposition': `attachment; filename="tasks-${date}.csv"`,
        'x-row-count': String(count),
      })
      // A byte-order mark makes Excel open UTF-8 correctly.
      .send(`\uFEFF${csv}`);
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
