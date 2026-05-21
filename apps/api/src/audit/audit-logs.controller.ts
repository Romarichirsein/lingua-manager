import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { AuditService } from './audit.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { SuperAdminPermissions } from '../auth/decorators/super-admin-permissions.decorator';

@Controller('audit-logs')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('SUPER_ADMIN')
@SuperAdminPermissions('audit.view')
export class AuditLogsController {
  constructor(private auditService: AuditService) {}

  @Get()
  async findAll(@Query() query: any) {
    return this.auditService.findAll(query);
  }
}
