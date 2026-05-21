import {
  Injectable,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import {
  LEGACY_SUCCESS_TRANSACTION_STATUSES,
  normalizeTransactionStatus,
  isSuccessfulTransactionStatus,
} from '../common/transactions/transaction-status.util';

@Injectable()
export class TransactionsService {
  private readonly successStatuses = [...LEGACY_SUCCESS_TRANSACTION_STATUSES];

  constructor(private prisma: PrismaService) {}

  async findAll(query: {
    page?: number;
    limit?: number;
    schoolId?: string;
    status?: string;
    search?: string;
    dateStart?: string;
    dateEnd?: string;
  }) {
    const {
      page = 1,
      limit = 20,
      schoolId,
      status,
      search,
      dateStart,
      dateEnd,
    } = query;
    const skip = (page - 1) * limit;

    const where: any = {};

    if (schoolId) where.schoolId = schoolId;
    if (status) {
      const normalized = normalizeTransactionStatus(status);
      where.status =
        normalized === 'SUCCESS' ? { in: this.successStatuses } : normalized;
    }

    if (search) {
      where.OR = [
        { reference: { contains: search, mode: 'insensitive' } },
        { externalId: { contains: search, mode: 'insensitive' } },
        { school: { name: { contains: search, mode: 'insensitive' } } },
      ];
    }

    if (dateStart || dateEnd) {
      where.createdAt = {};
      if (dateStart) where.createdAt.gte = new Date(dateStart);
      if (dateEnd) where.createdAt.lte = new Date(dateEnd);
    }

    const [total, items] = await Promise.all([
      this.prisma.paymentTransaction.count({ where }),
      this.prisma.paymentTransaction.findMany({
        where,
        include: {
          school: {
            select: { id: true, name: true, logoUrl: true },
          },
          plan: {
            select: { id: true, name: true },
          },
          admin: {
            select: { id: true, name: true, email: true },
          },
        },
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
      }),
    ]);

    return {
      items: items.map((item) => ({
        ...item,
        status: normalizeTransactionStatus(item.status),
      })),
      meta: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  async findOne(id: string) {
    const transaction = await this.prisma.paymentTransaction.findUnique({
      where: { id },
      include: {
        school: true,
        plan: true,
        admin: true,
      },
    });

    if (!transaction) throw new NotFoundException('Transaction non trouvee');
    return {
      ...transaction,
      status: normalizeTransactionStatus(transaction.status),
    };
  }

  async createManual(data: {
    schoolId: string;
    planId: string;
    amount: number;
    method: string;
    reference: string;
    notes?: string;
    adminId: string;
  }) {
    return this.prisma.paymentTransaction.create({
      data: {
        schoolId: data.schoolId,
        planId: data.planId,
        amount: data.amount,
        method: data.method,
        reference: data.reference,
        notes: data.notes,
        status: 'SUCCESS',
        adminId: data.adminId,
      },
    });
  }

  async confirmTransaction(id: string, adminId: string) {
    const transaction = await this.prisma.paymentTransaction.findUnique({
      where: { id },
    });

    if (!transaction) throw new NotFoundException('Transaction non trouvee');
    if (isSuccessfulTransactionStatus(transaction.status)) {
      throw new BadRequestException('Transaction deja confirmee');
    }

    return this.prisma.paymentTransaction.update({
      where: { id },
      data: {
        status: 'SUCCESS',
        adminId,
      },
    });
  }

  async getStats() {
    const now = new Date();
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);

    const [totalRevenue, monthRevenue, pendingCount, failedCount] =
      await Promise.all([
        this.prisma.paymentTransaction.aggregate({
          where: { status: { in: this.successStatuses } },
          _sum: { amount: true },
        }),
        this.prisma.paymentTransaction.aggregate({
          where: {
            status: { in: this.successStatuses },
            createdAt: { gte: startOfMonth },
          },
          _sum: { amount: true },
        }),
        this.prisma.paymentTransaction.count({
          where: { status: 'PENDING' },
        }),
        this.prisma.paymentTransaction.count({
          where: { status: 'FAILED' },
        }),
      ]);

    return {
      totalRevenue: totalRevenue._sum.amount || 0,
      monthRevenue: monthRevenue._sum.amount || 0,
      monthlyRevenue: monthRevenue._sum.amount || 0,
      pendingTransactions: pendingCount,
      failedTransactions: failedCount,
    };
  }

  async getExportData(query: any) {
    const transactions = await this.prisma.paymentTransaction.findMany({
      where: query,
      include: { school: true, plan: true },
      orderBy: { createdAt: 'desc' },
    });

    const normalizedTransactions = transactions.map((transaction) => ({
      ...transaction,
      status: normalizeTransactionStatus(transaction.status),
    }));

    const totalTransactions = normalizedTransactions.length;
    const totalAmount = normalizedTransactions
      .filter((transaction) => transaction.status === 'SUCCESS')
      .reduce((sum, transaction) => sum + transaction.amount, 0);

    const successCount = normalizedTransactions.filter(
      (transaction) => transaction.status === 'SUCCESS',
    ).length;

    const successRate =
      totalTransactions > 0
        ? Math.round((successCount / totalTransactions) * 100)
        : 0;

    return {
      items: normalizedTransactions,
      footer: {
        totalTransactions,
        totalAmount,
        successRate: `${successRate}%`,
      },
    };
  }
}

