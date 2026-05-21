import {
  Controller,
  Get,
  Post,
  Body,
  Param,
  Query,
  UseGuards,
  Req,
  Res,
} from '@nestjs/common';
import type { Response } from 'express';
import { SubscriptionsService } from './subscriptions.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { Role } from '@prisma/client';
import { SuperAdminPermissions } from '../auth/decorators/super-admin-permissions.decorator';

@Controller('subscriptions')
@UseGuards(JwtAuthGuard, RolesGuard)
export class SubscriptionsController {
  constructor(private readonly subscriptionsService: SubscriptionsService) {}

  @Get()
  @Roles(Role.SUPER_ADMIN)
  @SuperAdminPermissions('subscriptions.view')
  findAll(
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @Query('search') search?: string,
    @Query('status') status?: string,
    @Query('planId') planId?: string,
    @Query('dueSoon') dueSoon?: string,
    @Query('expired') expired?: string,
    @Query('lastPaymentMissing') lastPaymentMissing?: string,
    @Query('sortBy') sortBy?: string,
    @Query('sortOrder') sortOrder?: 'asc' | 'desc',
  ) {
    return this.subscriptionsService.findAll({
      page: page ? parseInt(page, 10) : 1,
      limit: limit ? parseInt(limit, 10) : 20,
      search,
      status,
      planId,
      dueSoon: dueSoon ? parseInt(dueSoon, 10) : undefined,
      expired: String(expired || 'false').toLowerCase() === 'true',
      lastPaymentMissing:
        String(lastPaymentMissing || 'false').toLowerCase() === 'true',
      sortBy,
      sortOrder,
    });
  }

  @Get('requests')
  @Roles(Role.SUPER_ADMIN)
  @SuperAdminPermissions('subscriptions.view')
  findAllRequests() {
    return this.subscriptionsService.findAllRequests();
  }

  @Get('stats')
  @Roles(Role.SUPER_ADMIN)
  @SuperAdminPermissions('subscriptions.view')
  getStats() {
    return this.subscriptionsService.getStats();
  }

  @Get('my-school/requests')
  @Roles(Role.SCHOOL_ADMIN, Role.SECRETARY, Role.READER)
  getMySchoolRequests(@Req() req: any) {
    return this.subscriptionsService.getSchoolRequests(req.user.schoolId);
  }

  @Get('my-school/transactions')
  @Roles(Role.SCHOOL_ADMIN, Role.SECRETARY, Role.READER)
  getMySchoolTransactions(@Req() req: any) {
    return this.subscriptionsService.getSchoolTransactions(req.user.schoolId);
  }

  @Get('school/:schoolId')
  @Roles(Role.SUPER_ADMIN)
  @SuperAdminPermissions('subscriptions.view')
  getSchoolSubscriptionDetails(@Param('schoolId') schoolId: string) {
    return this.subscriptionsService.getSchoolSubscriptionDetails(schoolId);
  }

