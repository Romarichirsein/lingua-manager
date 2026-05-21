import { Controller, Get, Res, UseGuards, Query, Param, Post, Body, Request } from '@nestjs/common';
import type { Response } from 'express';
import { ExportService } from './export.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { BulkExportDto } from './dto/bulk-export.dto';
import { SuperAdminPermissions } from '../auth/decorators/super-admin-permissions.decorator';

@Controller('exports')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('SUPER_ADMIN')
export class ExportController {
  constructor(private exportService: ExportService) {}

  @Get('schools/csv')
  @SuperAdminPermissions('exports.view')
  async exportSchoolsCSV(@Query() query: any, @Res() res: Response) {
    const csv = await this.exportService.generateSchoolsCSV({
      search: query.search,
      status: query.status,
      planId: query.planId,
      country: query.country,
    });
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', 'attachment; filename=ecoles.csv');
    return res.send(csv);
  }

  @Get('schools/excel')
  @SuperAdminPermissions('exports.view')
  async exportSchoolsExcel(@Query() query: any, @Res() res: Response) {
    const csv = await this.exportService.generateSchoolsCSV({
      search: query.search,
      status: query.status,
      planId: query.planId,
      country: query.country,
    });
    res.setHeader('Content-Type', 'application/vnd.ms-excel; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename=ecoles.xls');
    return res.send(csv);
  }

  @Get('audit/csv')
  @SuperAdminPermissions('exports.view')
  async exportAuditCSV(@Query() query: any, @Res() res: Response) {
    const csv = await this.exportService.generateAuditCSV(query);
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', 'attachment; filename=audit-logs.csv');
    return res.send(csv);
  }

  @Get('transactions/csv')
  @SuperAdminPermissions('exports.view')
  async exportTransactionsCSV(@Res() res: Response) {
    const csv = await this.exportService.generateTransactionsCSV();
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader(
      'Content-Disposition',
      'attachment; filename=transactions.csv',
    );
    return res.send(csv);
  }

  @Get('subscriptions/csv')
  @SuperAdminPermissions('exports.view')
  async exportSubscriptionsCSV(@Query() query: any, @Res() res: Response) {
    const csv = await this.exportService.generateSubscriptionsCSV({
      search: query.search,
      status: query.status,
      planId: query.planId,
      dueSoon: query.dueSoon ? parseInt(query.dueSoon, 10) : undefined,
      lastPaymentMissing:
        String(query.lastPaymentMissing || 'false').toLowerCase() === 'true',
      sortBy: query.sortBy,
      sortOrder: query.sortOrder,
    });
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader(
      'Content-Disposition',
      'attachment; filename=abonnements.csv',
    );
    return res.send(csv);
  }

  @Get('revenue/pdf')
  @SuperAdminPermissions('exports.view')
  async exportRevenuePDF(@Res() res: Response) {
    const buffer = await this.exportService.generateRevenuePDF();
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader(
      'Content-Disposition',
      'attachment; filename=rapport-revenus.pdf',
    );
    return res.send(buffer);
  }

