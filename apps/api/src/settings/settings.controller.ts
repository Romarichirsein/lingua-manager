import {
  Controller,
  Get,
  Post,
  Body,
  Param,
  UseGuards,
  Request,
  Delete,
  Patch,
  Query,
} from '@nestjs/common';
import { SettingsService } from './settings.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { Role } from '@prisma/client';
import { SuperAdminPermissions } from '../auth/decorators/super-admin-permissions.decorator';
import { MaintenanceModeService } from './maintenance-mode.service';

@Controller('settings')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.SUPER_ADMIN)
export class SettingsController {
  constructor(
    private settingsService: SettingsService,
    private readonly maintenanceModeService: MaintenanceModeService,
  ) {}

  @Get()
  @SuperAdminPermissions('settings.manage')
  async findAll() {
    return this.settingsService.findAll();
  }

  @Post()
  @SuperAdminPermissions('settings.manage')
  async update(@Request() req, @Body() body: { key: string; value: string }) {
    return this.settingsService.update(body.key, body.value, req.user);
  }

  @Post('bulk')
  @SuperAdminPermissions('settings.manage')
  async updateMany(
    @Request() req,
    @Body() body: { key: string; value: string }[],
  ) {
    return this.settingsService.updateMany(body, req.user);
  }

  @Post('test-email')
  @SuperAdminPermissions('settings.manage')
  async testEmail() {
    return this.settingsService.testEmail();
  }

  @Post('trigger-backup')
  @SuperAdminPermissions('settings.manage')
  async triggerBackup(@Request() req) {
    return this.settingsService.triggerBackup(req.user);
  }

  @Get('email-templates')
  @SuperAdminPermissions('settings.manage')
  async findAllEmailTemplates() {
    return this.settingsService.findAllEmailTemplates();
  }

  @Post('email-templates/:id')
  @SuperAdminPermissions('settings.manage')
  async updateEmailTemplate(@Param('id') id: string, @Body() data: any) {
    return this.settingsService.updateEmailTemplate(id, data);
  }

  @Get('whatsapp-templates')
  @SuperAdminPermissions('settings.manage')
  async findAllWhatsAppTemplates() {
    return this.settingsService.findAllWhatsAppTemplates();
  }

  @Post('whatsapp-templates/:id')
  @SuperAdminPermissions('settings.manage')
  async updateWhatsAppTemplate(@Param('id') id: string, @Body() data: any) {
    return this.settingsService.updateWhatsAppTemplate(id, data);
  }

  @Post('branding')
  @SuperAdminPermissions('settings.manage')
  async updateBranding(@Request() req, @Body() data: any) {
    return this.settingsService.updateBranding(data, req.user);
  }

  @Post('test-whatsapp')
  @SuperAdminPermissions('settings.manage')
  async testWhatsApp() {
    return this.settingsService.testWhatsApp();
  }

  @Get('maintenance')
  @SuperAdminPermissions('settings.manage')
  async getMaintenanceSettings() {
    return this.maintenanceModeService.getSnapshot(true);
  }

  @Patch('maintenance')
  @SuperAdminPermissions('settings.manage')
  async updateMaintenanceSettings(
    @Request() req,
    @Body()
    body: {
      enabled: boolean;
      message?: string | null;
      startsAt?: string | null;
      estimatedDurationHours?: number | null;
      allowSuperAdmins?: boolean;
      allowedAdminEmails?: string[];
      notifySchools?: boolean;
    },
  ) {
    return this.maintenanceModeService.updateSettings(body, req.user);
  }

  @Get('environment')
  @SuperAdminPermissions('settings.manage')
  async findEnvironmentVariables() {
    return this.settingsService.findEnvironmentVariables();
  }

  @Patch('environment')
  @SuperAdminPermissions('settings.manage')
  async updateEnvironmentVariables(
    @Request() req,
    @Body() body: { key: string; value: string }[],
  ) {
    return this.settingsService.updateEnvironmentVariables(body, req.user);
  }

  @Post('environment/restart-request')
  @SuperAdminPermissions('settings.manage')
  async requestEnvironmentRestart(
    @Request() req,
    @Body() body: { reason?: string | null },
  ) {
    return this.settingsService.requestEnvironmentRestart(body, req.user);
  }

  // --- SUPER ADMIN MANAGEMENT ---

  @Get('super-admins')
  @SuperAdminPermissions('super_admins.manage')
  async findAllSuperAdmins() {
    return this.settingsService.findAllSuperAdmins();
  }

  @Get('super-admin-permissions')
  @SuperAdminPermissions('super_admins.manage')
  async getSuperAdminPermissionCatalog() {
    return this.settingsService.findSuperAdminPermissionCatalog();
  }

  @Get('me/access')
  async findMyAccess(@Request() req) {
    return this.settingsService.findMyAccess(req.user);
  }

  @Post('super-admins')
  @SuperAdminPermissions('super_admins.manage')
  async createSuperAdmin(@Request() req, @Body() data: any) {
    return this.settingsService.createSuperAdmin(data, req.user);
  }

  @Patch('super-admins/:id/permissions')
  @SuperAdminPermissions('super_admins.manage')
  async updateSuperAdminPermissions(
    @Param('id') id: string,
    @Request() req,
    @Body() data: { permissions: string[]; notes?: string | null },
  ) {
    return this.settingsService.updateSuperAdminPermissions(id, data, req.user);
  }

  @Delete('super-admins/:id')
  @SuperAdminPermissions('super_admins.manage')
  async deleteSuperAdmin(
    @Param('id') id: string,
    @Body('adminPass') adminPass: string,
    @Request() req,
  ) {
    return this.settingsService.deleteSuperAdmin(id, adminPass, req.user);
  }

  // --- GLOBAL USERS ---

  @Get('users')
  @SuperAdminPermissions('users.view')
  async findAllUsers(
    @Query('search') search?: string,
    @Query('role') role?: string,
    @Query('status') status?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.settingsService.findAllUsers({
      search,
      role,
      status,
      page: page ? parseInt(page, 10) : 1,
      limit: limit ? parseInt(limit, 10) : 20,
    });
  }

  @Get('users/:id')
  @SuperAdminPermissions('users.view')
  async findUserById(@Param('id') id: string) {
    return this.settingsService.findUserById(id);
  }

  @Get('users/:id/login-logs')
  @SuperAdminPermissions('users.view')
  async findUserLoginLogs(
    @Param('id') id: string,
    @Query('limit') limit?: string,
  ) {
    return this.settingsService.findUserLoginLogs(
      id,
      limit ? parseInt(limit, 10) : 50,
    );
  }

  @Patch('users/:id/status')
  @SuperAdminPermissions('users.manage')
  async updateUserStatus(
    @Param('id') id: string,
    @Body() body: { isActive: boolean },
    @Request() req,
  ) {
    return this.settingsService.updateUserStatus(id, !!body.isActive, req.user);
  }
}
