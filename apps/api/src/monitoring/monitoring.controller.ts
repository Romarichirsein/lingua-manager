import { Controller, Get, Query, Res, UseGuards } from '@nestjs/common';
import { MonitoringService } from './monitoring.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { Role } from '@prisma/client';
import type { Response } from 'express';
import { SuperAdminPermissions } from '../auth/decorators/super-admin-permissions.decorator';

@Controller('monitoring')
@UseGuards(JwtAuthGuard, RolesGuard)
export class MonitoringController {
  constructor(private readonly monitoringService: MonitoringService) {}

  @Get('health')
  @Roles(Role.SUPER_ADMIN)
  @SuperAdminPermissions('monitoring.view')
  getHealth() {
    return this.monitoringService.getHealth();
  }

  @Get('health/history')
  @Roles(Role.SUPER_ADMIN)
  @SuperAdminPermissions('monitoring.view')
  getHealthHistory(@Query('limit') limit?: string) {
    return this.monitoringService.getHealthHistory(limit ? parseInt(limit, 10) : 48);
  }

  @Get('metrics')
  @Roles(Role.SUPER_ADMIN)
  @SuperAdminPermissions('monitoring.view')
  getMetrics() {
    return this.monitoringService.getMetrics();
  }

  @Get('http')
  @Roles(Role.SUPER_ADMIN)
  @SuperAdminPermissions('monitoring.view')
  getHttpPerformance(@Query('hours') hours?: string) {
    return this.monitoringService.getHttpPerformance(
      hours ? parseInt(hours, 10) : 24,
    );
  }

  @Get('logs')
  @Roles(Role.SUPER_ADMIN)
  @SuperAdminPermissions('monitoring.view')
  getLogs(
    @Query('actor') actor?: string,
    @Query('action') action?: string,
    @Query('level') level?: string,
    @Query('type') type?: string,
    @Query('schoolId') schoolId?: string,
    @Query('search') search?: string,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
    @Query('limit') limit?: string,
  ) {
    return this.monitoringService.getSystemLogs({
      actor,
      action,
      level,
      type,
      schoolId,
      search,
      startDate,
      endDate,
      limit: limit ? parseInt(limit, 10) : 50,
    });
  }

  @Get('logs/export')
  @Roles(Role.SUPER_ADMIN)
  @SuperAdminPermissions('monitoring.view')
  async exportLogs(
    @Res() res: Response,
    @Query('format') format: 'csv' | 'json' = 'csv',
    @Query('actor') actor?: string,
    @Query('action') action?: string,
    @Query('level') level?: string,
    @Query('type') type?: string,
    @Query('schoolId') schoolId?: string,
    @Query('search') search?: string,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
  ) {
    const payload = await this.monitoringService.exportSystemLogs(
      {
        actor,
        action,
        level,
        type,
        schoolId,
        search,
        startDate,
        endDate,
      },
      format,
    );

    if (format === 'json') {
      return res.json(payload);
    }

    res.setHeader('Content-Type', 'text/csv');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename=monitoring-logs-${new Date().toISOString().slice(0, 10)}.csv`,
    );
    return res.send(payload);
  }
}
