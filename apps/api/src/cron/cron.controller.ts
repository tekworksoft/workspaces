import { createHash, timingSafeEqual } from 'node:crypto';
import {
  Controller,
  Get,
  Headers,
  Inject,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';
import { SkipThrottle } from '@nestjs/throttler';
import { Public } from '../auth/auth.guard.js';
import { ENV, type Env } from '../config/env.js';
import { DatabaseService } from '../db/database.service.js';
import { EmailService } from '../email/email.service.js';

function digest(value: string): Buffer {
  return createHash('sha256').update(value).digest();
}

/** Constant-time check of `Authorization: Bearer <CRON_SECRET>`. */
export function cronAuthorized(header: string | undefined, secret: string | undefined): boolean {
  if (!secret || !header?.startsWith('Bearer ')) return false;
  return timingSafeEqual(digest(header.slice(7)), digest(secret));
}

/**
 * Scheduled maintenance for hosts without long-running processes (Vercel Cron
 * calls it with GET and the CRON_SECRET as a bearer token). Every job is safe to
 * run on several instances at once.
 */
@ApiExcludeController()
@Controller('cron')
@SkipThrottle()
export class CronController {
  constructor(
    @Inject(ENV) private readonly env: Env,
    @Inject(DatabaseService) private readonly db: DatabaseService,
    @Inject(EmailService) private readonly email: EmailService,
  ) {}

  @Public()
  @Get('maintenance')
  async maintenance(@Headers('authorization') authorization?: string) {
    if (!this.env.CRON_SECRET) throw new NotFoundException();
    if (!cronAuthorized(authorization, this.env.CRON_SECRET)) {
      throw new UnauthorizedException({ code: 'INVALID_CRON_SECRET' });
    }
    const released = await this.db.asService(async (db) => {
      const { rows } = await db.query<{ n: number }>(
        'select app_private.release_stale_reservations() as n',
      );
      return rows[0]?.n ?? 0;
    });
    // Without a provider key emails stay queued rather than being marked failed.
    let emailsSent = 0;
    if (this.env.BREVO_API_KEY) {
      for (let batch = 0; batch < 5; batch++) {
        const n = await this.email.drain();
        emailsSent += n;
        if (n === 0) break;
      }
    }
    return { releasedReservations: released, emailsProcessed: emailsSent };
  }
}
