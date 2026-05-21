import { Injectable, BadRequestException } from '@nestjs/common';
import { Role } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { normalizeTransactionStatus } from '../common/transactions/transaction-status.util';
import { SchoolRegistryService } from '../schools/school-registry.service';
import { SystemCacheService } from '../common/cache/system-cache.service';

const SEARCH_CACHE_TTL_MS = 5 * 60 * 1000;

@Injectable()
export class SearchService {
  constructor(
    private prisma: PrismaService,
    private registry: SchoolRegistryService,
    private readonly cache: SystemCacheService,
  ) {}

  async globalSearch(
    query: string,
    context?: { role?: string; schoolId?: string },
  ) {
    if (!query || query.length < 2) {
      throw new BadRequestException('Query must be at least 2 characters long');
    }

    if (context?.role === Role.SUPER_ADMIN) {
      return this.cachedSearch(`search:platform:${query.toLowerCase()}`, () =>
        this.platformSearch(query),
      );
    }

    if (!context?.schoolId) {
      throw new BadRequestException('School context is required');
    }

    const schoolId = context.schoolId;
    return this.cachedSearch(
      `search:school:${schoolId}:${query.toLowerCase()}`,
      () => this.schoolSearch(query, schoolId),
    );
  }

  private async cachedSearch<T>(key: string, loader: () => Promise<T>) {
    const cached = this.cache.get<T>(key);
    if (cached) {
      return cached;
    }

    const result = await loader();
    this.cache.set(key, result, SEARCH_CACHE_TTL_MS);
    return result;
  }

  private async platformSearch(query: string) {
    const [schools, users, transactions, students] = await Promise.all([
      this.prisma.school.findMany({
        where: {
          OR: [
            { name: { contains: query, mode: 'insensitive' } },
            { contactEmail: { contains: query, mode: 'insensitive' } },
            { city: { contains: query, mode: 'insensitive' } },
          ],
          isDeleted: false,
        },
        take: 5,
        select: { id: true, name: true, city: true, subscriptionStatus: true },
      }),
      this.prisma.user.findMany({
        where: {
          OR: [
            { email: { contains: query, mode: 'insensitive' } },
            { name: { contains: query, mode: 'insensitive' } },
          ],
        },
        take: 5,
        select: {
          id: true,
          email: true,
          name: true,
          role: true,
          school: { select: { id: true, name: true } },
        },
      }),
      this.prisma.paymentTransaction.findMany({
        where: {
          OR: [
            { reference: { contains: query, mode: 'insensitive' } },
            { externalId: { contains: query, mode: 'insensitive' } },
          ],
        },
        take: 5,
        select: {
          id: true,
          reference: true,
          amount: true,
          status: true,
          school: { select: { name: true } },
        },
      }),
      this.prisma.student.findMany({
        where: {
          OR: [
            { name: { contains: query, mode: 'insensitive' } },
            { email: { contains: query, mode: 'insensitive' } },
            { phone: { contains: query, mode: 'insensitive' } },
          ],
        },
        take: 5,
        select: {
          id: true,
          name: true,
          email: true,
          school: { select: { name: true } },
        },
      }),
    ]);

    return {
      results: {
        schools: schools.map((item) => ({ ...item, type: 'school' })),
        users: users.map((item) => ({ ...item, type: 'user' })),
        transactions: transactions.map((item) => ({
          ...item,
          status: normalizeTransactionStatus(item.status),
          type: 'transaction',
        })),
        students: students.map((item) => ({ ...item, type: 'student' })),
        teachers: [],
        enrollments: [],
        payments: [],
        documents: [],
      },
    };
  }

  private async schoolSearch(query: string, schoolId: string) {
    const numericValue = Number(query.replace(/\s/g, ''));
    const hasNumericValue = !Number.isNaN(numericValue);

    const [students, enrollments, payments, documents, teachers] =
      await Promise.all([
        this.prisma.student.findMany({
          where: {
            schoolId,
            OR: [
              { name: { contains: query, mode: 'insensitive' } },
              { email: { contains: query, mode: 'insensitive' } },
              { phone: { contains: query, mode: 'insensitive' } },
              { teacher: { contains: query, mode: 'insensitive' } },
            ],
          },
          take: 5,
          select: {
            id: true,
            name: true,
            email: true,
            phone: true,
            teacher: true,
          },
        }),
        this.prisma.enrollment.findMany({
          where: {
            schoolId,
            OR: [
              { language: { contains: query, mode: 'insensitive' } },
              { level: { contains: query, mode: 'insensitive' } },
              { status: { contains: query, mode: 'insensitive' } },
              { student: { name: { contains: query, mode: 'insensitive' } } },
              { session: { name: { contains: query, mode: 'insensitive' } } },
            ],
          },
          take: 5,
          include: {
            student: { select: { id: true, name: true } },
            session: { select: { name: true } },
          },
          orderBy: { updatedAt: 'desc' },
        }),
        this.prisma.payment.findMany({
          where: {
            student: { schoolId },
            OR: [
              { purpose: { contains: query, mode: 'insensitive' } },
              { notes: { contains: query, mode: 'insensitive' } },
              { student: { name: { contains: query, mode: 'insensitive' } } },
              ...(hasNumericValue ? [{ amount: numericValue }] : []),
            ].filter(Boolean) as any,
          },
          take: 5,
          include: {
            student: { select: { id: true, name: true } },
            enrollment: {
              select: {
                id: true,
                language: true,
                level: true,
                session: { select: { name: true } },
              },
            },
          },
          orderBy: { date: 'desc' },
        }),
        this.prisma.document.findMany({
          where: {
            schoolId,
            OR: [
              { name: { contains: query, mode: 'insensitive' } },
              { type: { contains: query, mode: 'insensitive' } },
            ],
          },
          take: 5,
          orderBy: { createdAt: 'desc' },
        }),
        this.registry.getJson<any[]>(`school:${schoolId}:teachers`, []),
      ]);

    const teacherResults = teachers
      .filter((teacher) =>
        [teacher.fullName, teacher.displayName, teacher.email, ...(teacher.languages || [])]
          .filter(Boolean)
          .some((value) =>
            String(value).toLowerCase().includes(query.toLowerCase()),
          ),
      )
      .slice(0, 5)
      .map((teacher) => ({ ...teacher, type: 'teacher' }));

    return {
      results: {
        schools: [],
        users: [],
        transactions: [],
        students: students.map((item) => ({ ...item, type: 'student' })),
        teachers: teacherResults,
        enrollments: enrollments.map((item) => ({ ...item, type: 'enrollment' })),
        payments: payments.map((item) => ({ ...item, type: 'payment' })),
        documents: documents.map((item) => ({ ...item, type: 'document' })),
      },
    };
  }
}
