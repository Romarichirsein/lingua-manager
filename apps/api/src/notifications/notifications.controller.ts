import {
  Body,
  Controller,
  Delete,
  Get,
  Patch,
  Param,
  Post,
  Request,
  UseGuards,
} from '@nestjs/common';
import { Role } from '@prisma/client';
import { Roles } from '../auth/decorators/roles.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { NotificationsService } from './notifications.service';
import { SendSchoolNotificationDto } from './dto/send-school-notification.dto';
import { RegisterWebPushSubscriptionDto } from './dto/register-web-push-subscription.dto';
import { RemoveWebPushSubscriptionDto } from './dto/remove-web-push-subscription.dto';
import { SuperAdminPermissions } from '../auth/decorators/super-admin-permissions.decorator';

@Controller('notifications')
@UseGuards(JwtAuthGuard)
export class NotificationsController {
  constructor(private notificationsService: NotificationsService) {}

  @Get()
  async findAll(@Request() req) {
    return this.notificationsService.findAllForUser(req.user.sub);
  }

  @Get('school-center')
  @Roles(Role.SCHOOL_ADMIN, Role.SECRETARY, Role.READER)
  @UseGuards(RolesGuard)
  async getSchoolCenter(@Request() req) {
    return this.notificationsService.getSchoolNotificationCenter(
      req.user.schoolId,
    );
  }

  @Post('school-center/send')
  @Roles(Role.SCHOOL_ADMIN, Role.SECRETARY)
  @UseGuards(RolesGuard)
  async sendSchoolBatch(
    @Body() body: SendSchoolNotificationDto,
    @Request() req,
  ) {
    return this.notificationsService.sendSchoolNotifications(
      req.user.schoolId,
      body,
      {
        userId: req.user.sub,
        userEmail: req.user.email,
        userRole: req.user.role,
      },
    );
  }

  @Patch('school-center/config')
  @Roles(Role.SCHOOL_ADMIN)
  @UseGuards(RolesGuard)
  async updateSchoolConfig(@Body() body: any, @Request() req) {
    return this.notificationsService.updateSchoolNotificationConfig(
      req.user.schoolId,
      body,
      {
        userId: req.user.sub,
        userEmail: req.user.email,
        userRole: req.user.role,
      },
    );
  }

  @Get('school-center/push/subscriptions')
  @Roles(Role.SCHOOL_ADMIN, Role.SECRETARY, Role.READER)
  @UseGuards(RolesGuard)
  async getSchoolPushSubscriptions(@Request() req) {
    return this.notificationsService.getSchoolWebPushSubscriptions(
      req.user.schoolId,
    );
  }

  @Post('school-center/push/subscriptions')
  @Roles(Role.SCHOOL_ADMIN, Role.SECRETARY, Role.READER)
  @UseGuards(RolesGuard)
  async registerSchoolPushSubscription(
    @Body() body: RegisterWebPushSubscriptionDto,
    @Request() req,
  ) {
    return this.notificationsService.registerSchoolWebPushSubscription(
      req.user.schoolId,
      body,
      {
        userId: req.user.sub,
        userEmail: req.user.email,
        userRole: req.user.role,
      },
    );
  }

  @Delete('school-center/push/subscriptions')
  @Roles(Role.SCHOOL_ADMIN, Role.SECRETARY, Role.READER)
  @UseGuards(RolesGuard)
  async removeSchoolPushSubscription(
    @Body() body: RemoveWebPushSubscriptionDto,
    @Request() req,
  ) {
    return this.notificationsService.removeSchoolWebPushSubscription(
      req.user.schoolId,
      body.endpoint,
      {
        userId: req.user.sub,
        userEmail: req.user.email,
        userRole: req.user.role,
      },
    );
  }

  @Patch(':id/read')
  async markAsRead(@Param('id') id: string, @Request() req) {
    return this.notificationsService.markAsRead(id, req.user.sub);
  }

  @Patch('read-all')
  async markAllAsRead(@Request() req) {
    return this.notificationsService.markAllAsRead(req.user.sub);
  }

  @Delete(':id')
  async remove(@Param('id') id: string, @Request() req) {
    return this.notificationsService.delete(id, req.user.sub);
  }

  @Post('global')
  @Roles(Role.SUPER_ADMIN)
  @UseGuards(RolesGuard)
  @SuperAdminPermissions('notifications.manage')
  async createGlobal(@Body() body: any, @Request() req) {
    return this.notificationsService.createGlobal({
      ...body,
      createdBy: req.user.sub,
    });
  }

  @Get('global/stats/:id')
  @Roles(Role.SUPER_ADMIN)
  @UseGuards(RolesGuard)
  @SuperAdminPermissions('notifications.manage')
  async getGlobalStats(@Param('id') id: string) {
    return this.notificationsService.getGlobalStats(id);
  }

  @Get('global')
  @Roles(Role.SUPER_ADMIN)
  @UseGuards(RolesGuard)
  @SuperAdminPermissions('notifications.manage')
  async findAllGlobal() {
    return this.notificationsService.findGlobal({ all: true });
  }

  @Get('available-global')
  async findGlobalForUser(@Request() req) {
    return this.notificationsService.findGlobal({
      schoolId: req.user.schoolId,
      role: req.user.role,
    });
  }
}
