import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class AuditService {
  constructor(private prisma: PrismaService) {}

  async findAll(filters: any) {
    const {
      search,
      action,
      entityType,
      schoolId,
      userId,
      actorType,
      fromDate,
      toDate,
      page = 1,
      limit = 50,
    } = filters;

    const where: any = {};

    if (search) {
      where.OR = [
        { userEmail: { contains: search, mode: 'insensitive' } },
        { action: { contains: search, mode: 'insensitive' } },
      ];
    }

    if (action && action !== 'all') where.action = { contains: action };
    if (entityType && entityType !== 'all') where.entityType = entityType;
    if (schoolId && schoolId !== 'all') where.schoolId = schoolId;
    if (userId) where.userId = userId;
    if (actorType && actorType !== 'all') where.actorType = actorType;

    if (fromDate || toDate) {
      where.createdAt = {};
      if (fromDate) where.createdAt.gte = new Date(fromDate);
      if (toDate) where.createdAt.lte = new Date(toDate);
    }

    const skip = (parseInt(page as string) - 1) * parseInt(limit as string);

    return this.prisma.auditLog.findMany({
      where,
      include: {
        school: {
          select: { name: true },
        },
      },
      orderBy: { createdAt: 'desc' },
      skip,
      take: parseInt(limit as string),
    });
  }

  async createLog(data: {
    action: string;
    entityType: string;
    entityId?: string;
    userId: string;
    userEmail: string;
    userRole?: string;
    schoolId?: string;
    ip?: string;
    userAgent?: string;
    before?: any;
    details?: any;
  }) {
    return (this.prisma.auditLog as any).create({
      data: {
        ...data,
        before: data.before ? JSON.stringify(data.before) : null,
        details: data.details ? JSON.stringify(data.details) : null,
      },
    });
  }
}
