import { Module } from '@nestjs/common';
import { AiModule } from '../ai/ai.module.js';
import { AdminController } from './admin.controller.js';
import { AdminService } from './admin.service.js';

@Module({ imports: [AiModule], controllers: [AdminController], providers: [AdminService] })
export class AdminModule {}
