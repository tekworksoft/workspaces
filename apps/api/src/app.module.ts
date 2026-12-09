import { type DynamicModule, Module } from '@nestjs/common';
import { APP_FILTER, APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { AdminModule } from './admin/admin.module.js';
import { AiModule } from './ai/ai.module.js';
import { AttachmentsModule } from './attachments/attachments.module.js';
import { AuthGuard } from './auth/auth.guard.js';
import { BillingModule } from './billing/billing.module.js';
import { TokenVerifier } from './auth/token-verifier.js';
import { HttpExceptionFilter } from './common/http-exception.filter.js';
import { ENV, type Env } from './config/env.js';
import { DataModule } from './data/data.module.js';
import { DatabaseModule } from './db/database.module.js';
import { EmailModule } from './email/email.module.js';
import { CronController } from './cron/cron.controller.js';
import { HealthController } from './health/health.controller.js';
import { ProjectsModule } from './projects/projects.module.js';
import { SprintsModule } from './sprints/sprints.module.js';
import { TasksModule } from './tasks/tasks.module.js';
import { WorkspacesModule } from './workspaces/workspaces.module.js';

@Module({})
export class AppModule {
  static forRoot(env: Env): DynamicModule {
    return {
      module: AppModule,
      global: true,
      imports: [
        ThrottlerModule.forRoot([{ name: 'default', ttl: 60_000, limit: 120 }]),
        DatabaseModule,
        EmailModule,
        WorkspacesModule,
        ProjectsModule,
        TasksModule,
        SprintsModule,
        AiModule,
        AdminModule,
        AttachmentsModule,
        DataModule,
        BillingModule,
      ],
      controllers: [HealthController, CronController],
      providers: [
        { provide: ENV, useValue: env },
        TokenVerifier,
        { provide: APP_GUARD, useClass: ThrottlerGuard },
        { provide: APP_GUARD, useClass: AuthGuard },
        { provide: APP_FILTER, useClass: HttpExceptionFilter },
      ],
      exports: [ENV],
    };
  }
}
