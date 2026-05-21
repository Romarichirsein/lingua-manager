import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { randomUUID } from 'crypto';
import { SchoolRegistryService } from './school-registry.service';
import { CreateTeacherDto } from './dto/create-teacher.dto';
import { UpdateTeacherDto } from './dto/update-teacher.dto';

type AuditActor = {
  userId?: string;
  userEmail?: string;
};

export type TeacherRecord = {
  id: string;
  civility?: string | null;
  firstName: string;
  lastName: string;
  fullName: string;
  displayName: string;
  email?: string | null;
  phone?: string | null;
  languages: string[];
  levels: string[];
  qualifications?: string | null;
  hireDate?: string | null;
  city?: string | null;
  address?: string | null;
  createdAt: string;
  updatedAt: string;
};

@Injectable()
export class SchoolTeachersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly registry: SchoolRegistryService,
  ) {}

  async list(schoolId: string) {
    await this.ensureSchoolExists(schoolId);

    const teachers = await this.getTeachersRegistry(schoolId);
    const enriched = await Promise.all(
      teachers.map(async (teacher) => ({
        ...teacher,
        stats: await this.computeTeacherStats(schoolId, teacher.fullName),
      })),
    );

    return enriched.sort((a, b) =>
      a.displayName.localeCompare(b.displayName, 'fr', { sensitivity: 'base' }),
    );
  }

  async getOne(schoolId: string, teacherId: string) {
    const teacher = await this.findTeacherOrThrow(schoolId, teacherId);
    const stats = await this.computeTeacherStats(schoolId, teacher.fullName);

    const students = await this.prisma.student.findMany({
      where: {
        schoolId,
        teacher: teacher.fullName,
      },
      include: {
        enrollments: {
          include: {
            session: {
              select: { name: true },
            },
          },
          orderBy: {
            registrationDate: 'desc',
          },
        },
      },
      orderBy: {
        name: 'asc',
      },
    });

    return {
      ...teacher,
      stats,
      students,
    };
  }

  async create(
    schoolId: string,
    dto: CreateTeacherDto,
    actor?: AuditActor,
  ): Promise<TeacherRecord> {
    await this.ensureSchoolExists(schoolId);

    const teachers = await this.getTeachersRegistry(schoolId);
    const candidate = this.buildTeacherRecord(dto);

    this.assertUniqueTeacher(teachers, candidate);

    teachers.push(candidate);
    await this.saveTeachersRegistry(schoolId, teachers);
    await this.logTeacherAudit('teacher.created', schoolId, candidate, actor);

    return candidate;
  }

  async update(
    schoolId: string,
    teacherId: string,
    dto: UpdateTeacherDto,
    actor?: AuditActor,
  ): Promise<TeacherRecord> {
    const teachers = await this.getTeachersRegistry(schoolId);
    const teacherIndex = teachers.findIndex((teacher) => teacher.id === teacherId);

    if (teacherIndex === -1) {
      throw new NotFoundException('Enseignant introuvable');
    }

    const previousTeacher = teachers[teacherIndex];
    const nextTeacher = this.buildTeacherRecord(
      {
        civility: dto.civility ?? previousTeacher.civility ?? undefined,
        firstName: dto.firstName ?? previousTeacher.firstName,
        lastName: dto.lastName ?? previousTeacher.lastName,
        email: dto.email ?? previousTeacher.email ?? undefined,
        phone: dto.phone ?? previousTeacher.phone ?? undefined,
        languages: dto.languages ?? previousTeacher.languages,
        levels: dto.levels ?? previousTeacher.levels,
        qualifications:
          dto.qualifications ?? previousTeacher.qualifications ?? undefined,
        hireDate: dto.hireDate ?? previousTeacher.hireDate ?? undefined,
        city: dto.city ?? previousTeacher.city ?? undefined,
        address: dto.address ?? previousTeacher.address ?? undefined,
      },
      previousTeacher,
    );

    this.assertUniqueTeacher(
      teachers.filter((teacher) => teacher.id !== teacherId),
      nextTeacher,
    );

    teachers[teacherIndex] = nextTeacher;
    await this.saveTeachersRegistry(schoolId, teachers);

    if (previousTeacher.fullName !== nextTeacher.fullName) {
      await this.prisma.student.updateMany({
        where: {
          schoolId,
          teacher: previousTeacher.fullName,
        },
        data: {
          teacher: nextTeacher.fullName,
        },
      });
    }

    await this.prisma.auditLog.create({
      data: {
        action: 'teacher.updated',
        entityType: 'Teacher',
        entityId: teacherId,
        schoolId,
        userId: actor?.userId || 'SYSTEM',
        userEmail: actor?.userEmail || 'system@linguamanager.local',
        details: JSON.stringify({
          before: previousTeacher,
          after: nextTeacher,
        }),
      },
    });

    return nextTeacher;
  }

  async remove(
    schoolId: string,
    teacherId: string,
    actor?: AuditActor,
  ): Promise<{ success: true }> {
    const teachers = await this.getTeachersRegistry(schoolId);
    const teacher = teachers.find((item) => item.id === teacherId);

    if (!teacher) {
      throw new NotFoundException('Enseignant introuvable');
    }

    const assignedStudents = await this.prisma.student.count({
      where: {
        schoolId,
        teacher: teacher.fullName,
      },
    });

    if (assignedStudents > 0) {
      throw new BadRequestException(
        "Impossible de supprimer un enseignant qui a encore des eleves assignes",
      );
    }

    const nextTeachers = teachers.filter((item) => item.id !== teacherId);
    await this.saveTeachersRegistry(schoolId, nextTeachers);
    await this.logTeacherAudit('teacher.deleted', schoolId, teacher, actor);

    return { success: true };
  }

  async assignStudents(
    schoolId: string,
    teacherId: string,
    studentIds: string[],
    actor?: AuditActor,
  ) {
    const teacher = await this.findTeacherOrThrow(schoolId, teacherId);
    const uniqueStudentIds = [...new Set(studentIds.filter(Boolean))];

    if (uniqueStudentIds.length === 0) {
      throw new BadRequestException('Aucun eleve selectionne');
    }

    const matchingStudents = await this.prisma.student.findMany({
      where: {
        schoolId,
        id: { in: uniqueStudentIds },
      },
      select: {
        id: true,
      },
    });

    if (matchingStudents.length !== uniqueStudentIds.length) {
      throw new BadRequestException(
        'Un ou plusieurs eleves n appartiennent pas a cette ecole',
      );
    }

    await this.prisma.student.updateMany({
      where: {
        schoolId,
        id: { in: uniqueStudentIds },
      },
      data: {
        teacher: teacher.fullName,
      },
    });

    await this.prisma.auditLog.create({
      data: {
        action: 'teacher.students_assigned',
        entityType: 'Teacher',
        entityId: teacher.id,
        schoolId,
        userId: actor?.userId || 'SYSTEM',
        userEmail: actor?.userEmail || 'system@linguamanager.local',
        details: JSON.stringify({
          teacherId: teacher.id,
          teacherName: teacher.displayName,
          studentIds: uniqueStudentIds,
        }),
      },
    });

    return this.getOne(schoolId, teacherId);
  }

  async unassignStudents(
    schoolId: string,
    teacherId: string,
    studentIds: string[],
    actor?: AuditActor,
  ) {
    const teacher = await this.findTeacherOrThrow(schoolId, teacherId);
    const uniqueStudentIds = [...new Set(studentIds.filter(Boolean))];

    if (uniqueStudentIds.length === 0) {
      throw new BadRequestException('Aucun eleve selectionne');
    }

    await this.prisma.student.updateMany({
      where: {
        schoolId,
        id: { in: uniqueStudentIds },
        teacher: teacher.fullName,
      },
      data: {
        teacher: null,
      },
    });

    await this.prisma.auditLog.create({
      data: {
        action: 'teacher.students_unassigned',
        entityType: 'Teacher',
        entityId: teacher.id,
        schoolId,
        userId: actor?.userId || 'SYSTEM',
        userEmail: actor?.userEmail || 'system@linguamanager.local',
        details: JSON.stringify({
          teacherId: teacher.id,
          teacherName: teacher.displayName,
          studentIds: uniqueStudentIds,
        }),
      },
    });

    return this.getOne(schoolId, teacherId);
  }

  private async ensureSchoolExists(schoolId: string) {
    const school = await this.prisma.school.findUnique({
      where: { id: schoolId },
      select: { id: true },
    });

    if (!school) {
      throw new NotFoundException('Ecole introuvable');
    }
  }

  private async findTeacherOrThrow(
    schoolId: string,
    teacherId: string,
  ): Promise<TeacherRecord> {
    const teachers = await this.getTeachersRegistry(schoolId);
    const teacher = teachers.find((item) => item.id === teacherId);

    if (!teacher) {
      throw new NotFoundException('Enseignant introuvable');
    }

    return teacher;
  }

  private async getTeachersRegistry(schoolId: string): Promise<TeacherRecord[]> {
    return this.registry.getJson<TeacherRecord[]>(this.getTeachersKey(schoolId), []);
  }

  private async saveTeachersRegistry(
    schoolId: string,
    teachers: TeacherRecord[],
  ): Promise<void> {
    await this.registry.setJson(
      this.getTeachersKey(schoolId),
      teachers,
      `Teachers registry for school ${schoolId}`,
    );
  }

  private buildTeacherRecord(
    source: CreateTeacherDto | UpdateTeacherDto,
    existing?: TeacherRecord,
  ): TeacherRecord {
    const firstName = (source.firstName || '').trim();
    const lastName = (source.lastName || '').trim();
    const civility = source.civility?.trim() || null;
    const fullName = `${firstName} ${lastName}`.trim();

    if (!fullName) {
      throw new BadRequestException('Le nom complet de l enseignant est requis');
    }

    const timestamp = new Date().toISOString();
    const languages = this.normalizeStringList(source.languages);
    const levels = this.normalizeStringList(source.levels);

    return {
      id: existing?.id || randomUUID(),
      civility,
      firstName,
      lastName,
      fullName,
      displayName: civility ? `${civility} ${fullName}` : fullName,
      email: source.email?.trim() || null,
      phone: source.phone?.trim() || null,
      languages,
      levels,
      qualifications: source.qualifications?.trim() || null,
      hireDate: source.hireDate || null,
      city: source.city?.trim() || null,
      address: source.address?.trim() || null,
      createdAt: existing?.createdAt || timestamp,
      updatedAt: timestamp,
    };
  }

  private assertUniqueTeacher(
    teachers: TeacherRecord[],
    candidate: TeacherRecord,
  ): void {
    const normalizedFullName = candidate.fullName.toLowerCase();
    const normalizedEmail = candidate.email?.toLowerCase() || null;

    const duplicate = teachers.find((teacher) => {
      const sameName = teacher.fullName.toLowerCase() === normalizedFullName;
      const sameEmail =
        normalizedEmail &&
        teacher.email &&
        teacher.email.toLowerCase() === normalizedEmail;
      return sameName || sameEmail;
    });

    if (duplicate) {
      throw new BadRequestException(
        'Un enseignant avec le meme nom ou email existe deja',
      );
    }
  }

  private normalizeStringList(input?: string[]): string[] {
    return [...new Set((input || []).map((item) => item.trim()).filter(Boolean))];
  }

  private async computeTeacherStats(schoolId: string, teacherFullName: string) {
    const [
      activeStudents,
      totalStudents,
      activeEnrollments,
      totalEnrollments,
      completedEnrollments,
      revenueAggregate,
    ] = await Promise.all([
      this.prisma.student.count({
        where: {
          schoolId,
          teacher: teacherFullName,
          status: 'ACTIVE',
          enrollments: {
            some: {
              status: 'EN_COURS',
            },
          },
        },
      }),
      this.prisma.student.count({
        where: {
          schoolId,
          teacher: teacherFullName,
        },
      }),
      this.prisma.enrollment.count({
        where: {
          schoolId,
          status: 'EN_COURS',
          student: {
            teacher: teacherFullName,
          },
        },
      }),
      this.prisma.enrollment.count({
        where: {
          schoolId,
          student: {
            teacher: teacherFullName,
          },
        },
      }),
      this.prisma.enrollment.count({
        where: {
          schoolId,
          status: 'TERMINE',
          student: {
            teacher: teacherFullName,
          },
        },
      }),
      this.prisma.payment.aggregate({
        _sum: { amount: true },
        where: {
          status: 'COMPLETED',
          enrollment: {
            student: {
              schoolId,
              teacher: teacherFullName,
            },
          },
        },
      }),
    ]);

    return {
      activeStudents,
      totalStudents,
      activeEnrollments,
      totalEnrollments,
      completedEnrollments,
      revenueGenerated: revenueAggregate._sum.amount || 0,
    };
  }

  private async logTeacherAudit(
    action: string,
    schoolId: string,
    teacher: TeacherRecord,
    actor?: AuditActor,
  ) {
    await this.prisma.auditLog.create({
      data: {
        action,
        entityType: 'Teacher',
        entityId: teacher.id,
        schoolId,
        userId: actor?.userId || 'SYSTEM',
        userEmail: actor?.userEmail || 'system@linguamanager.local',
        details: JSON.stringify(teacher),
      },
    });
  }

  private getTeachersKey(schoolId: string) {
    return `school:${schoolId}:teachers`;
  }
}
