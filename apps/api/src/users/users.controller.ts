import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { Role } from '@prisma/client';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { RolesGuard } from '../auth/guards/roles.guard';
import { SuperAdminPermissions } from '../auth/decorators/super-admin-permissions.decorator';
import { UsersService } from './users.service';

@Controller('users')
@UseGuards(JwtAuthGuard, RolesGuard)
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Get('me')
  @Roles(Role.SUPER_ADMIN, Role.SCHOOL_ADMIN, Role.SECRETARY, Role.READER)
  getCurrentUser(@Req() req: any) {
    return this.usersService.getCurrentUser(req.user);
  }

  @Get()
  @Roles(Role.SUPER_ADMIN, Role.SCHOOL_ADMIN, Role.SECRETARY, Role.READER)
  @SuperAdminPermissions('users.view')
  findAll(
    @Req() req: any,
    @Query('search') search?: string,
    @Query('role') role?: string,
    @Query('status') status?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.usersService.findAll(req.user, {
      search,
      role,
      status,
      page: page ? parseInt(page, 10) : 1,
      limit: limit ? parseInt(limit, 10) : 20,
    });
  }

  @Get(':id')
  @Roles(Role.SUPER_ADMIN, Role.SCHOOL_ADMIN, Role.SECRETARY, Role.READER)
  @SuperAdminPermissions('users.view')
  findOne(@Param('id') id: string, @Req() req: any) {
    return this.usersService.findOne(id, req.user);
  }

  @Get(':id/login-logs')
  @Roles(Role.SUPER_ADMIN, Role.SCHOOL_ADMIN, Role.SECRETARY, Role.READER)
  @SuperAdminPermissions('users.view')
  findLoginLogs(
    @Param('id') id: string,
    @Req() req: any,
    @Query('limit') limit?: string,
  ) {
    return this.usersService.findLoginLogs(
      id,
      req.user,
      limit ? parseInt(limit, 10) : 50,
    );
  }

  @Post()
  @Roles(Role.SCHOOL_ADMIN)
  create(
    @Req() req: any,
    @Body()
    body: {
      email: string;
      role: string;
      firstName: string;
      lastName: string;
      permissions?: string[];
    },
  ) {
    return this.usersService.invite(req.user, body);
  }

  @Patch(':id')
  @Roles(Role.SCHOOL_ADMIN)
  update(@Param('id') id: string, @Req() req: any, @Body() body: any) {
    return this.usersService.update(id, req.user, body);
  }

  @Patch(':id/status')
  @Roles(Role.SUPER_ADMIN, Role.SCHOOL_ADMIN)
  @SuperAdminPermissions('users.manage')
  updateStatus(
    @Param('id') id: string,
    @Req() req: any,
    @Body() body: { isActive: boolean },
  ) {
    return this.usersService.updateStatus(id, req.user, !!body.isActive);
  }

  @Post(':id/resend-invitation')
  @Roles(Role.SCHOOL_ADMIN)
  resendInvitation(@Param('id') id: string, @Req() req: any) {
    return this.usersService.resendInvitation(id, req.user);
  }

  @Post(':id/reset-password')
  @Roles(Role.SCHOOL_ADMIN)
  resetPassword(@Param('id') id: string, @Req() req: any) {
    return this.usersService.resetPassword(id, req.user);
  }
}
