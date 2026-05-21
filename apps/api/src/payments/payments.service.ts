import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreatePaymentDto } from './dto/create-payment.dto';
import { UpdatePaymentDto } from './dto/update-payment.dto';
import { CancelPaymentDto } from './dto/cancel-payment.dto';
import { RefundPaymentDto } from './dto/refund-payment.dto';
import {
  PaymentReceiptRecord,
  PaymentReceiptsService,
} from './payment-receipts.service';
import { PaymentDocumentsService } from './payment-documents.service';
import { MailService } from '../common/mail/mail.service';

const PAYMENT_UPDATE_WINDOW_MS = 24 * 60 * 60 * 1000;

type AuditActor = {
  userId?: string;
  userEmail?: string;
  userRole?: string;
};

type PaymentWithRelations = any;

type PaymentStatsFilters = {
  startDate?: string;
  endDate?: string;
};

type PaymentListFilters = {
  studentId?: string;
  enrollmentId?: string;
  status?: string;
  method?: string;
  type?: string;
  search?: string;
  startDate?: string;
  endDate?: string;
  page?: number;
  limit?: number;
};

@Injectable()
export class PaymentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly paymentReceipts: PaymentReceiptsService,
    private readonly paymentDocuments: PaymentDocumentsService,
    private readonly mail: MailService,
  ) {}

  async create(
    createPaymentDto: CreatePaymentDto,
    schoolId: string,
    actor?: AuditActor,
  ) {
    const student = await this.prisma.student.findUnique({
      where: { id: createPaymentDto.studentId },
      select: {
        id: true,
        name: true,
        email: true,
        schoolId: true,
        school: {
          select: {
            name: true,
          },
        },
      },
    });

    if (!student || student.schoolId !== schoolId) {
      throw new ForbiddenException("L'etudiant n'appartient pas a votre ecole");
    }

    let enrollment: { id: string; balance: number; totalPaid: number; price: number } | null = null;
    if (createPaymentDto.enrollmentId) {
      enrollment = await this.assertEnrollmentOwnership(
        createPaymentDto.enrollmentId,
        schoolId,
        createPaymentDto.studentId,
      );

      if (
        (createPaymentDto.status || 'COMPLETED') === 'COMPLETED' &&
        createPaymentDto.amount > enrollment.balance
      ) {
        throw new BadRequestException(
          `Le montant depasse le solde restant (${Math.round(enrollment.balance).toLocaleString('fr-FR')} FCFA).`,
        );
      }
    }

    const payment = await this.prisma.$transaction(async (tx) => {
      const createdPayment = await tx.payment.create({
        data: {
          studentId: createPaymentDto.studentId,
          enrollmentId: createPaymentDto.enrollmentId,
          amount: createPaymentDto.amount,
          method: createPaymentDto.method || 'CASH',
          purpose: createPaymentDto.purpose,
          type: createPaymentDto.type || 'TUITION',
          reference: createPaymentDto.reference,
          status: createPaymentDto.status || 'COMPLETED',
          date: createPaymentDto.date ? new Date(createPaymentDto.date) : undefined,
          dueDate: createPaymentDto.dueDate ? new Date(createPaymentDto.dueDate) : undefined,
          notes: createPaymentDto.notes,
        },
        include: this.paymentInclude(),
      });

      if (createPaymentDto.enrollmentId && createdPayment.status === 'COMPLETED') {
        await this.applyEnrollmentDelta(
          tx,
          createPaymentDto.enrollmentId,
          createPaymentDto.amount,
        );
      }

      return createdPayment;
    });

    const receipt = await this.paymentReceipts.ensureForPayment(
      schoolId,
      {
        id: payment.id,
        createdAt: payment.createdAt,
        updatedAt: payment.updatedAt,
        status: payment.status,
      },
      student.school.name,
    );

    const storedReceipt = await this.paymentDocuments.ensureStoredReceipt(
      payment.id,
      schoolId,
    );

    if (createPaymentDto.sendReceipt && payment.student.email) {
      await this.mail.queuePaymentReceiptEmail({
        to: payment.student.email,
        studentName: payment.student.name,
        amount: payment.amount,
        method: payment.method,
        receiptNumber: storedReceipt.receipt.receiptNumber,
        downloadUrl: storedReceipt.storage.url,
        receiptBuffer: storedReceipt.buffer,
        receiptFilename: storedReceipt.filename,
      });
    }

    await this.logAudit('payment.created', schoolId, payment.id, actor, {
      paymentId: payment.id,
      receiptNumber: receipt.receiptNumber,
      amount: payment.amount,
      method: payment.method,
      purpose: payment.purpose,
      type: payment.type,
      reference: payment.reference,
      studentId: payment.student.id,
      enrollmentId: payment.enrollmentId,
      status: payment.status,
      sendReceipt: createPaymentDto.sendReceipt === true,
    });

    return this.serializePayment(
      this.withStoredReceipt(payment, storedReceipt.storage.url),
      receipt,
    );
  }

  async findAll(schoolId: string, filters?: PaymentListFilters) {
    const where: any = {
      student: { schoolId },
    };

    if (filters?.studentId) {
      where.studentId = filters.studentId;
    }
    if (filters?.enrollmentId) {
      where.enrollmentId = filters.enrollmentId;
    }
    if (filters?.status) {
      where.status = filters.status;
    }
    if (filters?.method) {
      where.method = filters.method;
    }
    if (filters?.type) {
      where.type = filters.type;
    }
    if (filters?.startDate || filters?.endDate) {
      where.date = {};
      if (filters.startDate) {
        where.date.gte = new Date(filters.startDate);
      }
      if (filters.endDate) {
        where.date.lte = new Date(filters.endDate);
      }
    }
    if (filters?.search) {
      where.OR = [
        { purpose: { contains: filters.search, mode: 'insensitive' } },
        { reference: { contains: filters.search, mode: 'insensitive' } },
        { notes: { contains: filters.search, mode: 'insensitive' } },
        {
          student: {
            name: { contains: filters.search, mode: 'insensitive' },
          },
        },
      ];
    }

    const limit = Math.min(200, Math.max(1, Number(filters?.limit) || 50));
    const page = Math.max(1, Number(filters?.page) || 1);

    const [payments, total] = await Promise.all([
      this.prisma.payment.findMany({
        where,
        include: this.paymentInclude(),
        orderBy: [{ date: 'desc' }, { createdAt: 'desc' }],
        ...(filters?.page || filters?.limit
          ? {
              skip: (page - 1) * limit,
              take: limit,
            }
          : {}),
      }),
      this.prisma.payment.count({ where }),
    ]);

    const receiptMap = await this.paymentReceipts.ensureForPayments(
      schoolId,
      payments.map((payment) => ({
        id: payment.id,
        createdAt: payment.createdAt,
        updatedAt: payment.updatedAt,
        status: payment.status,
      })),
    );

    const serialized = payments.map((payment) =>
      this.serializePayment(payment, receiptMap.get(payment.id) || null),
    );

    if (filters?.page || filters?.limit) {
      return {
        data: serialized,
        pagination: {
          page,
          limit,
          total,
          totalPages: Math.max(1, Math.ceil(total / limit)),
        },
      };
    }

    return serialized;
  }

  async findOne(paymentId: string, schoolId: string) {
    const payment = await this.getPaymentOrThrow(paymentId, schoolId);
    const receipt = await this.paymentReceipts.ensureForPayment(schoolId, {
      id: payment.id,
      createdAt: payment.createdAt,
      updatedAt: payment.updatedAt,
      status: payment.status,
    });

    return this.serializePayment(payment, receipt);
  }

  async findByStudent(studentId: string, schoolId: string) {
    const payments = await this.prisma.payment.findMany({
      where: {
        studentId,
        student: { schoolId },
      },
      include: this.paymentInclude(),
      orderBy: [{ date: 'desc' }, { createdAt: 'desc' }],
    });

    const receiptMap = await this.paymentReceipts.ensureForPayments(
      schoolId,
      payments.map((payment) => ({
        id: payment.id,
        createdAt: payment.createdAt,
        updatedAt: payment.updatedAt,
        status: payment.status,
      })),
    );

    return payments.map((payment) =>
      this.serializePayment(payment, receiptMap.get(payment.id) || null),
    );
  }

  async downloadReceipt(paymentId: string, schoolId: string) {
    return this.paymentDocuments.buildReceiptDownload(paymentId, schoolId);
  }

  async update(
    paymentId: string,
    dto: UpdatePaymentDto,
    schoolId: string,
    actor?: AuditActor,
  ) {
    const existingPayment = await this.getPaymentOrThrow(paymentId, schoolId);
    this.assertPaymentEditable(existingPayment);

    const nextAmount = dto.amount ?? existingPayment.amount;
    const nextDate = dto.date ? new Date(dto.date) : existingPayment.date;
    const nextDueDate = dto.dueDate
      ? new Date(dto.dueDate)
      : dto.dueDate === null
        ? null
        : existingPayment.dueDate;

    if (
      existingPayment.enrollmentId &&
      existingPayment.enrollment &&
      existingPayment.status === 'COMPLETED'
    ) {
      const maxAllowed = existingPayment.enrollment.balance + existingPayment.amount;
      if (nextAmount > maxAllowed) {
        throw new BadRequestException(
          `Le montant depasse le solde autorise (${Math.round(maxAllowed).toLocaleString('fr-FR')} FCFA).`,
        );
      }
    }

    const updatedPayment = await this.prisma.$transaction(async (tx) => {
      const payment = await tx.payment.update({
        where: { id: paymentId },
        data: {
          amount: nextAmount,
          method: dto.method ?? existingPayment.method,
          purpose: dto.purpose ?? existingPayment.purpose,
          type: dto.type ?? existingPayment.type,
          reference: dto.reference ?? existingPayment.reference,
          notes: dto.notes ?? existingPayment.notes,
          date: nextDate,
          dueDate: nextDueDate,
        },
        include: this.paymentInclude(),
      });

      if (existingPayment.enrollmentId && existingPayment.status === 'COMPLETED') {
        await this.applyEnrollmentDelta(
          tx,
          existingPayment.enrollmentId,
          nextAmount - existingPayment.amount,
        );
      }

      return payment;
    });

    const receipt = await this.paymentReceipts.reviseReceipt(schoolId, paymentId);
    const storedReceipt = await this.paymentDocuments.ensureStoredReceipt(
      paymentId,
      schoolId,
    );

    await this.logAudit('payment.updated', schoolId, paymentId, actor, {
      reason: dto.reason,
      details: dto.details || null,
      receiptNumber: receipt.receiptNumber,
      before: this.toAuditSnapshot(existingPayment),
      after: this.toAuditSnapshot(updatedPayment),
    });

    return this.serializePayment(
      this.withStoredReceipt(updatedPayment, storedReceipt.storage.url),
      receipt,
    );
  }

  async refund(
    paymentId: string,
    dto: RefundPaymentDto,
    schoolId: string,
    actor?: AuditActor,
  ) {
    const existingPayment = await this.getPaymentOrThrow(paymentId, schoolId);

    if (existingPayment.status === 'CANCELLED') {
      throw new BadRequestException('Un paiement annule ne peut pas etre rembourse.');
    }

    if (existingPayment.status === 'REFUNDED') {
      throw new BadRequestException('Ce paiement a deja ete rembourse.');
    }

    if (existingPayment.status !== 'COMPLETED') {
      throw new BadRequestException('Seuls les paiements completes peuvent etre rembourses.');
    }

    const refundAmount = Math.min(
      Math.max(dto.refundAmount ?? existingPayment.amount, 0),
      existingPayment.amount,
    );

    if (refundAmount <= 0) {
      throw new BadRequestException('Le montant de remboursement doit etre superieur a 0.');
    }

    const refundedPayment = await this.prisma.$transaction(async (tx) => {
      const payment = await tx.payment.update({
        where: { id: paymentId },
        data: {
          status: 'REFUNDED',
          refundedAt: new Date(),
          refundAmount,
          refundReason: dto.reason,
          notes: existingPayment.notes
            ? `${existingPayment.notes}\nRemboursement: ${dto.reason}`
            : `Remboursement: ${dto.reason}`,
        },
        include: this.paymentInclude(),
      });

      if (existingPayment.enrollmentId) {
        await this.applyEnrollmentDelta(tx, existingPayment.enrollmentId, -refundAmount);
      }

      return payment;
    });

    const receipt = await this.paymentReceipts.reviseReceipt(schoolId, paymentId);
    const storedReceipt = await this.paymentDocuments.ensureStoredReceipt(
      paymentId,
      schoolId,
    );

    await this.logAudit('payment.refunded', schoolId, paymentId, actor, {
      reason: dto.reason,
      details: dto.details || null,
      refundAmount,
      receiptNumber: receipt.receiptNumber,
      before: this.toAuditSnapshot(existingPayment),
      after: this.toAuditSnapshot(refundedPayment),
    });

    return this.serializePayment(
      this.withStoredReceipt(refundedPayment, storedReceipt.storage.url),
      receipt,
    );
  }

  async cancel(
    paymentId: string,
    dto: CancelPaymentDto,
    schoolId: string,
    actor?: AuditActor,
  ) {
    const existingPayment = await this.getPaymentOrThrow(paymentId, schoolId);
    this.assertPaymentEditable(existingPayment);

    const cancelledPayment = await this.prisma.$transaction(async (tx) => {
      const payment = await tx.payment.update({
        where: { id: paymentId },
        data: {
          status: 'CANCELLED',
          notes: existingPayment.notes
            ? `${existingPayment.notes}\nAnnulation: ${dto.reason}`
            : `Annulation: ${dto.reason}`,
        },
        include: this.paymentInclude(),
      });

      if (existingPayment.enrollmentId && existingPayment.status === 'COMPLETED') {
        await this.applyEnrollmentDelta(
          tx,
          existingPayment.enrollmentId,
          -existingPayment.amount,
        );
      }

      return payment;
    });

    const receipt = await this.paymentReceipts.markCancelled(schoolId, paymentId);
    const storedReceipt = await this.paymentDocuments.ensureStoredReceipt(
      paymentId,
      schoolId,
    );

    await this.logAudit('payment.deleted', schoolId, paymentId, actor, {
      reason: dto.reason,
      details: dto.details,
      receiptNumber: receipt.receiptNumber,
      before: this.toAuditSnapshot(existingPayment),
      after: this.toAuditSnapshot(cancelledPayment),
    });

    return this.serializePayment(
      this.withStoredReceipt(cancelledPayment, storedReceipt.storage.url),
      receipt,
    );
  }

  async getStats(schoolId: string, filters?: PaymentStatsFilters) {
    const now = new Date();
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
    const where: any = {
      student: { schoolId },
    };

    if (filters?.startDate || filters?.endDate) {
      where.date = {};
      if (filters.startDate) where.date.gte = new Date(filters.startDate);
      if (filters.endDate) where.date.lte = new Date(filters.endDate);
    }

    const completedWhere = {
      ...where,
      status: 'COMPLETED',
    };

    const [
      totalCount,
      totalRevenue,
      revenueMonth,
      totalStudents,
      activeStudents,
      pendingPayments,
      latestStudents,
      byMethod,
      byType,
      recentPayments,
    ] = await Promise.all([
      this.prisma.payment.count({ where }),
      this.prisma.payment.aggregate({
        where: completedWhere,
        _sum: { amount: true },
      }),
      this.prisma.payment.aggregate({
        where: {
          ...completedWhere,
          date: { gte: startOfMonth },
        },
        _sum: { amount: true },
      }),
      this.prisma.student.count({ where: { schoolId } }),
      this.prisma.student.count({ where: { schoolId, status: 'ACTIVE' } }),
      this.prisma.payment.count({
        where: { student: { schoolId }, status: 'PENDING' },
      }),
      this.prisma.student.findMany({
        where: { schoolId },
        orderBy: { createdAt: 'desc' },
        take: 5,
        select: {
          id: true,
          name: true,
          level: true,
          status: true,
          createdAt: true,
        },
      }),
      this.prisma.payment.groupBy({
        by: ['method'],
        where: completedWhere,
        _sum: { amount: true },
        _count: { _all: true },
      }),
      this.prisma.payment.groupBy({
        by: ['type'],
        where: completedWhere,
        _sum: { amount: true },
        _count: { _all: true },
      }),
      this.prisma.payment.findMany({
        where,
        take: 10,
        orderBy: [{ date: 'desc' }, { createdAt: 'desc' }],
        include: this.paymentInclude(),
      }),
    ]);

    const receiptMap = await this.paymentReceipts.ensureForPayments(
      schoolId,
      recentPayments.map((payment) => ({
        id: payment.id,
        createdAt: payment.createdAt,
        updatedAt: payment.updatedAt,
        status: payment.status,
      })),
    );

    const revenueHistory: Array<{ month: string; amount: number }> = [];
    for (let i = 5; i >= 0; i -= 1) {
      const start = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const end = new Date(now.getFullYear(), now.getMonth() - i + 1, 0, 23, 59, 59, 999);
      const aggregate = await this.prisma.payment.aggregate({
        where: {
          student: { schoolId },
          status: 'COMPLETED',
          date: { gte: start, lte: end },
        },
        _sum: { amount: true },
      });

      revenueHistory.push({
        month: start.toLocaleString('fr-FR', { month: 'short' }),
        amount: aggregate._sum.amount || 0,
      });
    }

    return {
      total: totalCount,
      totalAmount: totalRevenue._sum.amount || 0,
      byMethod: byMethod.map((item) => ({
        method: item.method,
        count: item._count._all,
        amount: item._sum.amount || 0,
      })),
      byType: byType.map((item) => ({
        type: item.type,
        count: item._count._all,
        amount: item._sum.amount || 0,
      })),
      recent: recentPayments.map((payment) =>
        this.serializePayment(payment, receiptMap.get(payment.id) || null),
      ),
      totalRevenue: totalRevenue._sum.amount || 0,
      revenueMonth: revenueMonth._sum.amount || 0,
      totalStudents,
      activeStudents,
      pendingPayments,
      latestStudents,
      revenueHistory,
    };
  }

  private async getPaymentOrThrow(paymentId: string, schoolId: string) {
    const payment = await this.prisma.payment.findFirst({
      where: {
        id: paymentId,
        student: { schoolId },
      },
      include: this.paymentInclude(),
    });

    if (!payment) {
      throw new NotFoundException('Paiement introuvable');
    }

    return payment;
  }

  private async assertEnrollmentOwnership(
    enrollmentId: string,
    schoolId: string,
    studentId: string,
  ) {
    const enrollment = await this.prisma.enrollment.findFirst({
      where: {
        id: enrollmentId,
        schoolId,
        studentId,
      },
      select: {
        id: true,
        balance: true,
        totalPaid: true,
        price: true,
      },
    });

    if (!enrollment) {
      throw new BadRequestException(
        "L'inscription selectionnee n'appartient pas a cet etudiant",
      );
    }

    return enrollment;
  }

  private async applyEnrollmentDelta(
    tx: any,
    enrollmentId: string,
    delta: number,
  ) {
    if (!delta) {
      return;
    }

    const enrollment = await tx.enrollment.findUnique({
      where: { id: enrollmentId },
      select: {
        id: true,
        price: true,
        totalPaid: true,
      },
    });

    if (!enrollment) {
      return;
    }

    const nextTotalPaid = Math.max(0, enrollment.totalPaid + delta);
    await tx.enrollment.update({
      where: { id: enrollmentId },
      data: {
        totalPaid: nextTotalPaid,
        balance: Math.max(0, enrollment.price - nextTotalPaid),
      },
    });
  }

  private assertPaymentEditable(payment: PaymentWithRelations) {
    if (['CANCELLED', 'REFUNDED'].includes(payment.status)) {
      throw new BadRequestException('Ce paiement ne peut plus etre modifie');
    }

    if (!this.isWithinUpdateWindow(payment.createdAt)) {
      throw new ForbiddenException(
        'Modification impossible: delai de 24h depasse',
      );
    }
  }

  private isWithinUpdateWindow(createdAt: Date) {
    return Date.now() - createdAt.getTime() <= PAYMENT_UPDATE_WINDOW_MS;
  }

  private serializePayment(
    payment: PaymentWithRelations,
    receipt: PaymentReceiptRecord | null,
  ) {
    const editableUntil = new Date(
      payment.createdAt.getTime() + PAYMENT_UPDATE_WINDOW_MS,
    ).toISOString();
    const canEdit =
      !['CANCELLED', 'REFUNDED'].includes(payment.status) &&
      this.isWithinUpdateWindow(payment.createdAt);

    return {
      id: payment.id,
      amount: payment.amount,
      date: payment.date,
      dueDate: payment.dueDate,
      method: payment.method,
      purpose: payment.purpose,
      type: payment.type,
      reference: payment.reference,
      status: payment.status,
      notes: payment.notes,
      receiptUrl: payment.receiptUrl || null,
      receiptGenerated: payment.receiptGenerated === true,
      refundedAt: payment.refundedAt || null,
      refundAmount: payment.refundAmount || null,
      refundReason: payment.refundReason || null,
      createdAt: payment.createdAt,
      updatedAt: payment.updatedAt,
      receiptNumber: receipt?.receiptNumber || payment.id,
      receiptVersion: receipt?.version || 1,
      baseReceiptNumber: receipt?.baseNumber || payment.id,
      downloadReceiptPath: `/payments/${payment.id}/receipt`,
      editableUntil,
      canEdit,
      canDelete: canEdit,
      canRefund: payment.status === 'COMPLETED',
      student: {
        id: payment.student.id,
        name: payment.student.name,
        email: payment.student.email,
      },
      enrollment: payment.enrollment
        ? {
            id: payment.enrollment.id,
            language: payment.enrollment.language,
            level: payment.enrollment.level,
            sessionName: payment.enrollment.session?.name || null,
            price: payment.enrollment.price,
            totalPaid: payment.enrollment.totalPaid,
            balance: payment.enrollment.balance,
          }
        : null,
    };
  }

  private withStoredReceipt(payment: PaymentWithRelations, receiptUrl: string) {
    return {
      ...payment,
      receiptUrl,
      receiptGenerated: true,
    };
  }

  private toAuditSnapshot(payment: PaymentWithRelations) {
    return {
      id: payment.id,
      amount: payment.amount,
      date: payment.date,
      dueDate: payment.dueDate,
      method: payment.method,
      purpose: payment.purpose,
      type: payment.type,
      reference: payment.reference,
      status: payment.status,
      notes: payment.notes,
      receiptUrl: payment.receiptUrl,
      refundedAt: payment.refundedAt,
      refundAmount: payment.refundAmount,
      refundReason: payment.refundReason,
      enrollmentId: payment.enrollmentId,
      studentId: payment.studentId,
    };
  }

  private paymentInclude() {
    return {
      student: {
        select: {
          id: true,
          name: true,
          email: true,
          school: {
            select: {
              id: true,
              name: true,
              address: true,
              city: true,
              country: true,
              phone: true,
              contactEmail: true,
            },
          },
        },
      },
      enrollment: {
        include: {
          session: {
            select: { name: true },
          },
          course: {
            select: {
              id: true,
              name: true,
              code: true,
            },
          },
        },
      },
    };
  }

  private async logAudit(
    action: string,
    schoolId: string,
    paymentId: string,
    actor: AuditActor | undefined,
    details: Record<string, unknown>,
  ) {
    await this.prisma.auditLog.create({
      data: {
        action,
        entityType: 'Payment',
        entityId: paymentId,
        schoolId,
        userId: actor?.userId || 'SYSTEM',
        userEmail: actor?.userEmail || 'system@linguamanager.local',
        userRole: actor?.userRole || null,
        details: JSON.stringify(details),
      },
    });
  }
}