  @Get('school/:schoolId/invoices/:transactionId/pdf')
  @Roles(Role.SUPER_ADMIN)
  @SuperAdminPermissions('subscriptions.view')
  async downloadReceiptPdf(
    @Param('schoolId') schoolId: string,
    @Param('transactionId') transactionId: string,
    @Res() res: Response,
  ) {
    const buffer = await this.subscriptionsService.generateTransactionReceiptPdf(
      schoolId,
      transactionId,
    );
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename=subscription-receipt-${transactionId}.pdf`,
    );
    return res.send(buffer);
  }

  @Post('school/:schoolId/invoices/:transactionId/resend')
  @Roles(Role.SUPER_ADMIN)
  @SuperAdminPermissions('subscriptions.manage')
  resendReceipt(
    @Param('schoolId') schoolId: string,
    @Param('transactionId') transactionId: string,
    @Req() req: any,
  ) {
    return this.subscriptionsService.resendTransactionReceipt(
      schoolId,
      transactionId,
      req.user.sub,
      req.user.email,
    );
  }

  @Post('requests/:id/approve')
  @Roles(Role.SUPER_ADMIN)
  @SuperAdminPermissions('subscriptions.manage')
  approveRequest(@Param('id') id: string, @Req() req: any) {
    return this.subscriptionsService.approveRequest(
      id,
      req.user.sub,
      req.user.email,
    );
  }

  @Post('requests/:id/reject')
  @Roles(Role.SUPER_ADMIN)
  @SuperAdminPermissions('subscriptions.manage')
  rejectRequest(
    @Param('id') id: string,
    @Req() req: any,
    @Body('notes') notes: string,
  ) {
    return this.subscriptionsService.rejectRequest(
      id,
      req.user.sub,
      req.user.email,
      notes,
    );
  }

  @Post('request')
  @Roles(Role.SCHOOL_ADMIN)
  createRequest(
    @Req() req: any,
    @Body('planId') planId: string,
    @Body('notes') notes: string,
    @Body('durationMonths') durationMonths?: number,
    @Body('paymentMethod') paymentMethod?: string,
    @Body('proofUrl') proofUrl?: string,
  ) {
    return this.subscriptionsService.createRequest(
      req.user.schoolId,
      planId,
      notes,
      {
        durationMonths,
        paymentMethod,
        proofUrl,
      },
    );
  }

  @Post('school/:schoolId/manual-update')
  @Roles(Role.SUPER_ADMIN)
  @SuperAdminPermissions('subscriptions.manage')
  updateSubscription(
    @Param('schoolId') schoolId: string,
    @Body() body: any,
    @Req() req: any,
  ) {
    return this.subscriptionsService.updateSubscription(
      schoolId,
      {
        planId: body.planId,
        subscriptionEnd: body.subscriptionEnd
          ? new Date(body.subscriptionEnd)
          : undefined,
        status: body.status,
        notes: body.notes,
      },
      req.user.sub,
      req.user.email,
    );
  }

  @Post('school/:schoolId/payments')
  @Roles(Role.SUPER_ADMIN)
  @SuperAdminPermissions('subscriptions.manage')
  recordManualPayment(
    @Param('schoolId') schoolId: string,
    @Body() body: any,
    @Req() req: any,
  ) {
    return this.subscriptionsService.recordManualPayment(
      schoolId,
      {
        amount: body.amount,
        method: body.method,
        reference: body.reference,
        notes: body.notes,
        billingMonths: body.billingMonths,
        planId: body.planId,
        activateSchool: body.activateSchool,
      },
      req.user.sub,
      req.user.email,
    );
  }

  @Post('school/:schoolId/change-plan')
  @Roles(Role.SUPER_ADMIN)
  @SuperAdminPermissions('subscriptions.manage')
  changePlan(
    @Param('schoolId') schoolId: string,
    @Body() body: any,
    @Req() req: any,
  ) {
    return this.subscriptionsService.changePlan(
      schoolId,
      body.planId,
      body.effectiveDate,
      body.reason,
      req.user.sub,
      req.user.email,
    );
  }

  @Post('school/:schoolId/extend')
  @Roles(Role.SUPER_ADMIN)
  @SuperAdminPermissions('subscriptions.manage')
  extend(
    @Param('schoolId') schoolId: string,
    @Body() body: any,
    @Req() req: any,
  ) {
    return this.subscriptionsService.extend(
      schoolId,
      body.days,
      body.reason,
      req.user.sub,
      req.user.email,
    );
  }

  @Post('school/:schoolId/discount')
  @Roles(Role.SUPER_ADMIN)
  @SuperAdminPermissions('subscriptions.manage')
  applyDiscount(
    @Param('schoolId') schoolId: string,
    @Body() body: any,
    @Req() req: any,
  ) {
    return this.subscriptionsService.applyDiscount(
      schoolId,
      body.percentage,
      new Date(body.expiry),
      body.reason,
      req.user.sub,
      req.user.email,
    );
  }

  @Post('school/:schoolId/reset-trial')
  @Roles(Role.SUPER_ADMIN)
  @SuperAdminPermissions('subscriptions.manage')
  resetTrial(
    @Param('schoolId') schoolId: string,
    @Body('reason') reason: string,
    @Req() req: any,
  ) {
    return this.subscriptionsService.resetTrial(
      schoolId,
      reason,
      req.user.sub,
      req.user.email,
    );
  }

  @Post('school/:schoolId/force-status')
  @Roles(Role.SUPER_ADMIN)
  @SuperAdminPermissions('subscriptions.manage')
  forceStatus(
    @Param('schoolId') schoolId: string,
    @Body() body: any,
    @Req() req: any,
  ) {
    return this.subscriptionsService.forceStatus(
      schoolId,
      body.status,
      body.reason,
      req.user.sub,
      req.user.email,
    );
  }

  @Post('school/:schoolId/suspend')
  @Roles(Role.SUPER_ADMIN)
  @SuperAdminPermissions('subscriptions.manage')
  suspend(
    @Param('schoolId') schoolId: string,
    @Body() body: any,
    @Req() req: any,
  ) {
    return this.subscriptionsService.suspend(
      schoolId,
      body.suspend,
      body.reason,
      req.user.sub,
      req.user.email,
    );
  }
}
