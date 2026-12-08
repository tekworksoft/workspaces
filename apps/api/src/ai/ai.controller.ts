import {
  Body,
  Controller,
  Get,
  HttpCode,
  Inject,
  Logger,
  Param,
  Patch,
  Post,
  Res,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import {
  applyAiSuggestionSchema,
  createConversationSchema,
  sendAiMessageSchema,
  uuid,
  type ApplyAiSuggestionInput,
  type SendAiMessageInput,
} from '@taskforge/shared';
import type { Response } from 'express';
import { z } from 'zod';
import { type AuthUser, CurrentUser } from '../auth/auth-user.js';
import { ZodPipe } from '../common/zod.pipe.js';
import { AiService } from './ai.service.js';

const id = new ZodPipe(uuid);
const updateConversationSchema = z
  .object({
    visibility: z.enum(['private', 'shared']).optional(),
    deleted: z.literal(true).optional(),
  })
  .strict();

@ApiTags('ai')
@ApiBearerAuth()
@Controller()
export class AiController {
  private static readonly log = new Logger(AiController.name);

  constructor(@Inject(AiService) private readonly ai: AiService) {}

  @Get('workspaces/:workspaceId/ai/status')
  status(@CurrentUser() user: AuthUser, @Param('workspaceId', id) workspaceId: string) {
    return this.ai.status(user, workspaceId);
  }

  @Get('tasks/:taskId/ai/conversations')
  list(@CurrentUser() user: AuthUser, @Param('taskId', id) taskId: string) {
    return this.ai.listConversations(user, taskId);
  }

  @Post('tasks/:taskId/ai/conversations')
  create(
    @CurrentUser() user: AuthUser,
    @Param('taskId', id) taskId: string,
    @Body(new ZodPipe(createConversationSchema)) body: z.infer<typeof createConversationSchema>,
  ) {
    return this.ai.createConversation(user, taskId, body.visibility, body.title);
  }

  @Patch('ai/conversations/:conversationId')
  @HttpCode(204)
  update(
    @CurrentUser() user: AuthUser,
    @Param('conversationId', id) conversationId: string,
    @Body(new ZodPipe(updateConversationSchema)) body: z.infer<typeof updateConversationSchema>,
  ) {
    return this.ai.updateConversation(user, conversationId, body);
  }

  @Get('ai/conversations/:conversationId/messages')
  messages(@CurrentUser() user: AuthUser, @Param('conversationId', id) conversationId: string) {
    return this.ai.messages(user, conversationId);
  }

  /** Server-Sent Events stream: start, delta*, then done or error. */
  @Post('ai/conversations/:conversationId/messages')
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  async send(
    @CurrentUser() user: AuthUser,
    @Param('conversationId', id) conversationId: string,
    @Body(new ZodPipe(sendAiMessageSchema)) body: SendAiMessageInput,
    @Res() res: Response,
  ): Promise<void> {
    const abort = new AbortController();
    res.on('close', () => {
      if (!res.writableFinished) abort.abort();
    });
    const stream = this.ai.sendMessage(user, conversationId, body, abort.signal);
    // Pull the first event before committing to a 200 stream so authorization,
    // quota and configuration errors still become normal HTTP errors.
    const first = await stream.next();
    res.status(200).set({
      'content-type': 'text/event-stream; charset=utf-8',
      'cache-control': 'no-cache, no-transform',
      'x-accel-buffering': 'no',
      connection: 'keep-alive',
    });
    res.flushHeaders();
    const write = (event: { type: string; [key: string]: unknown }) =>
      res.write(`event: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`);
    if (!first.done) write(first.value);
    try {
      // Always drain the generator: it settles the quota reservation after the
      // provider stream ends, including when the client has disconnected.
      for await (const event of stream) {
        if (!abort.signal.aborted) write(event);
      }
    } catch (err) {
      AiController.log.error(`AI stream failed: ${(err as Error).message}`);
      if (!abort.signal.aborted)
        write({ type: 'error', code: 'INTERNAL', message: 'Something went wrong.' });
    }
    res.end();
  }

  @Post('tasks/:taskId/ai/apply')
  apply(
    @CurrentUser() user: AuthUser,
    @Param('taskId', id) taskId: string,
    @Body(new ZodPipe(applyAiSuggestionSchema)) body: ApplyAiSuggestionInput,
  ) {
    return this.ai.applySuggestion(user, taskId, body);
  }
}
