import {
  Controller,
  Get,
  Post,
  Delete,
  Param,
  Body,
  UseGuards,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { Role } from '@prisma/client';

@Controller('schools/:id/documents')
@UseGuards(JwtAuthGuard, RolesGuard)
export class DocumentsController {
  constructor(private prisma: PrismaService) {}

  @Get()
  @Roles(Role.SUPER_ADMIN, Role.SCHOOL_ADMIN)
  async findAll(@Param('id') schoolId: string) {
    return this.prisma.document.findMany({
      where: { schoolId },
      orderBy: { createdAt: 'desc' },
    });
  }

  @Post()
  @Roles(Role.SUPER_ADMIN, Role.SCHOOL_ADMIN)
  async create(
    @Param('id') schoolId: string,
    @Body()
    body: { name: string; type: string; fileUrl: string; size?: number },
  ) {
    const school = await this.prisma.school.findUnique({
      where: { id: schoolId },
    });
    if (!school) throw new NotFoundException('School not found');

    return this.prisma.document.create({
      data: {
        ...body,
        schoolId,
      },
    });
  }

  @Delete(':docId')
  @Roles(Role.SUPER_ADMIN, Role.SCHOOL_ADMIN)
  async remove(@Param('docId') docId: string) {
    return this.prisma.document.delete({
      where: { id: docId },
    });
  }
}
