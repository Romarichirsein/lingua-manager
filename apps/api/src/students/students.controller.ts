import {
  BadRequestException,
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Put,
  Param,
  Delete,
  UseGuards,
  Req,
  Query,
  Res,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { StudentsService } from './students.service';
import { CreateStudentDto } from './dto/create-student.dto';
import { UpdateStudentDto } from './dto/update-student.dto';
import { UpdateStudentPrivacyDto } from './dto/update-student-privacy.dto';
import { AnonymizeStudentDto } from './dto/anonymize-student.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { Role, StudentStatus } from '@prisma/client';
import { Throttle } from '@nestjs/throttler';
import { schoolThrottleTracker } from '../common/security/throttle.utils';

@Controller('students')
@UseGuards(JwtAuthGuard, RolesGuard)
export class StudentsController {
  constructor(private readonly studentsService: StudentsService) {}

  @Post()
  @Roles(Role.SCHOOL_ADMIN, Role.SECRETARY)
  @Throttle({
    default: {
      limit: 100,
      ttl: 60 * 60 * 1000,
      blockDuration: 15 * 60 * 1000,
      getTracker: schoolThrottleTracker,
    },
  })
  create(@Body() createStudentDto: CreateStudentDto, @Req() req) {
    return this.studentsService.create(createStudentDto, req.user.schoolId);
  }

  @Post('bulk')
  @Roles(Role.SCHOOL_ADMIN, Role.SECRETARY)
  @Throttle({
    default: {
      limit: 20,
      ttl: 60 * 60 * 1000,
      blockDuration: 30 * 60 * 1000,
      getTracker: schoolThrottleTracker,
    },
  })
  bulkCreate(
    @Body() body: { students?: any[]; options?: { duplicateMode?: 'skip' | 'update' } },
    @Req() req,
  ) {
    return this.studentsService.bulkCreate(
      body?.students || [],
      req.user.schoolId,
      body?.options,
    );
  }

  @Get()
  @Roles(Role.SCHOOL_ADMIN, Role.SECRETARY, Role.READER, Role.SUPER_ADMIN)
  async findAll(
    @Req() req,
    @Query('search') search?: string,
    @Query('status') status?: StudentStatus,
    @Query('level') level?: string,
    @Query('language') language?: string,
    @Query('sessionId') sessionId?: string,
    @Query('balance') balance?: string,      // 'all', 'paid', 'debt'
    @Query('age') age?: string,              // 'all', 'minor', 'adult'
    @Query('enrolledSince') enrolledSince?: string, // e.g., '30d'
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @Query('sortBy') sortBy?: string,
    @Query('sortOrder') sortOrder?: 'asc' | 'desc',
  ) {
    const schoolId =
      req.user.role === Role.SUPER_ADMIN ? undefined : req.user.schoolId;
    const filters = {
      search,
      status,
      level,
      language,
      sessionId,
      balance,
      age,
      enrolledSince,
      sortBy,
      sortOrder,
    };

    if (page || limit) {
      const result = await this.studentsService.findAllPaginated(
        schoolId,
        filters,
        Number(page) || 1,
        Number(limit) || 50,
      );

      return {
        data: result.students,
        pagination: result.pagination,
      };
    }

    return this.studentsService.findAll(schoolId, filters);
  }

  @Get('stats')
  @Roles(Role.SCHOOL_ADMIN, Role.SECRETARY, Role.READER, Role.SUPER_ADMIN)
  getStats(@Req() req) {
    const schoolId =
      req.user.role === Role.SUPER_ADMIN ? undefined : req.user.schoolId;
    return this.studentsService.getStats(schoolId);
  }

  @Post('import')
  @Roles(Role.SCHOOL_ADMIN, Role.SECRETARY)
  @UseInterceptors(FileInterceptor('file'))
  importStudents(
    @UploadedFile() file: any,
    @Body() body: { students?: any[]; duplicateMode?: 'skip' | 'update' },
    @Req() req,
  ) {
    if (file?.buffer?.length) {
      return this.studentsService.importCsv(file.buffer, req.user.schoolId, {
        duplicateMode: body?.duplicateMode,
      });
    }

    return this.studentsService.bulkCreate(body?.students || [], req.user.schoolId, {
      duplicateMode: body?.duplicateMode,
    });
  }

  @Post('import/async')
  @Roles(Role.SCHOOL_ADMIN, Role.SECRETARY)
  @UseInterceptors(FileInterceptor('file'))
  async importStudentsAsync(
    @UploadedFile() file: any,
    @Body() body: { duplicateMode?: 'skip' | 'update' },
    @Req() req,
  ) {
    if (!file?.buffer?.length) {
      throw new BadRequestException(
        'Un fichier CSV est requis pour l import asynchrone.',
      );
    }

    return this.studentsService.queueImportCsv(file.buffer, req.user.schoolId, req.user, {
      duplicateMode: body?.duplicateMode,
    });
  }

  @Get('import/jobs/:jobId')
  @Roles(Role.SCHOOL_ADMIN, Role.SECRETARY)
  getImportJobStatus(@Param('jobId') jobId: string) {
    return this.studentsService.getImportJobStatus(jobId);
  }

  @Get('export')
  @Roles(Role.SCHOOL_ADMIN, Role.SECRETARY, Role.READER, Role.SUPER_ADMIN)
  async exportStudents(
    @Req() req,
    @Res() res: any,
    @Query('search') search?: string,
    @Query('status') status?: StudentStatus,
    @Query('level') level?: string,
    @Query('language') language?: string,
    @Query('sessionId') sessionId?: string,
    @Query('balance') balance?: string,
    @Query('age') age?: string,
    @Query('enrolledSince') enrolledSince?: string,
    @Query('sortBy') sortBy?: string,
    @Query('sortOrder') sortOrder?: 'asc' | 'desc',
    @Query('format') format?: 'csv' | 'excel',
  ) {
    const schoolId =
      req.user.role === Role.SUPER_ADMIN ? undefined : req.user.schoolId;
    const csv = await this.studentsService.exportStudentsCsv(schoolId, {
      search,
      status,
      level,
      language,
      sessionId,
      balance,
      age,
      enrolledSince,
      sortBy,
      sortOrder,
    });

    const isExcel = format === 'excel';
    res.setHeader(
      'Content-Type',
      isExcel
        ? 'application/vnd.ms-excel; charset=utf-8'
        : 'text/csv; charset=utf-8',
    );
    res.setHeader(
      'Content-Disposition',
      `attachment; filename=etudiants.${isExcel ? 'xls' : 'csv'}`,
    );
    return res.send(csv);
  }

  @Get('suggestions')
  @Roles(Role.SCHOOL_ADMIN, Role.SECRETARY, Role.READER, Role.SUPER_ADMIN)
  findSuggestions(@Req() req, @Query('search') search?: string) {
    const schoolId =
      req.user.role === Role.SUPER_ADMIN ? undefined : req.user.schoolId;
    return this.studentsService.findSuggestions(schoolId, search);
  }

  @Get(':id')
  @Roles(Role.SCHOOL_ADMIN, Role.SECRETARY, Role.READER, Role.SUPER_ADMIN)
  findOne(@Param('id') id: string, @Req() req) {
    const schoolId =
      req.user.role === Role.SUPER_ADMIN ? undefined : req.user.schoolId;
    return this.studentsService.findOne(id, schoolId);
  }

  @Get(':id/privacy')
  @Roles(Role.SCHOOL_ADMIN, Role.SECRETARY, Role.READER, Role.SUPER_ADMIN)
  getPrivacy(@Param('id') id: string, @Req() req) {
    const schoolId =
      req.user.role === Role.SUPER_ADMIN ? undefined : req.user.schoolId;
    return this.studentsService.getPrivacyState(id, schoolId);
  }

  @Patch(':id/privacy')
  @Roles(Role.SCHOOL_ADMIN, Role.SECRETARY, Role.SUPER_ADMIN)
  updatePrivacy(
    @Param('id') id: string,
    @Body() dto: UpdateStudentPrivacyDto,
    @Req() req,
  ) {
    const schoolId =
      req.user.role === Role.SUPER_ADMIN ? undefined : req.user.schoolId;
    return this.studentsService.updatePrivacyState(id, schoolId, dto, req.user);
  }

  @Get(':id/privacy/export')
  @Roles(Role.SCHOOL_ADMIN, Role.SECRETARY, Role.READER, Role.SUPER_ADMIN)
  getPrivacyExport(@Param('id') id: string, @Req() req) {
    const schoolId =
      req.user.role === Role.SUPER_ADMIN ? undefined : req.user.schoolId;
    return this.studentsService.getPrivacyExport(id, schoolId, req.user);
  }

  @Get(':id/privacy/export/pdf')
  @Roles(Role.SCHOOL_ADMIN, Role.SECRETARY, Role.READER, Role.SUPER_ADMIN)
  async downloadPrivacyExportPdf(
    @Param('id') id: string,
    @Req() req,
    @Res() res: any,
  ) {
    const schoolId =
      req.user.role === Role.SUPER_ADMIN ? undefined : req.user.schoolId;
    await this.studentsService.downloadPrivacyExportPdf(
      id,
      schoolId,
      req.user,
      res,
    );
  }

  @Post(':id/anonymize')
  @Roles(Role.SCHOOL_ADMIN, Role.SUPER_ADMIN)
  anonymize(
    @Param('id') id: string,
    @Body() dto: AnonymizeStudentDto,
    @Req() req,
  ) {
    const schoolId =
      req.user.role === Role.SUPER_ADMIN ? undefined : req.user.schoolId;
    return this.studentsService.anonymize(id, schoolId, dto, req.user);
  }

  @Patch(':id')
  @Roles(Role.SCHOOL_ADMIN, Role.SECRETARY)
  update(
    @Param('id') id: string,
    @Body() updateStudentDto: UpdateStudentDto,
    @Req() req,
  ) {
    return this.studentsService.update(id, updateStudentDto, req.user.schoolId);
  }

  @Put(':id')
  @Roles(Role.SCHOOL_ADMIN, Role.SECRETARY)
  replace(
    @Param('id') id: string,
    @Body() updateStudentDto: UpdateStudentDto,
    @Req() req,
  ) {
    return this.studentsService.update(id, updateStudentDto, req.user.schoolId);
  }

  @Patch(':id/archive')
  @Roles(Role.SCHOOL_ADMIN, Role.SECRETARY)
  archive(@Param('id') id: string, @Req() req) {
    return this.studentsService.archive(id, req.user.schoolId, req.user);
  }

  @Post(':id/archive')
  @Roles(Role.SCHOOL_ADMIN, Role.SECRETARY)
  archiveAlias(@Param('id') id: string, @Req() req) {
    return this.studentsService.archive(id, req.user.schoolId, req.user);
  }

  @Patch(':id/restore')
  @Roles(Role.SCHOOL_ADMIN, Role.SECRETARY)
  restore(@Param('id') id: string, @Req() req) {
    return this.studentsService.restore(id, req.user.schoolId, req.user);
  }

  @Post(':id/restore')
  @Roles(Role.SCHOOL_ADMIN, Role.SECRETARY)
  restoreAlias(@Param('id') id: string, @Req() req) {
    return this.studentsService.restore(id, req.user.schoolId, req.user);
  }

  @Delete(':id')
  @Roles(Role.SCHOOL_ADMIN)
  remove(@Param('id') id: string, @Req() req) {
    return this.studentsService.remove(id, req.user.schoolId);
  }
}
