import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Param,
  Delete,
  UseGuards,
  Req,
  Query,
} from '@nestjs/common';
import { SchoolsService } from './schools.service';
import { SchoolFeaturesService } from './school-features.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { Role } from '@prisma/client';
import { SuperAdminPermissions } from '../auth/decorators/super-admin-permissions.decorator';

@Controller('schools')
@UseGuards(JwtAuthGuard, RolesGuard)
export class SchoolsController {
  constructor(
    private readonly schoolsService: SchoolsService,
    private readonly schoolFeaturesService: SchoolFeaturesService,
  ) { }

  @Get('my-school')
  @Roles(Role.SCHOOL_ADMIN, Role.SECRETARY, Role.READER)
  findMySchool(@Req() req: any) {
    return this.schoolsService.findOne(req.user.schoolId);
  }

  @Patch('my-school')
  @Roles(Role.SCHOOL_ADMIN)
  updateMySchool(@Body() body: any, @Req() req: any) {
    return this.schoolsService.updateOwnSchool(req.user.schoolId, body, {
      userId: req.user.sub,
      userEmail: req.user.email,
      userRole: req.user.role,
    });
  }

  @Get('my-school/team')
  @Roles(Role.SCHOOL_ADMIN, Role.SECRETARY)
  getMySchoolTeam(@Req() req: any) {
    return this.schoolsService.getSchoolTeam(req.user.schoolId);
  }

  @Get('my-school/configuration')
  @Roles(Role.SCHOOL_ADMIN, Role.SECRETARY, Role.READER)
  getMySchoolConfiguration(@Req() req: any) {
    return this.schoolsService.getConfiguration(req.user.schoolId);
  }

  @Patch('my-school/configuration')
  @Roles(Role.SCHOOL_ADMIN, Role.SECRETARY)
  updateMySchoolConfiguration(@Body() body: any, @Req() req: any) {
    return this.schoolsService.updateConfiguration(req.user.schoolId, body, {
      userId: req.user.sub,
      userEmail: req.user.email,
      userRole: req.user.role,
    });
  }

  @Get('my-school/onboarding')
  @Roles(Role.SCHOOL_ADMIN, Role.SECRETARY, Role.READER)
  getMySchoolOnboarding(@Req() req: any) {
    return this.schoolsService.getOnboardingState(req.user.schoolId);
  }

  @Patch('my-school/onboarding')
  @Roles(Role.SCHOOL_ADMIN, Role.SECRETARY)
  updateMySchoolOnboarding(@Body() body: any, @Req() req: any) {
    return this.schoolsService.updateOnboardingState(
      req.user.schoolId,
      body,
      {
        userId: req.user.sub,
        userEmail: req.user.email,
        userRole: req.user.role,
      },
    );
  }

  @Post('my-school/users/invite')
  @Roles(Role.SCHOOL_ADMIN)
  inviteMySchoolUser(
    @Body()
    body: {
      email: string;
      role: string;
      firstName: string;
      lastName: string;
      permissions?: string[];
    },
    @Req() req: any,
  ) {
    return this.schoolsService.inviteUser(
      req.user.schoolId,
      body.email,
      body.role,
      body.firstName,
      body.lastName,
      body.permissions,
      {
        userId: req.user.sub,
        userEmail: req.user.email,
        userRole: req.user.role,
      },
    );
  }

  @Patch('my-school/users/:userId')
  @Roles(Role.SCHOOL_ADMIN)
  updateMySchoolUser(
    @Param('userId') userId: string,
    @Body() body: any,
    @Req() req: any,
  ) {
    return this.schoolsService.updateUser(req.user.schoolId, userId, body, {
      userId: req.user.sub,
      userEmail: req.user.email,
      userRole: req.user.role,
    });
  }

  @Post('my-school/users/:userId/resend-invitation')
  @Roles(Role.SCHOOL_ADMIN)
  resendMySchoolInvitation(@Param('userId') userId: string, @Req() req: any) {
    return this.schoolsService.resendInvitation(req.user.schoolId, userId, {
      userId: req.user.sub,
      userEmail: req.user.email,
      userRole: req.user.role,
    });
  }

  @Post('my-school/users/:userId/reset-password')
  @Roles(Role.SCHOOL_ADMIN)
  resetMySchoolPassword(@Param('userId') userId: string, @Req() req: any) {
    return this.schoolsService.resetPassword(req.user.schoolId, userId, {
      userId: req.user.sub,
      userEmail: req.user.email,
      userRole: req.user.role,
    });
  }

