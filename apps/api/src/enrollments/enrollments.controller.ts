import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Put,
  Param,
  Delete,
  UseGuards,
  Request,
  Query,
} from '@nestjs/common';
import { EnrollmentsService } from './enrollments.service';
import { CreateEnrollmentDto } from './dto/create-enrollment.dto';
import { UpdateEnrollmentDto } from './dto/update-enrollment.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { Role } from '@prisma/client';
import { UpdateEnrollmentStatusDto } from './dto/update-enrollment-status.dto';

@Controller('enrollments')
@UseGuards(JwtAuthGuard, RolesGuard)
export class EnrollmentsController {
  constructor(private readonly enrollmentsService: EnrollmentsService) {}

  @Post()
  @Roles(Role.SUPER_ADMIN, Role.SCHOOL_ADMIN, Role.SECRETARY)
  create(@Body() createEnrollmentDto: CreateEnrollmentDto, @Request() req) {
    return this.enrollmentsService.create(createEnrollmentDto, req.user.schoolId);
  }

  @Get()
  @Roles(Role.SUPER_ADMIN, Role.SCHOOL_ADMIN, Role.SECRETARY, Role.READER)
  findAll(
    @Request() req,
    @Query('studentId') studentId?: string,
    @Query('sessionId') sessionId?: string,
    @Query('courseId') courseId?: string,
    @Query('status') status?: string,
    @Query('search') search?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.enrollmentsService.findAll(req.user.schoolId, {
      studentId,
      sessionId,
      courseId,
      status,
      search,
      page: page ? Number(page) : undefined,
      limit: limit ? Number(limit) : undefined,
    });
  }

  @Get('stats')
  @Roles(Role.SUPER_ADMIN, Role.SCHOOL_ADMIN, Role.SECRETARY, Role.READER)
  getStats(@Request() req) {
    return this.enrollmentsService.getStats(req.user.schoolId);
  }

  @Get(':id')
  @Roles(Role.SUPER_ADMIN, Role.SCHOOL_ADMIN, Role.SECRETARY, Role.READER)
  findOne(@Param('id') id: string, @Request() req) {
    return this.enrollmentsService.findOne(id, req.user.schoolId);
  }

  @Patch(':id')
  @Roles(Role.SUPER_ADMIN, Role.SCHOOL_ADMIN, Role.SECRETARY)
  update(
    @Param('id') id: string,
    @Body() updateEnrollmentDto: UpdateEnrollmentDto,
    @Request() req,
  ) {
    return this.enrollmentsService.update(id, updateEnrollmentDto, req.user.schoolId);
  }

  @Put(':id')
  @Roles(Role.SUPER_ADMIN, Role.SCHOOL_ADMIN, Role.SECRETARY)
  replace(
    @Param('id') id: string,
    @Body() updateEnrollmentDto: UpdateEnrollmentDto,
    @Request() req,
  ) {
    return this.enrollmentsService.update(id, updateEnrollmentDto, req.user.schoolId);
  }

  @Patch(':id/suspend')
  @Roles(Role.SUPER_ADMIN, Role.SCHOOL_ADMIN, Role.SECRETARY)
  suspend(
    @Param('id') id: string,
    @Body() dto: UpdateEnrollmentStatusDto,
    @Request() req,
  ) {
    return this.enrollmentsService.suspend(id, req.user.schoolId, req.user, dto);
  }

  @Patch(':id/reactivate')
  @Roles(Role.SUPER_ADMIN, Role.SCHOOL_ADMIN, Role.SECRETARY)
  reactivate(@Param('id') id: string, @Request() req) {
    return this.enrollmentsService.reactivate(id, req.user.schoolId, req.user);
  }

  @Patch(':id/complete')
  @Roles(Role.SUPER_ADMIN, Role.SCHOOL_ADMIN, Role.SECRETARY)
  complete(@Param('id') id: string, @Request() req) {
    return this.enrollmentsService.complete(id, req.user.schoolId, req.user);
  }

  @Post(':id/complete')
  @Roles(Role.SUPER_ADMIN, Role.SCHOOL_ADMIN, Role.SECRETARY)
  completeAlias(@Param('id') id: string, @Request() req) {
    return this.enrollmentsService.complete(id, req.user.schoolId, req.user);
  }

  @Patch(':id/cancel')
  @Roles(Role.SUPER_ADMIN, Role.SCHOOL_ADMIN, Role.SECRETARY)
  cancel(
    @Param('id') id: string,
    @Body() dto: UpdateEnrollmentStatusDto,
    @Request() req,
  ) {
    return this.enrollmentsService.cancel(id, req.user.schoolId, req.user, dto);
  }

  @Post(':id/cancel')
  @Roles(Role.SUPER_ADMIN, Role.SCHOOL_ADMIN, Role.SECRETARY)
  cancelAlias(
    @Param('id') id: string,
    @Body() dto: UpdateEnrollmentStatusDto,
    @Request() req,
  ) {
    return this.enrollmentsService.cancel(id, req.user.schoolId, req.user, dto);
  }

  @Delete(':id')
  @Roles(Role.SUPER_ADMIN, Role.SCHOOL_ADMIN)
  remove(@Param('id') id: string, @Request() req) {
    return this.enrollmentsService.remove(id, req.user.schoolId);
  }
}
