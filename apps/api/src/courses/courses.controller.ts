import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { Role } from '@prisma/client';
import { Roles } from '../auth/decorators/roles.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { CoursesService } from './courses.service';
import { CreateCourseDto } from './dto/create-course.dto';
import { UpdateCourseDto } from './dto/update-course.dto';

@Controller('courses')
@UseGuards(JwtAuthGuard, RolesGuard)
export class CoursesController {
  constructor(private readonly coursesService: CoursesService) {}

  @Post()
  @Roles(Role.SCHOOL_ADMIN, Role.SECRETARY)
  create(@Body() dto: CreateCourseDto, @Req() req) {
    return this.coursesService.create(dto, req.user.schoolId);
  }

  @Get()
  @Roles(Role.SCHOOL_ADMIN, Role.SECRETARY, Role.READER)
  findAll(
    @Req() req,
    @Query('search') search?: string,
    @Query('status') status?: string,
    @Query('language') language?: string,
    @Query('level') level?: string,
  ) {
    return this.coursesService.findAll(req.user.schoolId, {
      search,
      status,
      language,
      level,
    });
  }

  @Get(':id')
  @Roles(Role.SCHOOL_ADMIN, Role.SECRETARY, Role.READER)
  findOne(@Param('id') id: string, @Req() req) {
    return this.coursesService.findOne(id, req.user.schoolId);
  }

  @Patch(':id')
  @Roles(Role.SCHOOL_ADMIN, Role.SECRETARY)
  update(@Param('id') id: string, @Body() dto: UpdateCourseDto, @Req() req) {
    return this.coursesService.update(id, dto, req.user.schoolId);
  }

  @Delete(':id')
  @Roles(Role.SCHOOL_ADMIN)
  remove(@Param('id') id: string, @Req() req) {
    return this.coursesService.remove(id, req.user.schoolId);
  }
}