  @Get('schools/:id/pdf')
  @Roles('SUPER_ADMIN', 'SCHOOL_ADMIN') // Allowing School Admins to export their own report
  async exportSchoolPDF(@Param('id') id: string, @Res() res: Response) {
    const buffer = await this.exportService.generateSchoolPerformancePDF(id);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename=rapport-ecole-${id}.pdf`,
    );
    return res.send(buffer);
  }

  @Get('schools/:id/audit/csv')
  @Roles('SUPER_ADMIN', 'SCHOOL_ADMIN')
  async exportSchoolAuditCSV(@Param('id') id: string, @Res() res: Response) {
    // Reusing generateAuditCSV with a filter
    const csv = await this.exportService.generateAuditCSV({ schoolId: id });
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename=audit-ecole-${id}.csv`,
    );
    return res.send(csv);
  }

  // ─── School-scoped exports (SCHOOL_ADMIN / SECRETARY) ────────────────────

  @Get('school/students/csv')
  @Roles('SUPER_ADMIN', 'SCHOOL_ADMIN', 'SECRETARY', 'READER')
  async exportMyStudentsCSV(
    @Query('schoolId') schoolId: string,
    @Query() query: any,
    @Res() res: Response,
  ) {
    const csv = await this.exportService.generateStudentsCSV(schoolId, {
      search: query.search,
      status: query.status,
      level: query.level,
      language: query.language,
      sessionId: query.sessionId,
      balance: query.balance,
      age: query.age,
      enrolledSince: query.enrolledSince,
      sortBy: query.sortBy,
      sortOrder: query.sortOrder,
    });
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename=etudiants.csv');
    return res.send(csv);
  }

  @Get('school/students/excel')
  @Roles('SUPER_ADMIN', 'SCHOOL_ADMIN', 'SECRETARY', 'READER')
  async exportMyStudentsExcel(
    @Query('schoolId') schoolId: string,
    @Query() query: any,
    @Res() res: Response,
  ) {
    const csv = await this.exportService.generateStudentsCSV(schoolId, {
      search: query.search,
      status: query.status,
      level: query.level,
      language: query.language,
      sessionId: query.sessionId,
      balance: query.balance,
      age: query.age,
      enrolledSince: query.enrolledSince,
      sortBy: query.sortBy,
      sortOrder: query.sortOrder,
    });
    res.setHeader('Content-Type', 'application/vnd.ms-excel; charset=utf-8');
    res.setHeader(
      'Content-Disposition',
      'attachment; filename=etudiants.xls',
    );
    return res.send(csv);
  }

  @Get('school/enrollments/csv')
  @Roles('SUPER_ADMIN', 'SCHOOL_ADMIN', 'SECRETARY', 'READER')
  async exportMyEnrollmentsCSV(
    @Query('schoolId') schoolId: string,
    @Res() res: Response,
  ) {
    const csv = await this.exportService.generateEnrollmentsCSV(schoolId);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader(
      'Content-Disposition',
      'attachment; filename=inscriptions.csv',
    );
    return res.send(csv);
  }

  @Get('school/payments/csv')
  @Roles('SUPER_ADMIN', 'SCHOOL_ADMIN', 'SECRETARY', 'READER')
  async exportMyPaymentsCSV(
    @Query('schoolId') schoolId: string,
    @Res() res: Response,
  ) {
    const csv = await this.exportService.generatePaymentsCSV(schoolId);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename=paiements.csv');
    return res.send(csv);
  }

  @Get('school/teachers/csv')
  @Roles('SUPER_ADMIN', 'SCHOOL_ADMIN', 'SECRETARY', 'READER')
  async exportMyTeachersCSV(
    @Query('schoolId') schoolId: string,
    @Res() res: Response,
  ) {
    const csv = await this.exportService.generateTeachersCSV(schoolId);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader(
      'Content-Disposition',
      'attachment; filename=enseignants.csv',
    );
    return res.send(csv);
  }

  @Get('subscriptions/excel')
  @SuperAdminPermissions('exports.view')
  async exportSubscriptionsExcel(@Query() query: any, @Res() res: Response) {
    const csv = await this.exportService.generateSubscriptionsCSV({
      search: query.search,
      status: query.status,
      planId: query.planId,
      dueSoon: query.dueSoon ? parseInt(query.dueSoon, 10) : undefined,
      lastPaymentMissing:
        String(query.lastPaymentMissing || 'false').toLowerCase() === 'true',
      sortBy: query.sortBy,
      sortOrder: query.sortOrder,
    });
    res.setHeader('Content-Type', 'application/vnd.ms-excel; charset=utf-8');
    res.setHeader(
      'Content-Disposition',
      'attachment; filename=abonnements.xls',
    );
    return res.send(csv);
  }

  @Get('school/documents/csv')
  @Roles('SUPER_ADMIN', 'SCHOOL_ADMIN', 'SECRETARY', 'READER')
  async exportMyDocumentsCSV(
    @Query('schoolId') schoolId: string,
    @Res() res: Response,
  ) {
    const csv = await this.exportService.generateDocumentsCSV(schoolId);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader(
      'Content-Disposition',
      'attachment; filename=documents.csv',
    );
    return res.send(csv);
  }

  @Post('school/bulk/zip')
  @Roles('SUPER_ADMIN', 'SCHOOL_ADMIN', 'SECRETARY', 'READER')
  async exportSchoolBulkZip(
    @Body() body: BulkExportDto,
    @Request() req,
    @Res() res: Response,
  ) {
    const buffer = await this.exportService.generateSchoolBulkZip(
      req.user.schoolId,
      body.items,
    );
    res.setHeader('Content-Type', 'application/zip');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename=exports-ecole-${req.user.schoolId}.zip`,
    );
    return res.send(buffer);
  }

  @Post('platform/bulk/zip')
  @Roles('SUPER_ADMIN')
  @SuperAdminPermissions('exports.view')
  async exportPlatformBulkZip(
    @Body() body: BulkExportDto,
    @Res() res: Response,
  ) {
    const buffer = await this.exportService.generatePlatformBulkZip(body.items);
    res.setHeader('Content-Type', 'application/zip');
    res.setHeader(
      'Content-Disposition',
      'attachment; filename=exports-plateforme.zip',
    );
    return res.send(buffer);
  }
}
