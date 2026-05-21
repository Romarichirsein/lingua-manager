import {
  Body,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  Param,
  Patch,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { Role } from '@prisma/client';
import { SchoolTeachersService } from './school-teachers.service';
import { CreateTeacherDto } from './dto/create-teacher.dto';
import { UpdateTeacherDto } from './dto/update-teacher.dto';
import { AssignStudentsDto } from './dto/assign-students.dto';

@Controller('schools/:id/teachers')
@UseGuards(JwtAuthGuard, RolesGuard)
export class SchoolTeachersController {
  constructor(private readonly schoolTeachersService: SchoolTeachersService) {}

  @Get()
  @Roles(Role.SUPER_ADMIN, Role.SCHOOL_ADMIN, Role.SECRETARY, Role.READER)
  list(@Param('id') schoolId: string, @Req() req: any) {
    this.assertSchoolAccess(schoolId, req.user);
    return this.schoolTeachersService.list(schoolId);
  }

  @Get(':teacherId')
  @Roles(Role.SUPER_ADMIN, Role.SCHOOL_ADMIN, Role.SECRETARY, Role.READER)
  getOne(
    @Param('id') schoolId: string,
    @Param('teacherId') teacherId: string,
    @Req() req: any,
  ) {
    this.assertSchoolAccess(schoolId, req.user);
    return this.schoolTeachersService.getOne(schoolId, teacherId);
  }

  @Post()
  @Roles(Role.SUPER_ADMIN, Role.SCHOOL_ADMIN, Role.SECRETARY)
  create(
    @Param('id') schoolId: string,
    @Body() dto: CreateTeacherDto,
    @Req() req: any,
  ) {
    this.assertSchoolAccess(schoolId, req.user);
    return this.schoolTeachersService.create(schoolId, dto, {
      userId: req.user.sub || req.user.id,
      userEmail: req.user.email,
    });
  }

  @Patch(':teacherId')
  @Roles(Role.SUPER_ADMIN, Role.SCHOOL_ADMIN, Role.SECRETARY)
  update(
    @Param('id') schoolId: string,
    @Param('teacherId') teacherId: string,
    @Body() dto: UpdateTeacherDto,
    @Req() req: any,
  ) {
    this.assertSchoolAccess(schoolId, req.user);
    return this.schoolTeachersService.update(schoolId, teacherId, dto, {
      userId: req.user.sub || req.user.id,
      userEmail: req.user.email,
    });
  }

  @Delete(':teacherId')
  @Roles(Role.SUPER_ADMIN, Role.SCHOOL_ADMIN, Role.SECRETARY)
  remove(
    @Param('id') schoolId: string,
    @Param('teacherId') teacherId: string,
    @Req() req: any,
  ) {
    this.assertSchoolAccess(schoolId, req.user);
    return this.schoolTeachersService.remove(schoolId, teacherId, {
      userId: req.user.sub || req.user.id,
      userEmail: req.user.email,
    });
  }

  @Post(':teacherId/assign-students')
  @Roles(Role.SUPER_ADMIN, Role.SCHOOL_ADMIN, Role.SECRETARY)
  assignStudents(
    @Param('id') schoolId: string,
    @Param('teacherId') teacherId: string,
    @Body() body: AssignStudentsDto,
    @Req() req: any,
  ) {
    this.assertSchoolAccess(schoolId, req.user);
    return this.schoolTeachersService.assignStudents(
      schoolId,
      teacherId,
      body.studentIds,
      {
        userId: req.user.sub || req.user.id,
        userEmail: req.user.email,
      },
    );
  }

  @Post(':teacherId/unassign-students')
  @Roles(Role.SUPER_ADMIN, Role.SCHOOL_ADMIN, Role.SECRETARY)
  unassignStudents(
    @Param('id') schoolId: string,
    @Param('teacherId') teacherId: string,
    @Body() body: AssignStudentsDto,
    @Req() req: any,
  ) {
    this.assertSchoolAccess(schoolId, req.user);
    return this.schoolTeachersService.unassignStudents(
      schoolId,
      teacherId,
      body.studentIds,
      {
        userId: req.user.sub || req.user.id,
        userEmail: req.user.email,
      },
    );
  }

  private assertSchoolAccess(schoolId: string, user: any) {
    if (user.role !== Role.SUPER_ADMIN && user.schoolId !== schoolId) {
      throw new ForbiddenException('Acces refuse');
    }
  }
}
