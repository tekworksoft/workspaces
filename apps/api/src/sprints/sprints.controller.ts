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
  completeSprintSchema,
  createSprintSchema,
  startSprintSchema,
  updateSprintSchema,
  uuid,
  type CreateSprintInput,
  type UpdateSprintInput,
} from '@taskforge/shared';
import type { z } from 'zod';
import { type AuthUser, CurrentUser } from '../auth/auth-user.js';
import { ZodPipe } from '../common/zod.pipe.js';
import { SprintsService } from './sprints.service.js';

const id = new ZodPipe(uuid);

@ApiTags('sprints')
@ApiBearerAuth()
@Controller()
export class SprintsController {
  constructor(@Inject(SprintsService) private readonly sprints: SprintsService) {}

  @Get('projects/:projectId/sprints')
  list(@CurrentUser() user: AuthUser, @Param('projectId', id) projectId: string) {
    return this.sprints.list(user, projectId);
  }

  @Post('projects/:projectId/sprints')
  create(
    @CurrentUser() user: AuthUser,
    @Param('projectId', id) projectId: string,
    @Body(new ZodPipe(createSprintSchema)) body: CreateSprintInput,
  ) {
    return this.sprints.create(user, projectId, body);
  }

  @Patch('sprints/:sprintId')
  update(
    @CurrentUser() user: AuthUser,
    @Param('sprintId', id) sprintId: string,
    @Body(new ZodPipe(updateSprintSchema)) body: UpdateSprintInput,
  ) {
    return this.sprints.update(user, sprintId, body);
  }

  @Delete('sprints/:sprintId')
  @HttpCode(204)
  remove(@CurrentUser() user: AuthUser, @Param('sprintId', id) sprintId: string) {
    return this.sprints.remove(user, sprintId);
  }

  @Post('sprints/:sprintId/start')
  start(
    @CurrentUser() user: AuthUser,
    @Param('sprintId', id) sprintId: string,
    @Body(new ZodPipe(startSprintSchema)) body: z.infer<typeof startSprintSchema>,
  ) {
    return this.sprints.start(user, sprintId, body.startDate, body.endDate);
  }

  @Post('sprints/:sprintId/complete')
  complete(
    @CurrentUser() user: AuthUser,
    @Param('sprintId', id) sprintId: string,
    @Body(new ZodPipe(completeSprintSchema)) body: z.infer<typeof completeSprintSchema>,
  ) {
    return this.sprints.complete(user, sprintId, body.moveToSprintId);
  }
}
