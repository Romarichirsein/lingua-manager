import {
  Controller,
  Get,
  Param,
  Res,
  UseGuards,
  Req,
  Query,
} from '@nestjs/common';
import { ReportsService } from './reports.service';
import * as express from 'express';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { Role } from '@prisma/client';
import { SuperAdminPermissions } from '../auth/decorators/super-admin-permissions.decorator';

@Controller('reports')
@UseGuards(JwtAuthGuard, RolesGuard)
export class ReportsController {
  constructor(private readonly reportsService: ReportsService) {}

  @Get('receipt/:paymentId')
  @Roles(Role.SCHOOL_ADMIN, Role.SECRETARY, Role.READER)
  async getReceipt(
    @Param('paymentId') paymentId: string,
    @Req() req,
    @Res() res: any,
  ) {
    await this.reportsService.generateReceipt(
      paymentId,
      req.user.schoolId,
      res,
    );
  }

  @Get('certificate/:studentId')
  @Roles(Role.SCHOOL_ADMIN, Role.SECRETARY, Role.READER)
  async getCertificate(
    @Param('studentId') studentId: string,
    @Req() req,
    @Res() res: any,
  ) {
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename=certificat-${studentId}.pdf`,
    );
    await this.reportsService.generateCertificate(
      studentId,
      req.user.schoolId,
      res,
    );
  }

  @Get('daily-stats')
  @Roles(Role.SCHOOL_ADMIN, Role.SECRETARY, Role.READER, Role.SUPER_ADMIN)
  async getDailyStats(
    @Req() req,
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('schoolId') schoolId?: string,
  ) {
    const scopedSchoolId =
      req.user.role === Role.SUPER_ADMIN ? schoolId : req.user.schoolId;
    return this.reportsService.getDailyStats(scopedSchoolId, { from, to });
  }

  // --- SUPER ADMIN REPORTS ---

  @Get('admin/transactions')
  @Roles(Role.SUPER_ADMIN)
  @SuperAdminPermissions('reports.view')
  async getTransactionsReport(
    @Req() req,
    @Res() res: any,
    @Query('format') format: 'csv' | 'pdf' = 'csv',
    @Query('schoolId') schoolId?: string,
    @Query('status') status?: string,
    @Query('dateStart') dateStart?: string,
    @Query('dateEnd') dateEnd?: string,
  ) {
    const query: any = {};
    if (schoolId) query.schoolId = schoolId;
    if (status) query.status = status;
    if (dateStart || dateEnd) {
      query.createdAt = {};
      if (dateStart) query.createdAt.gte = new Date(dateStart);
      if (dateEnd) query.createdAt.lte = new Date(dateEnd);
    }

    await this.reportsService.logAdminReportExport(
      `REPORT_EXPORT_TRANSACTIONS_${format.toUpperCase()}`,
      req.user.sub,
      req.user.email,
      { schoolId, status, dateStart, dateEnd },
    );

    await this.reportsService.generateTransactionsReport(query, format, res);
  }

  @Get('admin/audit-logs')
  @Roles(Role.SUPER_ADMIN)
  @SuperAdminPermissions('reports.view')
  async getAuditLogReport(
    @Req() req,
    @Res() res: any,
    @Query('actor') actor?: string,
    @Query('action') action?: string,
    @Query('schoolId') schoolId?: string,
  ) {
    const query: any = {};
    if (actor) query.actorType = actor;
    if (action) query.action = action;
    if (schoolId) query.schoolId = schoolId;

    await this.reportsService.logAdminReportExport(
      'REPORT_EXPORT_AUDIT_LOGS_CSV',
      req.user.sub,
      req.user.email,
      { actor, action, schoolId },
    );

    await this.reportsService.generateAuditLogReport(query, res);
  }

  @Get('admin/schools')
  @Roles(Role.SUPER_ADMIN)
  @SuperAdminPermissions('reports.view')
  async getSchoolsReport(
    @Req() req,
    @Res() res: any,
    @Query('format') format: 'csv' | 'pdf' = 'csv',
  ) {
    await this.reportsService.logAdminReportExport(
      `REPORT_EXPORT_SCHOOLS_${format.toUpperCase()}`,
      req.user.sub,
      req.user.email,
    );
    await this.reportsService.generateSchoolsReport(format, res);
  }

  @Get('admin/revenue')
  @Roles(Role.SUPER_ADMIN)
  @SuperAdminPermissions('reports.view')
  async getRevenueReport(@Req() req, @Res() res: any) {
    await this.reportsService.logAdminReportExport(
      'REPORT_EXPORT_REVENUE_PDF',
      req.user.sub,
      req.user.email,
    );
    await this.reportsService.generateRevenueReport(res);
  }

  @Get('admin/subscriptions')
  @Roles(Role.SUPER_ADMIN)
  @SuperAdminPermissions('reports.view')
  async getSubscriptionsReport(@Req() req, @Res() res: any) {
    await this.reportsService.logAdminReportExport(
      'REPORT_EXPORT_SUBSCRIPTIONS_CSV',
      req.user.sub,
      req.user.email,
    );
    await this.reportsService.generateSubscriptionsReport(res);
  }

  @Get('admin/summary')
  @Roles(Role.SUPER_ADMIN)
  @SuperAdminPermissions('reports.view')
  async getReportsSummary() {
    return this.reportsService.getAdminReportsSummary();
  }
}
