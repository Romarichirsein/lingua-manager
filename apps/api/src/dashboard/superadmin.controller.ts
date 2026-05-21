import { Body, Controller, Get, Patch, Query, Req, Request, UseGuards } from '@nestjs/common';
import { Role } from '@prisma/client';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { RolesGuard } from '../auth/guards/roles.guard';
import { SuperAdminPermissions } from '../auth/decorators/super-admin-permissions.decorator';
import { AlertRulesService } from './alert-rules.service';
import { DashboardService } from './dashboard.service';

@Controller('superadmin')
@UseGuards(JwtAuthGuard, RolesGuard)
export class SuperadminController {
  constructor(
    private readonly dashboardService: DashboardService,
    private readonly alertRulesService: AlertRulesService,
  ) {}

  @Get('stats')
  @Roles(Role.SUPER_ADMIN)
  @SuperAdminPermissions('dashboard.view')
  getStats(@Query('period') period?: string) {
    return this.dashboardService.getSuperAdminStats(period);
  }

  @Get('alerts')
  @Roles(Role.SUPER_ADMIN)
  @SuperAdminPermissions('dashboard.view')
  getAlerts(@Req() req) {
    return this.dashboardService.getSuperAdminAlerts(req.user?.sub);
  }

  @Get('analytics')
  @Roles(Role.SUPER_ADMIN)
  @SuperAdminPermissions('dashboard.view')
  getAnalytics(@Query('period') period?: string) {
    return this.dashboardService.getSuperAdminAnalytics(period);
  }

  @Get('alert-rules')
  @Roles(Role.SUPER_ADMIN)
  @SuperAdminPermissions('dashboard.view')
  getAlertRules() {
    return this.alertRulesService.findAlertRules();
  }

  @Patch('alert-rules')
  @Roles(Role.SUPER_ADMIN)
  @SuperAdminPermissions('alerts.manage')
  updateAlertRules(
    @Body()
    body: {
      items: Array<{
        key: string;
        enabled?: boolean;
        warningThreshold?: number | null;
        criticalThreshold?: number | null;
      }>;
    },
    @Request() req,
  ) {
    return this.alertRulesService.updateAlertRules(body.items, req.user);
  }
}