  @Get()
  @Roles(Role.SUPER_ADMIN)
  @SuperAdminPermissions('schools.view')
  findAll(
    @Query('status') status?: string,
    @Query('planId') planId?: string,
    @Query('country') country?: string,
    @Query('search') search?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.schoolsService.findAll({
      status,
      planId,
      country,
      search,
      page: page ? parseInt(page) : 1,
      limit: limit ? parseInt(limit) : 20,
    });
  }

  @Get(':id/overview-stats')
  @Roles(Role.SUPER_ADMIN, Role.SCHOOL_ADMIN)
  @SuperAdminPermissions('schools.view')
  getOverviewStats(@Param('id') id: string) {
    return this.schoolsService.getOverviewStats(id);
  }

  @Get(':id/stats')
  @Roles(Role.SUPER_ADMIN, Role.SCHOOL_ADMIN)
  @SuperAdminPermissions('schools.view')
  getStats(@Param('id') id: string, @Query('period') period?: string) {
    return this.schoolsService.getStats(id, period ? parseInt(period) : 30);
  }

  @Get(':id/analytics')
  @Roles(Role.SUPER_ADMIN, Role.SCHOOL_ADMIN)
  @SuperAdminPermissions('schools.view')
  getAnalytics(@Param('id') id: string) {
    return this.schoolsService.getAnalytics(id);
  }

  @Get(':id/documents')
  @Roles(Role.SUPER_ADMIN, Role.SCHOOL_ADMIN)
  @SuperAdminPermissions('schools.view')
  getDocuments(@Param('id') id: string, @Query('studentId') studentId?: string) {
    if (studentId) { return this.schoolsService.getStudentDocuments(id, studentId); } return this.schoolsService.getDocuments(id);
  }

  @Post(':id/documents')
  @Roles(Role.SUPER_ADMIN, Role.SCHOOL_ADMIN)
  @SuperAdminPermissions('schools.manage')
  uploadDocument(
    @Param('id') id: string,
    @Body()
    body: { name: string; type: string; fileUrl: string; size?: number; studentId?: string },
  ) {
    return this.schoolsService.uploadDocument(id, body);
  }

  @Delete(':id/documents/:docId')
  @Roles(Role.SUPER_ADMIN, Role.SCHOOL_ADMIN)
  @SuperAdminPermissions('schools.manage')
  deleteDocument(@Param('id') id: string, @Param('docId') docId: string) {
    return this.schoolsService.deleteDocument(id, docId);
  }

  @Get(':id')
  @Roles(Role.SUPER_ADMIN, Role.SCHOOL_ADMIN)
  @SuperAdminPermissions('schools.view')
  findOne(@Param('id') id: string) {
    return this.schoolsService.findOne(id);
  }

  @Post()
  @Roles(Role.SUPER_ADMIN)
  @SuperAdminPermissions('schools.manage')
  create(@Body() createSchoolDto: any) {
    return this.schoolsService.create(createSchoolDto);
  }

  @Patch(':id')
  @Roles(Role.SUPER_ADMIN)
  @SuperAdminPermissions('schools.manage')
  update(@Param('id') id: string, @Body() updateSchoolDto: any) {
    return this.schoolsService.update(id, updateSchoolDto);
  }

  @Patch(':id/suspend')
  @Roles(Role.SUPER_ADMIN)
  @SuperAdminPermissions('schools.manage')
  suspend(
    @Param('id') id: string,
    @Body() body: { reason: string },
    @Req() req: any,
  ) {
    return this.schoolsService.suspend(
      id,
      body.reason,
      req.user.sub,
      req.user.email,
    );
  }

  @Patch(':id/activate')
  @Roles(Role.SUPER_ADMIN)
  @SuperAdminPermissions('schools.manage')
  activate(@Param('id') id: string, @Req() req: any) {
    return this.schoolsService.activate(id, req.user.sub, req.user.email);
  }

  @Delete(':id')
  @Roles(Role.SUPER_ADMIN)
  @SuperAdminPermissions('schools.manage')
  remove(
    @Param('id') id: string,
    @Req() req: any,
    @Query('type') type: 'soft' | 'hard' = 'soft',
    @Query('backup') backup?: string,
  ) {
    return this.schoolsService.removeSecure(id, req.user.sub, req.user.email, {
      type,
      backup: backup === 'true',
    });
  }

