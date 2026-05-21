import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreateCourseDto } from './dto/create-course.dto';
import { UpdateCourseDto } from './dto/update-course.dto';

@Injectable()
export class CoursesService {
  constructor(private readonly prisma: PrismaService) {}

  async create(dto: CreateCourseDto, schoolId: string) {
    await this.assertUniqueCourse(schoolId, dto.name, dto.code);

    return this.prisma.course.create({
      data: {
        schoolId,
        name: dto.name.trim(),
        code: dto.code?.trim() || null,
        description: dto.description?.trim() || null,
        language: dto.language.trim(),
        level: dto.level.trim(),
        price: dto.price ?? 0,
        durationHours: dto.durationHours ?? null,
        status: dto.status?.trim() || 'ACTIVE',
      },
    });
  }

  async findAll(
    schoolId: string,
    filters: {
      search?: string;
      status?: string;
      language?: string;
      level?: string;
    },
  ) {
    const where: any = { schoolId };

    if (filters.status) where.status = filters.status;
    if (filters.language) where.language = filters.language;
    if (filters.level) where.level = filters.level;
    if (filters.search) {
      where.OR = [
        { name: { contains: filters.search, mode: 'insensitive' } },
        { code: { contains: filters.search, mode: 'insensitive' } },
        { description: { contains: filters.search, mode: 'insensitive' } },
      ];
    }

    return this.prisma.course.findMany({
      where,
      orderBy: [{ name: 'asc' }],
      include: {
        _count: {
          select: { enrollments: true },
        },
      },
    });
  }

  async findOne(id: string, schoolId: string) {
    const course = await this.prisma.course.findUnique({
      where: { id },
      include: {
        enrollments: {
          include: {
            student: {
              select: { id: true, name: true, email: true },
            },
            session: {
              select: { id: true, name: true },
            },
          },
          orderBy: { registrationDate: 'desc' },
          take: 20,
        },
        _count: {
          select: { enrollments: true },
        },
      },
    });

    if (!course) {
      throw new NotFoundException('Cours introuvable.');
    }
    if (course.schoolId !== schoolId) {
      throw new ForbiddenException('Acces refuse.');
    }

    return course;
  }

  async update(id: string, dto: UpdateCourseDto, schoolId: string) {
    const current = await this.findOne(id, schoolId);

    if (
      (dto.name && dto.name.trim() !== current.name) ||
      (dto.code !== undefined && (dto.code?.trim() || null) !== current.code)
    ) {
      await this.assertUniqueCourse(
        schoolId,
        dto.name?.trim() || current.name,
        dto.code?.trim() || null,
        id,
      );
    }

    return this.prisma.course.update({
      where: { id },
      data: {
        ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
        ...(dto.code !== undefined ? { code: dto.code?.trim() || null } : {}),
        ...(dto.description !== undefined
          ? { description: dto.description?.trim() || null }
          : {}),
        ...(dto.language !== undefined ? { language: dto.language.trim() } : {}),
        ...(dto.level !== undefined ? { level: dto.level.trim() } : {}),
        ...(dto.price !== undefined ? { price: dto.price } : {}),
        ...(dto.durationHours !== undefined
          ? { durationHours: dto.durationHours }
          : {}),
        ...(dto.status !== undefined ? { status: dto.status.trim() } : {}),
      },
    });
  }

  async remove(id: string, schoolId: string) {
    const current = await this.findOne(id, schoolId);
    if (current._count.enrollments > 0) {
      throw new ConflictException(
        'Impossible de supprimer un cours deja utilise par des inscriptions.',
      );
    }

    return this.prisma.course.delete({
      where: { id },
    });
  }

  private async assertUniqueCourse(
    schoolId: string,
    name: string,
    code?: string | null,
    excludeId?: string,
  ) {
    const duplicate = await this.prisma.course.findFirst({
      where: {
        schoolId,
        id: excludeId ? { not: excludeId } : undefined,
        OR: [
          { name: name.trim() },
          ...(code ? [{ code: code.trim() }] : []),
        ],
      },
      select: { id: true },
    });

    if (duplicate) {
      throw new ConflictException('Un cours similaire existe deja pour cette ecole.');
    }
  }
}
