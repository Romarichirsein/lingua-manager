import { Body, Controller, Get, Patch, Query, UseGuards, Req, Request } from '@nestjs/common';
import { DashboardService } from './dashboard.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { Role } from '@prisma/client';
import { SuperAdminPermissions } from '../auth/decorators/super-admin-permissions.decorator';
import { AlertRulesService } from './alert-rules.service';

@Controller('dashboard')
@UseGuards(JwtAuthGuard, RolesGuard)
export class DashboardController {
  constructor(
    private readonly dashboardService: DashboardService,
    private readonly alertRulesService: AlertRulesService,
  ) {}

  @Get('superadmin/stats')
  @Roles(Role.SUPER_ADMIN)
  @SuperAdminPermissions('dashboard.view')
  async getSuperAdminStats(@Query('period') period?: string) {
    return this.dashboardService.getSuperAdminStats(period);
  }

  @Get('superadmin/alerts')
  @Roles(Role.SUPER_ADMIN)
  @SuperAdminPermissions('dashboard.view')
  async getSuperAdminAlerts(@Req() req) {
    return this.dashboardService.getSuperAdminAlerts(req.user?.sub);
  }

  @Get('superadmin/alert-rules')
  @Roles(Role.SUPER_ADMIN)
  @SuperAdminPermissions('dashboard.view')
  async getSuperAdminAlertRules() {
    return this.alertRulesService.findAlertRules();
  }

  @Patch('superadmin/alert-rules')
  @Roles(Role.SUPER_ADMIN)
  @SuperAdminPermissions('alerts.manage')
  async updateSuperAdminAlertRules(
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

  @Get('superadmin/analytics')
  @Roles(Role.SUPER_ADMIN)
  @SuperAdminPermissions('dashboard.view')
  async getSuperAdminAnalytics(@Query('period') period?: string) {
    return this.dashboardService.getSuperAdminAnalytics(period);
  }

  @Get('school/stats')
  @Roles(Role.SCHOOL_ADMIN, Role.SECRETARY, Role.READER)
  async getSchoolStats(@Req() req, @Query('period') period?: string) {
    return this.dashboardService.getSchoolStats(req.user.schoolId, period);
  }
}
