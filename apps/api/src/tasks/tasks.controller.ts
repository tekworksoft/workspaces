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
  Put,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import {
  activityQuerySchema,
  createCommentSchema,
  createTaskSchema,
  listTasksQuerySchema,
  reopenTaskSchema,
  resolveTaskSchema,
  reviewResolutionSchema,
  setAssigneesSchema,
  updateTaskSchema,
  uuid,
  type ActivityQuery,
  type CreateTaskInput,
  type ListTasksQuery,
  type ReopenTaskInput,
  type ResolveTaskInput,
  type ReviewResolutionInput,
  type UpdateTaskInput,
} from '@taskforge/shared';
import { z } from 'zod';
import { type AuthUser, CurrentUser } from '../auth/auth-user.js';
import { ZodPipe } from '../common/zod.pipe.js';
import { TasksService } from './tasks.service.js';

const id = new ZodPipe(uuid);
const checklistSchema = z.object({
  items: z.array(z.string().trim().min(1).max(500)).min(1).max(50),
});

@ApiTags('tasks')
@ApiBearerAuth()
@Controller()
export class TasksController {
  constructor(@Inject(TasksService) private readonly tasks: TasksService) {}

  @Get('workspaces/:workspaceId/workflow')
  workflow(@CurrentUser() user: AuthUser, @Param('workspaceId', id) workspaceId: string) {
    return this.tasks.workflowConfig(user, workspaceId);
  }

  @Get('workspaces/:workspaceId/tasks')
  list(
    @CurrentUser() user: AuthUser,
    @Param('workspaceId', id) workspaceId: string,
    @Query(new ZodPipe(listTasksQuerySchema)) query: ListTasksQuery,
  ) {
    return this.tasks.list(user, workspaceId, query);
  }

  @Post('workspaces/:workspaceId/tasks')
  create(
    @CurrentUser() user: AuthUser,
    @Param('workspaceId', id) workspaceId: string,
    @Body(new ZodPipe(createTaskSchema)) body: CreateTaskInput,
  ) {
    return this.tasks.create(user, workspaceId, body);
  }

  @Get('tasks/:taskId')
  get(@CurrentUser() user: AuthUser, @Param('taskId', id) taskId: string) {
    return this.tasks.get(user, taskId);
  }

  @Patch('tasks/:taskId')
  update(
    @CurrentUser() user: AuthUser,
    @Param('taskId', id) taskId: string,
    @Body(new ZodPipe(updateTaskSchema)) body: UpdateTaskInput,
  ) {
    return this.tasks.update(user, taskId, body);
  }

  @Delete('tasks/:taskId')
  @HttpCode(204)
  remove(@CurrentUser() user: AuthUser, @Param('taskId', id) taskId: string) {
    return this.tasks.remove(user, taskId);
  }

  @Put('tasks/:taskId/assignees')
  assignees(
    @CurrentUser() user: AuthUser,
    @Param('taskId', id) taskId: string,
    @Body(new ZodPipe(setAssigneesSchema)) body: { assigneeIds: string[] },
  ) {
    return this.tasks.setAssignees(user, taskId, body.assigneeIds);
  }

  @Post('tasks/:taskId/resolve')
  resolve(
    @CurrentUser() user: AuthUser,
    @Param('taskId', id) taskId: string,
    @Body(new ZodPipe(resolveTaskSchema)) body: ResolveTaskInput,
  ) {
    return this.tasks.resolve(user, taskId, body);
  }

  @Post('tasks/:taskId/review')
  review(
    @CurrentUser() user: AuthUser,
    @Param('taskId', id) taskId: string,
    @Body(new ZodPipe(reviewResolutionSchema)) body: ReviewResolutionInput,
  ) {
    return this.tasks.review(user, taskId, body);
  }

  @Post('tasks/:taskId/reopen')
  reopen(
    @CurrentUser() user: AuthUser,
    @Param('taskId', id) taskId: string,
    @Body(new ZodPipe(reopenTaskSchema)) body: ReopenTaskInput,
  ) {
    return this.tasks.reopen(user, taskId, body);
  }

  @Get('tasks/:taskId/activity')
  activity(
    @CurrentUser() user: AuthUser,
    @Param('taskId', id) taskId: string,
    @Query(new ZodPipe(activityQuerySchema)) query: ActivityQuery,
  ) {
    return this.tasks.activity(user, taskId, query);
  }

  @Get('tasks/:taskId/description-versions')
  versions(@CurrentUser() user: AuthUser, @Param('taskId', id) taskId: string) {
    return this.tasks.descriptionVersions(user, taskId);
  }

  @Post('tasks/:taskId/description-versions/:versionId/restore')
  restore(
    @CurrentUser() user: AuthUser,
    @Param('taskId', id) taskId: string,
    @Param('versionId', id) versionId: string,
  ) {
    return this.tasks.restoreDescription(user, taskId, versionId);
  }

  @Get('tasks/:taskId/comments')
  comments(@CurrentUser() user: AuthUser, @Param('taskId', id) taskId: string) {
    return this.tasks.comments(user, taskId);
  }

  @Post('tasks/:taskId/comments')
  addComment(
    @CurrentUser() user: AuthUser,
    @Param('taskId', id) taskId: string,
    @Body(new ZodPipe(createCommentSchema)) body: z.infer<typeof createCommentSchema>,
  ) {
    return this.tasks.addComment(user, taskId, body.body, body.parentCommentId);
  }

  @Post('tasks/:taskId/checklist')
  addChecklist(
    @CurrentUser() user: AuthUser,
    @Param('taskId', id) taskId: string,
    @Body(new ZodPipe(checklistSchema)) body: z.infer<typeof checklistSchema>,
  ) {
    return this.tasks.addChecklistItems(user, taskId, body.items);
  }

  @Patch('tasks/:taskId/checklist/:itemId')
  toggleChecklist(
    @CurrentUser() user: AuthUser,
    @Param('taskId', id) taskId: string,
    @Param('itemId', id) itemId: string,
    @Body(new ZodPipe(z.object({ isDone: z.boolean() }))) body: { isDone: boolean },
  ) {
    return this.tasks.toggleChecklistItem(user, taskId, itemId, body.isDone);
  }
}