  @Post(':id/impersonate')
  @Roles(Role.SUPER_ADMIN)
  @SuperAdminPermissions('schools.impersonate')
  impersonate(
    @Param('id') id: string,
    @Body() body: { reason: string },
    @Req() req: any,
  ) {
    return this.schoolsService.impersonate(
      id,
      req.user.sub,
      req.user.email,
      body.reason,
    );
  }

  @Delete(':id/impersonate')
  @Roles(Role.SUPER_ADMIN)
  @SuperAdminPermissions('schools.impersonate')
  stopImpersonationBySchool(@Param('id') id: string, @Req() req: any) {
    return this.schoolsService.stopImpersonationBySchool(id, req.user.sub);
  }

  // User Management
  @Post(':id/users/invite')
  @Roles(Role.SUPER_ADMIN, Role.SCHOOL_ADMIN)
  @SuperAdminPermissions('schools.manage')
  inviteUser(
    @Param('id') id: string,
    @Body()
    body: {
      email: string;
      role: string;
      firstName: string;
      lastName: string;
      permissions?: string[];
    },
    @Req() req: any,
  ) {
    return this.schoolsService.inviteUser(
      id,
      body.email,
      body.role,
      body.firstName,
      body.lastName,
      body.permissions,
      {
        userId: req.user.sub,
        userEmail: req.user.email,
        userRole: req.user.role,
      },
    );
  }

  @Patch(':id/users/:userId')
  @Roles(Role.SUPER_ADMIN, Role.SCHOOL_ADMIN)
  @SuperAdminPermissions('schools.manage')
  updateUser(@Param('id') id: string, @Param('userId') userId: string, @Body() body: any, @Req() req: any) {
    return this.schoolsService.updateUser(id, userId, body, {
      userId: req.user.sub,
      userEmail: req.user.email,
      userRole: req.user.role,
    });
  }

  @Post(':id/users/:userId/resend-invitation')
  @Roles(Role.SUPER_ADMIN, Role.SCHOOL_ADMIN)
  @SuperAdminPermissions('schools.manage')
  resendInvitation(@Param('id') id: string, @Param('userId') userId: string, @Req() req: any) {
    return this.schoolsService.resendInvitation(id, userId, {
      userId: req.user.sub,
      userEmail: req.user.email,
      userRole: req.user.role,
    });
  }

  @Post(':id/users/:userId/reset-password')
  @Roles(Role.SUPER_ADMIN, Role.SCHOOL_ADMIN)
  @SuperAdminPermissions('schools.manage')
  resetPassword(@Param('id') id: string, @Param('userId') userId: string, @Req() req: any) {
    return this.schoolsService.resetPassword(id, userId, {
      userId: req.user.sub,
      userEmail: req.user.email,
      userRole: req.user.role,
    });
  }

  @Post('impersonation/:sessionId/stop')
  @Roles(Role.SUPER_ADMIN)
  @SuperAdminPermissions('schools.impersonate')
  stopImpersonation(@Param('sessionId') sessionId: string, @Req() req: any) {
    return this.schoolsService.stopImpersonation(sessionId, req.user.sub);
  }

  // Feature Management
  @Get(':id/features')
  @Roles(Role.SUPER_ADMIN, Role.SCHOOL_ADMIN)
  @SuperAdminPermissions('schools.view')
  getFeatures(@Param('id') id: string) {
    return this.schoolFeaturesService.getEffectiveFeatures(id);
  }

  @Patch(':id/feature-override')
  @Roles(Role.SUPER_ADMIN)
  @SuperAdminPermissions('schools.manage')
  setFeatureOverride(
    @Param('id') id: string,
    @Body() body: { feature: string; enabled: boolean },
    @Req() req: any,
  ) {
    return this.schoolFeaturesService.updateFeatureOverride(
      id,
      body.feature,
      body.enabled,
      req.user.sub,
      req.user.email,
    );
  }

  @Delete(':id/feature-override/:feature')
  @Roles(Role.SUPER_ADMIN)
  @SuperAdminPermissions('schools.manage')
  removeFeatureOverride(
    @Param('id') id: string,
    @Param('feature') feature: string,
    @Req() req: any,
  ) {
    return this.schoolFeaturesService.removeFeatureOverride(
      id,
      feature,
      req.user.sub,
      req.user.email,
    );
  }
}
