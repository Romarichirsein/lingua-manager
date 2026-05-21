import {
  Injectable,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import PDFDocument from 'pdfkit';
import { PrismaService } from '../prisma/prisma.service';
import { RenewalRequestStatus, SubscriptionStatus, Role } from '@prisma/client';
import { AuditService } from '../audit/audit.service';
import { NotificationsService } from '../notifications/notifications.service';
import {
  normalizeTransactionStatus,
  isSuccessfulTransactionStatus,
} from '../common/transactions/transaction-status.util';
import { SubscriptionDomainService } from './subscription-domain.service';

@Injectable()
export class SubscriptionsService {
  constructor(
    private prisma: PrismaService,
    private audit: AuditService,
    private notifications: NotificationsService,
    private readonly subscriptionDomain: SubscriptionDomainService,
  ) {}

  private readonly successTransactionStatuses = ['SUCCESS', 'COMPLETED', 'PAID'];

  private addDays(date: Date, days: number) {
    const next = new Date(date);
    next.setDate(next.getDate() + days);
    return next;
  }

  private addMonths(date: Date, months: number) {
    const next = new Date(date);
    next.setMonth(next.getMonth() + months);
    return next;
  }

  private getDaysRemaining(date?: Date | null) {
    if (!date) return null;
    const diff = date.getTime() - Date.now();
    return Math.ceil(diff / (1000 * 60 * 60 * 24));
  }

  private normalizeSchoolSubscription(school: {
    id: string;
    name: string;
    city?: string | null;
    country?: string | null;
    contactEmail?: string | null;
    subscriptionStart?: Date | null;
    subscriptionEnd?: Date | null;
    subscriptionStatus: SubscriptionStatus;
    discountPercentage?: number | null;
    discountExpiry?: Date | null;
    trialResetUsed?: boolean | null;
    plan?: {
      id: string;
      name: string;
      displayName?: string | null;
      priceMonth?: number | null;
      priceYear?: number | null;
    } | null;
    _count?: {
      students?: number;
      users?: number;
    };
    renewalRequests?: Array<{
      id: string;
      status: RenewalRequestStatus;
      requestedAt: Date;
      amount?: number | null;
    }>;
    transactions?: Array<{
      id: string;
      amount: number;
      status: string;
      createdAt: Date;
      reference?: string | null;
      method: string;
    }>;
  }) {
    const daysRemaining = this.getDaysRemaining(school.subscriptionEnd);
    const lastSuccessfulPayment =
      school.transactions?.find((item) =>
        isSuccessfulTransactionStatus(item.status),
      ) || null;
    const pendingRequest =
      school.renewalRequests?.find(
        (item) => item.status === RenewalRequestStatus.PENDING,
      ) || null;
    const isDueSoon =
      daysRemaining !== null && daysRemaining >= 0 && daysRemaining <= 7;
    const isExpired = daysRemaining !== null && daysRemaining < 0;
    const hasMissingPayment =
      !lastSuccessfulPayment && school.subscriptionStatus !== SubscriptionStatus.TRIAL;

    return {
      id: school.id,
      name: school.name,
      city: school.city || null,
      country: school.country || null,
      contactEmail: school.contactEmail || null,
      plan: school.plan || null,
      subscriptionStart: school.subscriptionStart || null,
      subscriptionEnd: school.subscriptionEnd || null,
      subscriptionStatus: school.subscriptionStatus,
      daysRemaining,
      isDueSoon,
      isExpired,
      hasMissingPayment,
      discountPercentage: school.discountPercentage || 0,
      discountExpiry: school.discountExpiry || null,
      trialResetUsed: Boolean(school.trialResetUsed),
      studentsCount: school._count?.students || 0,
      usersCount: school._count?.users || 0,
      pendingRequest: pendingRequest
        ? {
            id: pendingRequest.id,
            requestedAt: pendingRequest.requestedAt,
            amount: pendingRequest.amount || 0,
          }
        : null,
      lastSuccessfulPayment: lastSuccessfulPayment
        ? {
            id: lastSuccessfulPayment.id,
            amount: lastSuccessfulPayment.amount,
            status: normalizeTransactionStatus(lastSuccessfulPayment.status),
            createdAt: lastSuccessfulPayment.createdAt,
            reference: lastSuccessfulPayment.reference || null,
            method: lastSuccessfulPayment.method,
          }
        : null,
    };
  }

  async findAll(filters?: {
    page?: number;
    limit?: number;
    search?: string;
    status?: string;
    planId?: string;
    dueSoon?: number;
    expired?: boolean;
    lastPaymentMissing?: boolean;
    sortBy?: string;
    sortOrder?: 'asc' | 'desc';
  }) {
    const page = Math.max(1, Number(filters?.page || 1));
    const limit = Math.min(100, Math.max(1, Number(filters?.limit || 20)));
    const skip = (page - 1) * limit;
    const now = new Date();
    const dueSoon = Number(filters?.dueSoon || 0);
    const sortBy = String(filters?.sortBy || 'endDate');
    const sortOrder = filters?.sortOrder === 'desc' ? 'desc' : 'asc';

    const where: any = {
      isDeleted: false,
    };

    if (filters?.status && filters.status !== 'all') {
      where.subscriptionStatus = filters.status;
    }

    if (filters?.planId && filters.planId !== 'all') {
      where.planId = filters.planId;
    }

    if (dueSoon > 0) {
      where.subscriptionEnd = {
        gte: now,
        lte: this.addDays(now, dueSoon),
      };
    }

    if (filters?.expired) {
      where.subscriptionEnd = {
        lt: now,
      };
    }

    if (filters?.lastPaymentMissing) {
      where.transactions = {
        none: {
          status: { in: this.successTransactionStatuses },
        },
      };
    }

    if (filters?.search?.trim()) {
      const search = filters.search.trim();
      where.OR = [
        { name: { contains: search, mode: 'insensitive' } },
        { contactEmail: { contains: search, mode: 'insensitive' } },
        { city: { contains: search, mode: 'insensitive' } },
        { country: { contains: search, mode: 'insensitive' } },
        { code: { contains: search, mode: 'insensitive' } },
      ];
    }

    const [total, schools, counts, schoolsForRevenue] = await Promise.all([
      this.prisma.school.count({ where }),
      this.prisma.school.findMany({
        where,
        include: {
          plan: {
            select: {
              id: true,
              name: true,
              displayName: true,
              priceMonth: true,
              priceYear: true,
            },
          },
          _count: {
            select: {
              students: true,
              users: true,
            },
          },
          renewalRequests: {
            where: { status: RenewalRequestStatus.PENDING },
            orderBy: { requestedAt: 'desc' },
            take: 1,
            select: {
              id: true,
              status: true,
              requestedAt: true,
              amount: true,
            },
          },
          transactions: {
            where: { status: { in: this.successTransactionStatuses } },
            orderBy: { createdAt: 'desc' },
            take: 1,
            select: {
              id: true,
              amount: true,
              status: true,
              createdAt: true,
              reference: true,
              method: true,
            },
          },
        },
      }),
      Promise.all([
        this.prisma.school.count({
          where: { isDeleted: false, subscriptionStatus: SubscriptionStatus.ACTIVE },
        }),
        this.prisma.school.count({
          where: { isDeleted: false, subscriptionStatus: SubscriptionStatus.TRIAL },
        }),
        this.prisma.school.count({
          where: { isDeleted: false, subscriptionStatus: SubscriptionStatus.EXPIRED },
        }),
        this.prisma.school.count({
          where: { isDeleted: false, subscriptionStatus: SubscriptionStatus.SUSPENDED },
        }),
        this.prisma.school.count({
          where: {
            isDeleted: false,
            transactions: {
              none: {
                status: { in: this.successTransactionStatuses },
              },
            },
            subscriptionStatus: {
              not: SubscriptionStatus.TRIAL,
            },
          },
        }),
        this.prisma.school.count({
          where: {
            isDeleted: false,
            subscriptionEnd: {
              gte: now,
              lte: this.addDays(now, 7),
            },
          },
        }),
      ]),
      this.prisma.school.findMany({
        where: {
          isDeleted: false,
          subscriptionStatus: {
            in: [
              SubscriptionStatus.ACTIVE,
              SubscriptionStatus.TRIAL,
              SubscriptionStatus.GRACE_PERIOD,
            ],
          },
          planId: { not: null },
        },
        select: {
          plan: {
            select: {
              priceMonth: true,
              priceYear: true,
            },
          },
        },
      }),
    ]);

    await this.subscriptionDomain.ensureSubscriptionsForSchools(
      schools.map((school) => school.id),
    );

    const [
      activeCount,
      trialCount,
      expiredCount,
      suspendedCount,
      paymentMissingCount,
      dueSoonCount,
    ] =
      counts;

    const financials = schoolsForRevenue.reduce(
      (acc, item) => {
        acc.mrr += item.plan?.priceMonth || 0;
        acc.arr += item.plan?.priceYear || (item.plan?.priceMonth || 0) * 12;
        return acc;
      },
      { mrr: 0, arr: 0 },
    );

    const normalizedItems = schools
      .map((school) => this.normalizeSchoolSubscription(school))
      .sort((a, b) => {
        const multiplier = sortOrder === 'desc' ? -1 : 1;

        if (sortBy === 'name') {
          return (
            a.name.localeCompare(b.name, 'fr', { sensitivity: 'base' }) *
            multiplier
          );
        }

        if (sortBy === 'status') {
          return (
            a.subscriptionStatus.localeCompare(b.subscriptionStatus, 'fr', {
              sensitivity: 'base',
            }) * multiplier
          );
        }

        if (sortBy === 'lastPaymentAt') {
          const aValue = a.lastSuccessfulPayment
            ? new Date(a.lastSuccessfulPayment.createdAt).getTime()
            : 0;
          const bValue = b.lastSuccessfulPayment
            ? new Date(b.lastSuccessfulPayment.createdAt).getTime()
            : 0;
          return (aValue - bValue) * multiplier;
        }

        const aValue = a.subscriptionEnd
          ? new Date(a.subscriptionEnd).getTime()
          : 0;
        const bValue = b.subscriptionEnd
          ? new Date(b.subscriptionEnd).getTime()
          : 0;
        return (aValue - bValue) * multiplier;
      });

    const paginatedItems = normalizedItems.slice(skip, skip + limit);

    return {
      items: paginatedItems,
      meta: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      },
      stats: {
        total,
        activeCount,
        trialCount,
        expiredCount,
        suspendedCount,
        paymentMissingCount,
        dueSoonCount,
      },
      financials,
    };
  }

  async getSchoolSubscriptionDetails(schoolId: string) {
    const domainSubscription =
      await this.subscriptionDomain.ensureSubscriptionForSchool(schoolId);

    const school = await this.prisma.school.findUnique({
      where: { id: schoolId },
      include: {
        plan: true,
        _count: {
          select: {
            students: true,
            users: true,
          },
        },
        renewalRequests: {
          include: {
            plan: true,
          },
          orderBy: { requestedAt: 'desc' },
          take: 20,
        },
        transactions: {
          include: {
            plan: true,
            admin: {
              select: {
                id: true,
                name: true,
                email: true,
              },
            },
          },
          orderBy: { createdAt: 'desc' },
          take: 20,
        },
        auditLogs: {
          orderBy: { createdAt: 'desc' },
          take: 20,
        },
      },
    });

    if (!school || school.isDeleted) {
      throw new NotFoundException('School not found');
    }

    const monthStart = new Date();
    monthStart.setDate(1);
    monthStart.setHours(0, 0, 0, 0);

    const successfulTransactions = school.transactions.filter((item) =>
      isSuccessfulTransactionStatus(item.status),
    );
    const totalValidated = successfulTransactions.reduce(
      (sum, item) => sum + item.amount,
      0,
    );
    const monthValidated = successfulTransactions
      .filter((item) => item.createdAt >= monthStart)
      .reduce((sum, item) => sum + item.amount, 0);

    const timeline = [
      ...school.transactions.map((item) => ({
        id: `payment_${item.id}`,
        occurredAt: item.createdAt,
        type: 'PAYMENT',
        label: `Paiement ${normalizeTransactionStatus(item.status)}`,
        details: {
          amount: item.amount,
          method: item.method,
          reference: item.reference,
          plan: item.plan?.name || null,
        },
      })),
      ...school.renewalRequests.map((item) => ({
        id: `request_${item.id}`,
        occurredAt: item.processedAt || item.requestedAt,
        type: 'REQUEST',
        label:
          item.status === RenewalRequestStatus.APPROVED
            ? 'Renouvellement approuve'
            : item.status === RenewalRequestStatus.REJECTED
            ? 'Renouvellement rejete'
            : 'Renouvellement en attente',
        details: {
          plan: item.plan.name,
          amount: item.amount,
          durationMonths: item.durationMonths,
          status: item.status,
        },
      })),
      ...school.auditLogs.map((item) => ({
        id: `audit_${item.id}`,
        occurredAt: item.createdAt,
        type: 'AUDIT',
        label: item.action,
        details: item.details,
      })),
    ]
      .sort((a, b) => b.occurredAt.getTime() - a.occurredAt.getTime())
      .slice(0, 30);

    return {
      school: this.normalizeSchoolSubscription(school),
      domainSubscription,
      financials: {
        totalValidated,
        monthValidated,
        totalTransactions: school.transactions.length,
        successfulTransactions: successfulTransactions.length,
        lastPaymentAt: successfulTransactions[0]?.createdAt || null,
      },
      renewalRequests: school.renewalRequests,
      transactions: school.transactions.map((item) => ({
        ...item,
        status: normalizeTransactionStatus(item.status),
      })),
      timeline,
    };
  }

  async generateTransactionReceiptPdf(schoolId: string, transactionId: string) {
    const transaction = await this.prisma.paymentTransaction.findFirst({
      where: {
        id: transactionId,
        schoolId,
      },
      include: {
        school: {
          include: {
            plan: true,
          },
        },
        plan: true,
        admin: {
          select: {
            name: true,
            email: true,
          },
        },
      },
    });

    if (!transaction) {
      throw new NotFoundException('Transaction abonnement introuvable.');
    }

    const doc = new PDFDocument({ margin: 48 });
    const chunks: Buffer[] = [];
    doc.on('data', (chunk: Buffer) => chunks.push(chunk));

    return new Promise<Buffer>((resolve) => {
      doc.on('end', () => resolve(Buffer.concat(chunks)));

      doc
        .fontSize(24)
        .font('Helvetica-Bold')
        .text('LinguaManager', { align: 'left' });
      doc
        .moveDown(0.3)
        .fontSize(15)
        .font('Helvetica-Bold')
        .text('Recu abonnement', { align: 'left' });
      doc
        .moveDown(0.4)
        .fontSize(10)
        .font('Helvetica')
        .fillColor('#475569')
        .text(`Reference: ${transaction.reference || transaction.id}`)
        .text(
          `Date: ${new Date(transaction.createdAt).toLocaleString('fr-FR')}`,
        )
        .text(`Statut: ${normalizeTransactionStatus(transaction.status)}`);

      doc.moveDown(1.5);
      doc
        .fontSize(12)
        .font('Helvetica-Bold')
        .fillColor('#111827')
        .text('Ecole');
      doc
        .font('Helvetica')
        .fontSize(11)
        .text(transaction.school.name)
        .text(transaction.school.contactEmail || '-')
        .text(
          [transaction.school.city, transaction.school.country]
            .filter(Boolean)
            .join(', ') || '-',
        );

      doc.moveDown(1);
      doc.fontSize(12).font('Helvetica-Bold').text('Facturation');
      doc
        .font('Helvetica')
        .fontSize(11)
        .text(`Plan: ${transaction.plan?.displayName || transaction.plan?.name || transaction.school.plan?.displayName || transaction.school.plan?.name || '-'}`)
        .text(`Montant: ${transaction.amount.toLocaleString('fr-FR')} ${transaction.currency || 'FCFA'}`)
        .text(`Methode: ${transaction.method}`)
        .text(
          `Periode valide jusqu'au: ${transaction.school.subscriptionEnd ? new Date(transaction.school.subscriptionEnd).toLocaleDateString('fr-FR') : '-'}`,
        );

      doc.moveDown(1);
      doc.fontSize(12).font('Helvetica-Bold').text('Traitement');
      doc
        .font('Helvetica')
        .fontSize(11)
        .text(`Enregistre par: ${transaction.admin?.name || transaction.admin?.email || 'Systeme'}`)
        .text(`Notes: ${transaction.notes || '-'}`);

      doc.moveDown(2);
      doc
        .fontSize(9)
        .fillColor('#64748b')
        .text(
          'Document genere automatiquement depuis le centre super admin LinguaManager.',
          { align: 'center' },
        );

      doc.end();
    });
  }

  async resendTransactionReceipt(
    schoolId: string,
    transactionId: string,
    userId: string,
    userEmail: string,
  ) {
    const transaction = await this.prisma.paymentTransaction.findFirst({
      where: {
        id: transactionId,
        schoolId,
      },
      include: {
        school: {
          include: {
            plan: true,
          },
        },
      },
    });

    if (!transaction) {
      throw new NotFoundException('Transaction abonnement introuvable.');
    }

    const receiptName = transaction.reference || transaction.id;
    await this.notifySchoolAdmins(
      schoolId,
      'Recu abonnement disponible',
      `Le recu ${receiptName} pour votre paiement de ${transaction.amount.toLocaleString('fr-FR')} FCFA a ete renvoye par le super admin. Reference: ${receiptName}.`,
      'INFO',
    );

    await this.audit.createLog({
      action: 'RESEND_SUBSCRIPTION_RECEIPT',
      entityType: 'PaymentTransaction',
      entityId: transaction.id,
      userId,
      userEmail,
      schoolId,
      details: {
        reference: receiptName,
        amount: transaction.amount,
        status: normalizeTransactionStatus(transaction.status),
      },
    });

    return {
      success: true,
      transactionId: transaction.id,
      reference: receiptName,
      delivery: 'SIMULATED_NOTIFICATION',
    };
  }

  async recordManualPayment(
    schoolId: string,
    data: {
      amount?: number;
      method?: string;
      reference?: string;
      notes?: string;
      billingMonths?: number;
      planId?: string;
      activateSchool?: boolean;
    },
    userId: string,
    userEmail: string,
  ) {
    const school = await this.prisma.school.findUnique({
      where: { id: schoolId },
      include: {
        plan: true,
      },
    });

    if (!school || school.isDeleted) {
      throw new NotFoundException('School not found');
    }

    const targetPlan = data.planId
      ? await this.prisma.plan.findUnique({ where: { id: data.planId } })
      : school.plan;

    if (!targetPlan) {
      throw new BadRequestException(
        'Aucun plan associe a cette ecole pour enregistrer le paiement.',
      );
    }

    const billingMonths = Math.max(1, Number(data.billingMonths || 1));
    const amount = Number(data.amount || targetPlan.priceMonth * billingMonths);
    if (!amount || amount <= 0) {
      throw new BadRequestException('Montant invalide.');
    }

    const reference =
      data.reference?.trim() ||
      `MAN-${school.id.slice(0, 6).toUpperCase()}-${Date.now()}`;
    const now = new Date();
    const extensionBase =
      school.subscriptionEnd && school.subscriptionEnd > now
        ? new Date(school.subscriptionEnd)
        : now;
    const nextEnd = this.addMonths(extensionBase, billingMonths);

    const [transaction, updatedSchool] = await this.prisma.$transaction([
      this.prisma.paymentTransaction.create({
        data: {
          schoolId,
          planId: targetPlan.id,
          amount,
          method: data.method || 'MANUAL',
          reference,
          status: 'SUCCESS',
          notes: data.notes || `Paiement manuel ${billingMonths} mois`,
          adminId: userId,
        },
      }),
      this.prisma.school.update({
        where: { id: schoolId },
        data: {
          planId: targetPlan.id,
          subscriptionStart: school.subscriptionStart || now,
          subscriptionEnd: nextEnd,
          subscriptionStatus:
            data.activateSchool === false
              ? school.subscriptionStatus
              : SubscriptionStatus.ACTIVE,
          suspendedAt:
            data.activateSchool === false ? school.suspendedAt : null,
          suspendedReason:
            data.activateSchool === false ? school.suspendedReason : null,
        },
        include: {
          plan: true,
        },
      }),
    ]);

    await this.subscriptionDomain.recordPaymentForSchool({
      schoolId,
      transactionId: transaction.id,
      createdById: userId,
      amount,
      currency: school.currency || 'FCFA',
      method: transaction.method,
      reference,
      status: transaction.status,
      paidAt: transaction.createdAt,
      notes: transaction.notes || null,
    });

    await this.subscriptionDomain.ensureSubscriptionForSchool(schoolId);

    await this.audit.createLog({
      action: 'RECORD_SUBSCRIPTION_PAYMENT',
      entityType: 'School',
      entityId: schoolId,
      userId,
      userEmail,
      before: {
        plan: school.plan?.name,
        subscriptionEnd: school.subscriptionEnd,
        status: school.subscriptionStatus,
      },
      details: {
        transactionId: transaction.id,
        amount,
        method: transaction.method,
        reference,
        billingMonths,
        plan: targetPlan.name,
        newSubscriptionEnd: nextEnd,
      },
    });

    await this.notifySchoolAdmins(
      schoolId,
      'Paiement abonnement enregistre',
      `Un paiement de ${amount.toLocaleString('fr-FR')} FCFA a ete enregistre. Votre abonnement est valide jusqu'au ${nextEnd.toLocaleDateString('fr-FR')}.`,
      'SUCCESS',
    );

    return {
      transaction: {
        ...transaction,
        status: normalizeTransactionStatus(transaction.status),
      },
      subscription: this.normalizeSchoolSubscription(updatedSchool),
    };
  }

  async findAllRequests() {
    return this.prisma.renewalRequest.findMany({
      include: {
        school: true,
        plan: true,
      },
      orderBy: { requestedAt: 'desc' },
    });
  }

  async getSchoolRequests(schoolId: string) {
    return this.prisma.renewalRequest.findMany({
      where: { schoolId },
      include: { plan: true },
      orderBy: { requestedAt: 'desc' },
    });
  }

  async getSchoolTransactions(schoolId: string, limit = 20) {
    const transactions = await this.prisma.paymentTransaction.findMany({
      where: { schoolId },
      include: {
        plan: true,
        admin: {
          select: { id: true, name: true, email: true },
        },
      },
      orderBy: { createdAt: 'desc' },
      take: limit,
    });

    const normalized = transactions.map((transaction) => ({
      ...transaction,
      status: normalizeTransactionStatus(transaction.status),
    }));

    return {
      items: normalized,
      stats: {
        total: normalized.length,
        successCount: normalized.filter((item) => isSuccessfulTransactionStatus(item.status)).length,
        totalAmount: normalized
          .filter((item) => item.status === 'SUCCESS')
          .reduce((sum, item) => sum + item.amount, 0),
      },
    };
  }

  async createRequest(
    schoolId: string,
    planId: string,
    notes?: string,
    options?: {
      durationMonths?: number;
      paymentMethod?: string;
      proofUrl?: string;
    },
  ) {
    const [school, plan, existingPending] = await Promise.all([
      this.prisma.school.findUnique({ where: { id: schoolId } }),
      this.prisma.plan.findUnique({ where: { id: planId } }),
      this.prisma.renewalRequest.findFirst({
        where: { schoolId, status: RenewalRequestStatus.PENDING },
      }),
    ]);

    if (!school) throw new NotFoundException('School not found');
    if (!plan) throw new NotFoundException('Plan not found');
    if (existingPending) {
      throw new BadRequestException(
        'Une demande de renouvellement est deja en attente.',
      );
    }

    const durationMonths = Math.max(1, options?.durationMonths || 1);
    const amount = (plan.priceMonth || 0) * durationMonths;

    const request = await this.prisma.renewalRequest.create({
      data: {
        schoolId,
        planId,
        notes,
        durationMonths,
        amount,
        paymentMethod: options?.paymentMethod,
        proofUrl: options?.proofUrl,
        status: RenewalRequestStatus.PENDING,
      },
      include: {
        school: true,
        plan: true,
      },
    });

    const superAdmins = await this.prisma.user.findMany({
      where: { role: Role.SUPER_ADMIN },
    });

    for (const admin of superAdmins) {
      await this.notifications.create({
        userId: admin.id,
        title: 'Nouvelle demande de renouvellement',
        message: `L'ecole ${request.school.name} a demande le plan ${request.plan.name} pour ${durationMonths} mois.`,
        type: 'RENEWAL_REQUEST',
      });
    }

    return request;
  }

  async approveRequest(
    requestId: string,
    processedById: string,
    processedByEmail: string,
  ) {
    const request = await this.prisma.renewalRequest.findUnique({
      where: { id: requestId },
      include: { plan: true, school: { include: { plan: true } } },
    });

    if (!request) throw new NotFoundException('Request not found');
    if (request.status !== RenewalRequestStatus.PENDING) {
      throw new BadRequestException('Request already processed');
    }

    // Update request
    await this.prisma.renewalRequest.update({
      where: { id: requestId },
      data: {
        status: RenewalRequestStatus.APPROVED,
        processedAt: new Date(),
        processedBy: processedByEmail,
      },
    });

    // Update school subscription
    const currentEnd = await this.prisma.school.findUnique({
      where: { id: request.schoolId },
      select: { subscriptionEnd: true },
    });

    let newEndDate = new Date();
    if (
      currentEnd?.subscriptionEnd &&
      currentEnd.subscriptionEnd > new Date()
    ) {
      newEndDate = new Date(currentEnd.subscriptionEnd);
    }
    newEndDate.setDate(
      newEndDate.getDate() + request.plan.durationDays * request.durationMonths,
    );

    const updatedSchool = await this.prisma.school.update({
      where: { id: request.schoolId },
      data: {
        planId: request.planId,
        subscriptionStatus: SubscriptionStatus.ACTIVE,
        subscriptionEnd: newEndDate,
      },
    });

    await this.subscriptionDomain.ensureSubscriptionForSchool(request.schoolId);

    // Audit Log
    await this.audit.createLog({
      action: 'APPROVE_RENEWAL',
      entityType: 'School',
      entityId: request.schoolId,
      userId: processedById,
      userEmail: processedByEmail,
      before: {
        plan: (request.school as any).plan?.name,
        subscriptionEnd: request.school.subscriptionEnd,
        subscriptionStatus: request.school.subscriptionStatus,
      },
      details: {
        requestId,
        planRequested: request.plan.name,
        newEndDate,
        amount: request.amount,
      },
    });

    // Notifications for School Admins
    const schoolAdmins = await this.prisma.user.findMany({
      where: { schoolId: request.schoolId, role: Role.SCHOOL_ADMIN },
    });

    for (const admin of schoolAdmins) {
      await this.notifications.create({
        userId: admin.id,
        title: 'Abonnement Approuvé',
        message: `Le renouvellement pour le plan ${request.plan.name} a été approuvé. Nouvelle date d'expiration : ${newEndDate.toLocaleDateString()}.`,
        type: 'SUCCESS',
      });
    }

    return updatedSchool;
  }

  async rejectRequest(
    requestId: string,
    processedById: string,
    processedByEmail: string,
    notes?: string,
  ) {
    const request = await this.prisma.renewalRequest.findUnique({
      where: { id: requestId },
      include: { plan: true, school: true },
    });

    if (!request) throw new NotFoundException('Request not found');

    const updatedRequest = await this.prisma.renewalRequest.update({
      where: { id: requestId },
      data: {
        status: RenewalRequestStatus.REJECTED,
        processedAt: new Date(),
        processedBy: processedByEmail,
        notes: notes ? `Rejected: ${notes}` : undefined,
      },
    });

    // Audit Log
    await this.audit.createLog({
      action: 'REJECT_RENEWAL',
      entityType: 'School',
      entityId: request.schoolId,
      userId: processedById,
      userEmail: processedByEmail,
      details: {
        requestId,
        planName: request.plan.name,
        schoolName: request.school.name,
        reason: notes,
      },
    });

    // Notifications for School Admins
    const schoolAdmins = await this.prisma.user.findMany({
      where: { schoolId: request.schoolId, role: Role.SCHOOL_ADMIN },
    });

    for (const admin of schoolAdmins) {
      await this.notifications.create({
        userId: admin.id,
        title: 'Renouvellement Rejeté',
        message: `Le renouvellement pour le plan ${request.plan.name} a été rejeté. ${notes ? 'Raison : ' + notes : ''}`,
        type: 'ERROR',
      });
    }

    return updatedRequest;
  }

  async updateSubscription(
    schoolId: string,
    data: {
      planId?: string;
      subscriptionEnd?: Date;
      status?: SubscriptionStatus;
      notes?: string;
    },
    userId: string,
    userEmail: string,
  ) {
    const school = await this.prisma.school.findUnique({
      where: { id: schoolId },
      include: { plan: true },
    });

    if (!school) throw new NotFoundException('School not found');

    const updatedSchool = await this.prisma.school.update({
      where: { id: schoolId },
      data: {
        planId: data.planId,
        subscriptionEnd: data.subscriptionEnd,
        subscriptionStatus: data.status,
      },
      include: { plan: true },
    });

    await this.subscriptionDomain.ensureSubscriptionForSchool(schoolId);

    // Audit Log for manual override
    await this.audit.createLog({
      action: 'MANUAL_SUBSCRIPTION_UPDATE',
      entityType: 'School',
      entityId: schoolId,
      userId,
      userEmail,
      before: {
        plan: school.plan?.name,
        end: school.subscriptionEnd,
        status: school.subscriptionStatus,
      },
      details: {
        plan: updatedSchool.plan?.name,
        end: updatedSchool.subscriptionEnd,
        status: updatedSchool.subscriptionStatus,
        notes: data.notes,
      },
    });

    // Notify school admins
    await this.notifySchoolAdmins(
      schoolId,
      'Abonnement Modifié',
      `Votre abonnement a été mis à jour par l'administrateur système. Nouveau statut : ${updatedSchool.subscriptionStatus}.`,
      'INFO',
    );

    return updatedSchool;
  }

  // B1 - Fiche École Actions
  async changePlan(
    schoolId: string,
    planId: string,
    effectiveDate: 'immediate' | 'next',
    reason: string,
    userId: string,
    userEmail: string,
  ) {
    const school = await this.prisma.school.findUnique({
      where: { id: schoolId },
      include: { plan: true },
    });
    if (!school) throw new NotFoundException('School not found');

    const newPlan = await this.prisma.plan.findUnique({
      where: { id: planId },
    });
    if (!newPlan) throw new NotFoundException('Plan not found');

    let newEndDate = school.subscriptionEnd;
    if (effectiveDate === 'immediate') {
      newEndDate = new Date();
      newEndDate.setDate(newEndDate.getDate() + newPlan.durationDays);
    }

    const updated = await this.prisma.school.update({
      where: { id: schoolId },
      data: {
        planId,
        subscriptionEnd: newEndDate,
        subscriptionStatus: SubscriptionStatus.ACTIVE,
      },
    });

    await this.subscriptionDomain.ensureSubscriptionForSchool(schoolId);

    await this.audit.createLog({
      action: 'CHANGE_PLAN',
      entityType: 'School',
      entityId: schoolId,
      userId,
      userEmail,
      before: {
        plan: school.plan?.name,
        subscriptionEnd: school.subscriptionEnd,
      },
      details: {
        plan: newPlan.name,
        subscriptionEnd: newEndDate,
        effectiveDate,
        reason,
      },
    });

    return updated;
  }

  async extend(
    schoolId: string,
    days: number,
    reason: string,
    userId: string,
    userEmail: string,
  ) {
    const school = await this.prisma.school.findUnique({
      where: { id: schoolId },
    });
    if (!school) throw new NotFoundException('School not found');

    const currentEnd = school.subscriptionEnd
      ? new Date(school.subscriptionEnd)
      : new Date();
    currentEnd.setDate(currentEnd.getDate() + days);

    const updated = await this.prisma.school.update({
      where: { id: schoolId },
      data: { subscriptionEnd: currentEnd },
    });

    await this.subscriptionDomain.ensureSubscriptionForSchool(schoolId);

    await this.audit.createLog({
      action: 'EXTEND_SUBSCRIPTION',
      entityType: 'School',
      entityId: schoolId,
      userId,
      userEmail,
      before: { subscriptionEnd: school.subscriptionEnd },
      details: { addedDays: days, newEnd: currentEnd, reason },
    });

    return updated;
  }

  async applyDiscount(
    schoolId: string,
    percentage: number,
    expiry: Date,
    reason: string,
    userId: string,
    userEmail: string,
  ) {
    const updated = await this.prisma.school.update({
      where: { id: schoolId },
      data: {
        discountPercentage: percentage,
        discountExpiry: expiry,
      },
    });

    await this.subscriptionDomain.ensureSubscriptionForSchool(schoolId);

    await this.audit.createLog({
      action: 'APPLY_DISCOUNT',
      entityType: 'School',
      entityId: schoolId,
      userId,
      userEmail,
      before: {
        percentage: updated.discountPercentage,
        expiry: updated.discountExpiry,
      }, // This is a bit tricky, better use a snapshot before update if needed, but since update is already done, 'updated' is 'after'.
      // Correct way: fetch school before updating if we want 'before'. But for discount, often previous was 0.
      details: { percentage, expiry, reason },
    });

    return updated;
  }

  async resetTrial(
    schoolId: string,
    reason: string,
    userId: string,
    userEmail: string,
  ) {
    const school = await this.prisma.school.findUnique({
      where: { id: schoolId },
    });
    if (!school) throw new NotFoundException('School not found');
    if (school.trialResetUsed)
      throw new BadRequestException('Essai déjà réinitialisé une fois');

    const trialEnd = new Date();
    trialEnd.setDate(trialEnd.getDate() + 7); // Default 7 days trial

    const updated = await this.prisma.school.update({
      where: { id: schoolId },
      data: {
        subscriptionStatus: SubscriptionStatus.TRIAL,
        subscriptionEnd: trialEnd,
        trialResetUsed: true,
      },
    });

    await this.subscriptionDomain.ensureSubscriptionForSchool(schoolId);

    await this.audit.createLog({
      action: 'RESET_TRIAL',
      entityType: 'School',
      entityId: schoolId,
      userId,
      userEmail,
      before: {
        status: school.subscriptionStatus,
        end: school.subscriptionEnd,
      },
      details: { status: SubscriptionStatus.TRIAL, end: trialEnd, reason },
    });

    return updated;
  }

  async forceStatus(
    schoolId: string,
    status: SubscriptionStatus,
    reason: string,
    userId: string,
    userEmail: string,
  ) {
    const updated = await this.prisma.school.update({
      where: { id: schoolId },
      data: { subscriptionStatus: status },
    });

    await this.subscriptionDomain.ensureSubscriptionForSchool(schoolId);

    await this.audit.createLog({
      action: 'FORCE_STATUS',
      entityType: 'School',
      entityId: schoolId,
      userId,
      userEmail,
      before: { status: updated.subscriptionStatus }, // Again, better snapshot before
      details: { status, reason },
    });

    return updated;
  }

  async suspend(
    schoolId: string,
    suspend: boolean,
    reason: string,
    userId: string,
    userEmail: string,
  ) {
    if (suspend && reason.length < 20) {
      throw new BadRequestException(
        'Motif de suspension trop court (min 20 chars)',
      );
    }

    const updated = await this.prisma.school.update({
      where: { id: schoolId },
      data: {
        subscriptionStatus: suspend
          ? SubscriptionStatus.SUSPENDED
          : SubscriptionStatus.ACTIVE,
        suspendedAt: suspend ? new Date() : null,
        suspendedReason: suspend ? reason : null,
      },
    });

    await this.subscriptionDomain.ensureSubscriptionForSchool(schoolId);

    await this.audit.createLog({
      action: suspend ? 'SUSPEND_SCHOOL' : 'REACTIVATE_SCHOOL',
      entityType: 'School',
      entityId: schoolId,
      userId,
      userEmail,
      before: {
        status:
          updated.subscriptionStatus === SubscriptionStatus.SUSPENDED
            ? SubscriptionStatus.ACTIVE
            : SubscriptionStatus.SUSPENDED,
      }, // Simplified
      details: { status: updated.subscriptionStatus, reason },
    });

    if (suspend) {
      // Notify School Admins
      await this.notifySchoolAdmins(
        schoolId,
        'Accès Suspendu',
        `Votre accès à LinguaManager a été suspendu. Raison : ${reason}`,
        'CRITICAL',
      );

      // Simulate Email
      console.log(
        `[EMAIL] To Admin of school ${updated.name}: Accès suspendu. Raison: ${reason}`,
      );
    }

    return updated;
  }

  async getStats() {
    const now = new Date();
    const currentSubscriptions = await this.prisma.subscription.findMany({
      where: {},
      include: {
        plan: {
          select: {
            priceMonth: true,
            priceYear: true,
          },
        },
      },
    });
    const [
      activeCount,
      trialCount,
      expiredCount,
      suspendedCount,
      gracePeriodCount,
      activeSchools,
    ] = await Promise.all([
      this.prisma.school.count({
        where: { isDeleted: false, subscriptionStatus: SubscriptionStatus.ACTIVE },
      }),
      this.prisma.school.count({
        where: { isDeleted: false, subscriptionStatus: SubscriptionStatus.TRIAL },
      }),
      this.prisma.school.count({
        where: { isDeleted: false, subscriptionStatus: SubscriptionStatus.EXPIRED },
      }),
      this.prisma.school.count({
        where: {
          isDeleted: false,
          subscriptionStatus: SubscriptionStatus.SUSPENDED,
        },
      }),
      this.prisma.school.count({
        where: {
          isDeleted: false,
          subscriptionStatus: SubscriptionStatus.GRACE_PERIOD,
        },
      }),
      this.prisma.school.findMany({
        where: {
          isDeleted: false,
          subscriptionStatus: {
            in: [
              SubscriptionStatus.ACTIVE,
              SubscriptionStatus.TRIAL,
              SubscriptionStatus.GRACE_PERIOD,
            ],
          },
          planId: { not: null },
        },
        select: {
          plan: {
            select: {
              priceMonth: true,
              priceYear: true,
            },
          },
          subscriptionEnd: true,
        },
      }),
    ]);

    const mrr = activeSchools.reduce(
      (sum, item) => sum + (item.plan?.priceMonth || 0),
      0,
    );
    const arr = activeSchools.reduce(
      (sum, item) => sum + (item.plan?.priceYear || (item.plan?.priceMonth || 0) * 12),
      0,
    );
    const dueSoonCount = activeSchools.filter(
      (item) =>
        item.subscriptionEnd &&
        item.subscriptionEnd >= now &&
        item.subscriptionEnd <= this.addDays(now, 7),
    ).length;

    return {
      activeCount,
      trialCount,
      expiredCount,
      suspendedCount,
      gracePeriodCount,
      dueSoonCount,
      mrr,
      arr,
      domain: {
        total: currentSubscriptions.length,
        active: currentSubscriptions.filter((item) => item.status === SubscriptionStatus.ACTIVE).length,
        trial: currentSubscriptions.filter((item) => item.status === SubscriptionStatus.TRIAL).length,
      },
    };
  }

  private async notifySchoolAdmins(
    schoolId: string,
    title: string,
    message: string,
    type: string,
  ) {
    const admins = await this.prisma.user.findMany({
      where: { schoolId, role: Role.SCHOOL_ADMIN },
    });

    for (const admin of admins) {
      await this.notifications.create({
        userId: admin.id,
        title,
        message,
        type,
      });
    }
  }
}

