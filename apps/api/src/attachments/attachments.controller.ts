import { Body, Controller, Delete, Get, Inject, Param, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { registerAttachmentSchema, uuid, type RegisterAttachmentInput } from '@taskforge/shared';
import { type AuthUser, CurrentUser } from '../auth/auth-user.js';
import { ZodPipe } from '../common/zod.pipe.js';
import { AttachmentsService } from './attachments.service.js';

const id = new ZodPipe(uuid);

@ApiTags('attachments')
@ApiBearerAuth()
@Controller()
export class AttachmentsController {
  constructor(@Inject(AttachmentsService) private readonly attachments: AttachmentsService) {}

  @Get('tasks/:taskId/attachments')
  list(@CurrentUser() user: AuthUser, @Param('taskId', id) taskId: string) {
    return this.attachments.list(user, taskId);
  }

  @Post('tasks/:taskId/attachments')
  register(
    @CurrentUser() user: AuthUser,
    @Param('taskId', id) taskId: string,
    @Body(new ZodPipe(registerAttachmentSchema)) body: RegisterAttachmentInput,
  ) {
    return this.attachments.register(user, taskId, body);
  }

  @Delete('attachments/:attachmentId')
  remove(@CurrentUser() user: AuthUser, @Param('attachmentId', id) attachmentId: string) {
    return this.attachments.remove(user, attachmentId);
  }
}
