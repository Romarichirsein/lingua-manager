import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreateEnrollmentDto } from './dto/create-enrollment.dto';
import { UpdateEnrollmentDto } from './dto/update-enrollment.dto';
import { UpdateEnrollmentStatusDto } from './dto/update-enrollment-status.dto';
import { AuditService } from '../audit/audit.service';

@Injectable()
export class EnrollmentsService {
  constructor(
    private prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  async create(createEnrollmentDto: CreateEnrollmentDto, schoolId: string) {
    const student = await this.prisma.student.findUnique({
      where: { id: createEnrollmentDto.studentId },
    });

    if (!student || student.schoolId !== schoolId) {
      throw new ForbiddenException("L'etudiant n'appartient pas a votre ecole");
    }

    if (createEnrollmentDto.sessionId) {
      const session = await this.prisma.session.findUnique({
        where: { id: createEnrollmentDto.sessionId },
      });
      if (!session || session.schoolId !== schoolId) {
        throw new ForbiddenException("La session n'appartient pas a votre ecole");
      }
    }

    const course = createEnrollmentDto.courseId
      ? await this.prisma.course.findUnique({
          where: { id: createEnrollmentDto.courseId },
        })
      : null;

    if (createEnrollmentDto.courseId && (!course || course.schoolId !== schoolId)) {
      throw new ForbiddenException("Le cours n'appartient pas a votre ecole");
    }

    if (createEnrollmentDto.courseId) {
      const duplicate = await this.prisma.enrollment.findFirst({
        where: {
          schoolId,
          studentId: createEnrollmentDto.studentId,
          courseId: createEnrollmentDto.courseId,
          status: 'EN_COURS',
        },
        select: { id: true },
      });

      if (duplicate) {
        throw new BadRequestException(
          'Une inscription en cours existe deja pour cet eleve sur ce cours.',
        );
      }
    }

    const language = createEnrollmentDto.language || course?.language;
    const level = createEnrollmentDto.level || course?.level;
    const price =
      createEnrollmentDto.price !== undefined
        ? createEnrollmentDto.price
        : createEnrollmentDto.totalAmount !== undefined
          ? createEnrollmentDto.totalAmount
          : course?.price;

    if (!language || !level || price === undefined || price === null) {
      throw new BadRequestException(
        'CourseId ou language, level et price sont requis.',
      );
    }

    const { totalAmount: _ignoredTotalAmount, ...rawEnrollmentDto } =
      createEnrollmentDto as CreateEnrollmentDto & { totalAmount?: number };

    return this.prisma.$transaction(async (tx) => {
      const enrollment = await tx.enrollment.create({
        data: {
          ...rawEnrollmentDto,
          courseId: course?.id,
          language,
          level,
          price,
          notes: createEnrollmentDto.notes,
          schoolId,
          balance: price - (createEnrollmentDto.totalPaid || 0),
          startDate: createEnrollmentDto.startDate
            ? new Date(createEnrollmentDto.startDate)
            : undefined,
          endDate: createEnrollmentDto.endDate
            ? new Date(createEnrollmentDto.endDate)
            : undefined,
        },
      });

      if (createEnrollmentDto.totalPaid && createEnrollmentDto.totalPaid > 0) {
        await tx.payment.create({
          data: {
            studentId: createEnrollmentDto.studentId,
            enrollmentId: enrollment.id,
            amount: createEnrollmentDto.totalPaid,
            purpose: `Acompte inscription ${language} ${level}`,
            method: 'CASH',
            status: 'COMPLETED',
          },
        });
      }

      return enrollment;
    });
  }

  async findAll(
    schoolId: string,
    filters: {
      studentId?: string;
      sessionId?: string;
      status?: string;
      search?: string;
      courseId?: string;
      page?: number;
      limit?: number;
    },
  ) {
    const where: any = {
      schoolId,
      studentId: filters.studentId,
      sessionId: filters.sessionId,
      courseId: filters.courseId,
      status: filters.status,
    };

    if (filters.search) {
      where.OR = [
        { student: { name: { contains: filters.search, mode: 'insensitive' } } },
        { student: { email: { contains: filters.search, mode: 'insensitive' } } },
        { language: { contains: filters.search, mode: 'insensitive' } },
        { level: { contains: filters.search, mode: 'insensitive' } },
        { course: { name: { contains: filters.search, mode: 'insensitive' } } },
      ];
    }

    const limit = Math.min(200, Math.max(1, Number(filters.limit) || 50));
    const page = Math.max(1, Number(filters.page) || 1);
    const [rows, total] = await Promise.all([
      this.prisma.enrollment.findMany({
        where,
        include: {
          student: { select: { name: true, email: true } },
          session: { select: { name: true } },
          course: {
            select: {
              id: true,
              name: true,
              code: true,
              language: true,
              level: true,
            },
          },
        },
        orderBy: { registrationDate: 'desc' },
        ...(filters.page || filters.limit
          ? {
              skip: (page - 1) * limit,
              take: limit,
            }
          : {}),
      }),
      this.prisma.enrollment.count({ where }),
    ]);

    if (filters.page || filters.limit) {
      return {
        data: rows,
        pagination: {
          page,
          limit,
          total,
          totalPages: Math.max(1, Math.ceil(total / limit)),
        },
      };
    }

    return rows;
  }

  async findOne(id: string, schoolId: string) {
    const enrollment = await this.prisma.enrollment.findUnique({
      where: { id },
      include: {
        student: true,
        session: true,
        course: true,
        payments: {
          orderBy: { date: 'desc' },
        },
      },
    });

    if (!enrollment) throw new NotFoundException('Inscription non trouvee');
    if (enrollment.schoolId !== schoolId) throw new ForbiddenException('Acces refuse');

    return enrollment;
  }

  async update(id: string, updateEnrollmentDto: UpdateEnrollmentDto, schoolId: string) {
    const enrollment = await this.findOne(id, schoolId);

    const data: any = { ...updateEnrollmentDto };
    if (updateEnrollmentDto.totalAmount !== undefined && updateEnrollmentDto.price === undefined) {
      data.price = updateEnrollmentDto.totalAmount;
    }
    if (updateEnrollmentDto.startDate) data.startDate = new Date(updateEnrollmentDto.startDate);
    if (updateEnrollmentDto.endDate) data.endDate = new Date(updateEnrollmentDto.endDate);

    if (updateEnrollmentDto.courseId) {
      const course = await this.prisma.course.findUnique({
        where: { id: updateEnrollmentDto.courseId },
      });

      if (!course || course.schoolId !== schoolId) {
        throw new ForbiddenException("Le cours n'appartient pas a votre ecole");
      }

      data.courseId = course.id;
      data.language = updateEnrollmentDto.language || course.language;
      data.level = updateEnrollmentDto.level || course.level;
      if (updateEnrollmentDto.price === undefined) {
        data.price = course.price;
      }
    }

    const nextPrice =
      data.price !== undefined ? data.price : updateEnrollmentDto.price;
    if (nextPrice !== undefined) {
      data.balance = nextPrice - enrollment.totalPaid;
    }

    return this.prisma.enrollment.update({
      where: { id },
      data,
    });
  }

  async getStats(schoolId: string) {
    const [total, active, completed, cancelled, suspended, totalRevenue, pendingRevenue] =
      await Promise.all([
        this.prisma.enrollment.count({
          where: { schoolId },
        }),
        this.prisma.enrollment.count({
          where: { schoolId, status: 'EN_COURS' },
        }),
        this.prisma.enrollment.count({
          where: { schoolId, status: 'TERMINE' },
        }),
        this.prisma.enrollment.count({
          where: { schoolId, status: 'ANNULE' },
        }),
        this.prisma.enrollment.count({
          where: { schoolId, status: 'SUSPENDU' },
        }),
        this.prisma.enrollment.aggregate({
          where: {
            schoolId,
            status: { in: ['EN_COURS', 'TERMINE'] },
          },
          _sum: { totalPaid: true },
        }),
        this.prisma.enrollment.aggregate({
          where: {
            schoolId,
            status: { in: ['EN_COURS', 'SUSPENDU'] },
          },
          _sum: { balance: true },
        }),
      ]);

    return {
      total,
      byStatus: {
        active,
        completed,
        cancelled,
        suspended,
      },
      revenue: {
        total: totalRevenue._sum.totalPaid || 0,
        pending: pendingRevenue._sum.balance || 0,
      },
    };
  }

  async remove(id: string, schoolId: string) {
    await this.findOne(id, schoolId);

    const paymentCount = await this.prisma.payment.count({
      where: { enrollmentId: id },
    });

    if (paymentCount > 0) {
      throw new ForbiddenException(
        'Impossible de supprimer une inscription avec des paiements enregistres',
      );
    }

    return this.prisma.enrollment.delete({
      where: { id },
    });
  }

  async suspend(
    id: string,
    schoolId: string,
    actor: any,
    dto: UpdateEnrollmentStatusDto,
  ) {
    const enrollment = await this.findOne(id, schoolId);

    if (enrollment.status !== 'EN_COURS') {
      throw new BadRequestException(
        'Seules les inscriptions en cours peuvent etre suspendues.',
      );
    }

    const updated = await this.prisma.enrollment.update({
      where: { id },
      data: {
        status: 'SUSPENDU',
        suspendedAt: new Date(),
        notes: dto.reason
          ? [enrollment.notes, `Suspension: ${dto.reason}`].filter(Boolean).join('\n')
          : enrollment.notes,
      },
    });

    await this.logStatusChange(enrollment, updated.status, actor, {
      reason: dto.reason || null,
    });

    return updated;
  }

  async reactivate(id: string, schoolId: string, actor: any) {
    const enrollment = await this.findOne(id, schoolId);

    if (enrollment.status !== 'SUSPENDU') {
      throw new BadRequestException(
        'Seules les inscriptions suspendues peuvent etre reactivees.',
      );
    }

    const updated = await this.prisma.enrollment.update({
      where: { id },
      data: { status: 'EN_COURS', suspendedAt: null },
    });

    await this.logStatusChange(enrollment, updated.status, actor);

    return updated;
  }

  async complete(id: string, schoolId: string, actor: any) {
    const enrollment = await this.findOne(id, schoolId);

    if (!['EN_COURS', 'SUSPENDU'].includes(enrollment.status)) {
      throw new BadRequestException(
        'Cette inscription ne peut pas etre marquee comme terminee.',
      );
    }

    const updated = await this.prisma.enrollment.update({
      where: { id },
      data: {
        status: 'TERMINE',
        completedAt: new Date(),
        balance: Math.max(0, enrollment.price - enrollment.totalPaid),
      },
    });

    await this.logStatusChange(enrollment, updated.status, actor);

    return updated;
  }

  async cancel(
    id: string,
    schoolId: string,
    actor: any,
    dto: UpdateEnrollmentStatusDto,
  ) {
    const enrollment = await this.findOne(id, schoolId);

    if (enrollment.status === 'ANNULE') {
      throw new BadRequestException('Cette inscription est deja annulee.');
    }

    if (enrollment.totalPaid > 0 && dto.refundAmount === undefined) {
      throw new BadRequestException(
        'Precisez un montant de remboursement, meme 0, pour annuler une inscription deja payee.',
      );
    }

    const refundAmount = Math.min(
      Math.max(dto.refundAmount ?? 0, 0),
      enrollment.totalPaid,
    );

    const updated = await this.prisma.enrollment.update({
      where: { id },
      data: {
        status: 'ANNULE',
        cancelledAt: new Date(),
        notes: dto.reason
          ? [enrollment.notes, `Annulation: ${dto.reason}`].filter(Boolean).join('\n')
          : enrollment.notes,
      },
    });

    await this.logStatusChange(enrollment, updated.status, actor, {
      reason: dto.reason || null,
      refundAmount,
    });

    return {
      ...updated,
      refundAmount,
    };
  }

  private async logStatusChange(
    enrollment: any,
    nextStatus: string,
    actor: any,
    details?: Record<string, unknown>,
  ) {
    await this.auditService.createLog({
      action: 'ENROLLMENT_STATUS_CHANGED',
      entityType: 'Enrollment',
      entityId: enrollment.id,
      userId: actor.sub || actor.id,
      userEmail: actor.email,
      userRole: actor.role,
      schoolId: enrollment.schoolId,
      before: {
        status: enrollment.status,
      },
      details: {
        from: enrollment.status,
        to: nextStatus,
        ...details,
      },
    });
  }
}
