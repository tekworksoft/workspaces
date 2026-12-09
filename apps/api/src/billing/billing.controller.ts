import {
  Body,
  Controller,
  Get,
  Header,
  Headers,
  HttpCode,
  Inject,
  Param,
  Post,
  Put,
  Query,
  Req,
  Res,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { SkipThrottle } from '@nestjs/throttler';
import {
  adminPaymentsQuerySchema,
  billingSettingsSchema,
  cardCheckoutSchema,
  manualPaymentSchema,
  reviewPaymentSchema,
  uuid,
  type AdminPaymentsQuery,
  type BillingSettingsInput,
  type CardCheckoutInput,
  type ManualPaymentInput,
  type ReviewPaymentInput,
} from '@taskforge/shared';
import type { Request, Response } from 'express';
import { type AuthUser, CurrentUser } from '../auth/auth-user.js';
import { Public } from '../auth/auth.guard.js';
import { ZodPipe } from '../common/zod.pipe.js';
import { BillingService } from './billing.service.js';

const id = new ZodPipe(uuid);

@ApiTags('billing')
@ApiBearerAuth()
@Controller()
export class BillingController {
  constructor(@Inject(BillingService) private readonly billing: BillingService) {}

  @Get('workspaces/:workspaceId/billing')
  overview(@CurrentUser() user: AuthUser, @Param('workspaceId', id) workspaceId: string) {
    return this.billing.overview(user, workspaceId);
  }

  @Post('workspaces/:workspaceId/billing/manual-payments')
  submitManual(
    @CurrentUser() user: AuthUser,
    @Param('workspaceId', id) workspaceId: string,
    @Body(new ZodPipe(manualPaymentSchema)) body: ManualPaymentInput,
  ) {
    return this.billing.submitManual(user, workspaceId, body);
  }

  @Post('workspaces/:workspaceId/billing/card-checkout')
  cardCheckout(
    @CurrentUser() user: AuthUser,
    @Param('workspaceId', id) workspaceId: string,
    @Body(new ZodPipe(cardCheckoutSchema)) body: CardCheckoutInput,
  ) {
    return this.billing.cardCheckout(user, workspaceId, body);
  }

  @Get('workspaces/:workspaceId/billing/invoices/:invoiceId/pdf')
  @Header('cache-control', 'no-store')
  async invoice(
    @CurrentUser() user: AuthUser,
    @Param('workspaceId', id) workspaceId: string,
    @Param('invoiceId', id) invoiceId: string,
    @Res() res: Response,
  ): Promise<void> {
    const out = await this.billing.invoice(user, workspaceId, invoiceId);
    res
      .status(200)
      .set({
        'content-type': 'application/pdf',
        'content-disposition': `attachment; filename="${out.number}.pdf"`,
      })
      .send(out.pdf);
  }

  /** Paddle notifications: authenticated by signature, not by a user token. */
  @Public()
  @SkipThrottle()
  @Post('billing/paddle/webhook')
  @HttpCode(200)
  paddleWebhook(
    @Req() req: Request & { rawBody?: Buffer },
    @Headers('paddle-signature') signature: string | undefined,
  ) {
    return this.billing.paddleWebhook(req.rawBody, signature);
  }

  // Super Admin (the database refuses non-admins).

  @Get('admin/payments')
  payments(
    @CurrentUser() user: AuthUser,
    @Query(new ZodPipe(adminPaymentsQuerySchema)) q: AdminPaymentsQuery,
  ) {
    return this.billing.adminPayments(user, q);
  }

  @Post('admin/payments/:paymentId/review')
  review(
    @CurrentUser() user: AuthUser,
    @Param('paymentId', id) paymentId: string,
    @Body(new ZodPipe(reviewPaymentSchema)) body: ReviewPaymentInput,
  ) {
    return this.billing.review(user, paymentId, body);
  }

  @Get('admin/billing-settings')
  settings(@CurrentUser() user: AuthUser) {
    return this.billing.settings(user);
  }

  @Put('admin/billing-settings')
  updateSettings(
    @CurrentUser() user: AuthUser,
    @Body(new ZodPipe(billingSettingsSchema)) body: BillingSettingsInput,
  ) {
    return this.billing.updateSettings(user, body);
  }
}
