import { Module } from '@nestjs/common';
import { TasksModule } from '../tasks/tasks.module.js';
import { AiController } from './ai.controller.js';
import { AiRouterService } from './ai-router.service.js';
import { AiService } from './ai.service.js';
import { AnthropicProvider } from './providers/anthropic.provider.js';
import { GeminiProvider } from './providers/gemini.provider.js';
import { OpenAiCompatibleProvider } from './providers/openai-compatible.provider.js';

@Module({
  imports: [TasksModule],
  controllers: [AiController],
  providers: [
    AiService,
    AiRouterService,
    AnthropicProvider,
    OpenAiCompatibleProvider,
    GeminiProvider,
  ],
  exports: [AiRouterService],
})
export class AiModule {}
