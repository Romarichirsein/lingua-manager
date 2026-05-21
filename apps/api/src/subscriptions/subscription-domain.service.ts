import { Injectable, NotFoundException } from '@nestjs/common';
import {
  Prisma,
  SubscriptionStatus,
} from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import {
  isSuccessfulTransactionStatus,
  normalizeTransactionStatus,
} from '../common/transactions/transaction-status.util';

type PrismaTx = Prisma.TransactionClient | PrismaService;

type DomainHistoryInput = {
  action: string;
  actorId?: string | null;
  fromPlanId?: string | null;
  toPlanId?: string | null;
  fromStatus?: SubscriptionStatus | null;
  toStatus?: SubscriptionStatus | null;
  effectiveStart?: Date | null;
  effectiveEnd?: Date | null;
  details?: unknown;
};

type DomainPaymentInput = {
  schoolId: string;
  transactionId?: string | null;
  createdById?: string | null;
  amount: number;
  currency?: string | null;
  method: string;
  reference?: string | null;
  status?: string | null;
  dueDate?: Date | null;
  paidAt?: Date | null;
  notes?: string | null;
  invoiceUrl?: string | null;
  receiptUrl?: string | null;
};

type DomainMutationInput = {
  planId?: string | null;
  status?: SubscriptionStatus;
  startDate?: Date | null;
  endDate?: Date | null;
  trialEndsAt?: Date | null;
  graceEndDate?: Date | null;
  discountPercentage?: number;
  discountExpiry?: Date | null;
  autoRenew?: boolean;
  lastPaymentAt?: Date | null;
  lastPaymentRef?: string | null;
};

@Injectable()
export class SubscriptionDomainService {
  constructor(private readonly prisma: PrismaService) {}

  private buildSchoolPatch(data: DomainMutationInput) {
    const patch: Prisma.SchoolUpdateInput = {};

    if (data.planId !== undefined) patch.plan = data.planId ? { connect: { id: data.planId } } : { disconnect: true };
    if (data.status !== undefined) patch.subscriptionStatus = data.status;
    if (data.startDate !== undefined) patch.subscriptionStart = data.startDate;
    if (data.endDate !== undefined) patch.subscriptionEnd = data.endDate;
    if (data.trialEndsAt !== undefined) patch.trialEndsAt = data.trialEndsAt;
    if (data.graceEndDate !== undefined) patch.graceEndDate = data.graceEndDate;
    if (data.discountPercentage !== undefined) patch.discountPercentage = data.discountPercentage;
    if (data.discountExpiry !== undefined) patch.discountExpiry = data.discountExpiry;

    return patch;
  }

  private buildSubscriptionDataFromSchool(school: any): Prisma.SubscriptionUncheckedCreateInput {
    return {
      schoolId: school.id,
      planId: school.planId || null,
      status: school.subscriptionStatus,
      startDate: school.subscriptionStart || null,
      endDate: school.subscriptionEnd || null,
      trialEndsAt: school.trialEndsAt || null,
      graceEndDate: school.graceEndDate || null,
      discountPercentage: school.discountPercentage || 0,
      discountExpiry: school.discountExpiry || null,
      autoRenew: school.subscriptionStatus !== SubscriptionStatus.TRIAL,
      lastPaymentAt: null,
      lastPaymentRef: null,
    };
  }

  private buildDetailsPayload(details: unknown) {
    if (details == null) {
      return null;
    }
    return JSON.stringify(details);
  }

  private datesEqual(a?: Date | string | null, b?: Date | string | null) {
    if (!a && !b) return true;
    if (!a || !b) return false;
    return new Date(a).getTime() === new Date(b).getTime();
  }

  private buildSyncPatch(subscription: any, school: any): DomainMutationInput {
    const patch: DomainMutationInput = {};

    if ((subscription.planId || null) !== (school.planId || null)) {
      patch.planId = school.planId || null;
    }
    if ((subscription.status || null) !== (school.subscriptionStatus || null)) {
      patch.status = school.subscriptionStatus;
    }
    if (!this.datesEqual(subscription.startDate, school.subscriptionStart)) {
      patch.startDate = school.subscriptionStart || null;
    }
    if (!this.datesEqual(subscription.endDate, school.subscriptionEnd)) {
      patch.endDate = school.subscriptionEnd || null;
    }
    if (!this.datesEqual(subscription.trialEndsAt, school.trialEndsAt)) {
      patch.trialEndsAt = school.trialEndsAt || null;
    }
    if (!this.datesEqual(subscription.graceEndDate, school.graceEndDate)) {
      patch.graceEndDate = school.graceEndDate || null;
    }
    if ((subscription.discountPercentage || 0) !== (school.discountPercentage || 0)) {
      patch.discountPercentage = school.discountPercentage || 0;
    }
    if (!this.datesEqual(subscription.discountExpiry, school.discountExpiry)) {
      patch.discountExpiry = school.discountExpiry || null;
    }

    return patch;
  }

  private hasMutation(patch: DomainMutationInput) {
    return Object.keys(patch).length > 0;
  }

  private async createHistory(
    tx: PrismaTx,
    subscriptionId: string,
    schoolId: string,
    input: DomainHistoryInput,
  ) {
    await tx.subscriptionHistory.create({
      data: {
        subscriptionId,
        schoolId,
        actorId: input.actorId || null,
        action: input.action,
        fromPlanId: input.fromPlanId || null,
        toPlanId: input.toPlanId || null,
        fromStatus: input.fromStatus || null,
        toStatus: input.toStatus || null,
        effectiveStart: input.effectiveStart || null,
        effectiveEnd: input.effectiveEnd || null,
        details: this.buildDetailsPayload(input.details),
      },
    });
  }

  private async backfillPayments(tx: PrismaTx, subscription: any) {
    const successfulTransactions = await tx.paymentTransaction.findMany({
      where: {
        schoolId: subscription.schoolId,
        status: {
          in: ['SUCCESS', 'COMPLETED', 'PAID'],
        },
      },
      orderBy: { createdAt: 'asc' },
      select: {
        id: true,
        adminId: true,
        amount: true,
        currency: true,
        method: true,
        reference: true,
        status: true,
        notes: true,
        createdAt: true,
      },
    });

    const knownTransactionIds = new Set(
      (
        await tx.subscriptionPayment.findMany({
          where: { subscriptionId: subscription.id, transactionId: { not: null } },
          select: { transactionId: true },
        })
      )
        .map((item) => item.transactionId)
        .filter(Boolean),
    );

    for (const item of successfulTransactions) {
      if (item.id && knownTransactionIds.has(item.id)) {
        continue;
      }

      await tx.subscriptionPayment.create({
        data: {
          subscriptionId: subscription.id,
          schoolId: subscription.schoolId,
          transactionId: item.id,
          createdById: item.adminId || null,
          amount: item.amount,
          currency: item.currency || 'FCFA',
          method: item.method,
          reference: item.reference || null,
          status: normalizeTransactionStatus(item.status),
          paidAt: item.createdAt,
          notes: item.notes || null,
        },
      });
    }

    const latestPayment = await tx.subscriptionPayment.findFirst({
      where: {
        subscriptionId: subscription.id,
        status: {
          in: ['SUCCESS', 'COMPLETED', 'PAID'],
        },
      },
      orderBy: [{ paidAt: 'desc' }, { createdAt: 'desc' }],
    });

    const patch: Prisma.SubscriptionUncheckedUpdateInput = {};
    if (latestPayment?.paidAt && !this.datesEqual(subscription.lastPaymentAt, latestPayment.paidAt)) {
      patch.lastPaymentAt = latestPayment.paidAt;
    }
    if ((latestPayment?.reference || null) !== (subscription.lastPaymentRef || null)) {
      patch.lastPaymentRef = latestPayment?.reference || null;
    }

    if (Object.keys(patch).length > 0) {
      await tx.subscription.update({
        where: { id: subscription.id },
        data: patch,
      });
    }
  }

  async ensureSubscriptionForSchool(schoolId: string, tx: PrismaTx = this.prisma) {
    const school = await tx.school.findUnique({
      where: { id: schoolId },
      include: {
        subscription: true,
      },
    });

    if (!school || school.isDeleted) {
      throw new NotFoundException('Ecole introuvable.');
    }

    let subscription = school.subscription;

    if (!subscription) {
      subscription = await tx.subscription.create({
        data: this.buildSubscriptionDataFromSchool(school),
      });

      await this.createHistory(tx, subscription.id, school.id, {
        action: 'SNAPSHOT_IMPORTED',
        toPlanId: subscription.planId,
        toStatus: subscription.status,
        effectiveStart: subscription.startDate,
        effectiveEnd: subscription.endDate,
        details: { source: 'school_snapshot' },
      });
    } else {
      const patch = this.buildSyncPatch(subscription, school);
      if (this.hasMutation(patch)) {
        const updated = await tx.subscription.update({
          where: { id: subscription.id },
          data: patch,
        });
        await this.createHistory(tx, updated.id, school.id, {
          action: 'SNAPSHOT_SYNC',
          fromPlanId: subscription.planId,
          toPlanId: updated.planId,
          fromStatus: subscription.status,
          toStatus: updated.status,
          effectiveStart: updated.startDate,
          effectiveEnd: updated.endDate,
          details: patch,
        });
        subscription = updated;
      }
    }

    await this.backfillPayments(tx, subscription);

    return tx.subscription.findUnique({
      where: { id: subscription.id },
      include: {
        plan: true,
        payments: {
          orderBy: [{ paidAt: 'desc' }, { createdAt: 'desc' }],
        },
        history: {
          orderBy: { createdAt: 'desc' },
          take: 25,
        },
      },
    });
  }

  async ensureSubscriptionsForSchools(schoolIds: string[], tx: PrismaTx = this.prisma) {
    const uniqueIds = Array.from(new Set(schoolIds.filter(Boolean)));
    if (uniqueIds.length === 0) {
      return [];
    }

    const results: Array<any> = [];
    for (const schoolId of uniqueIds) {
      results.push(await this.ensureSubscriptionForSchool(schoolId, tx));
    }

    return results;
  }

  async mutateSubscriptionForSchool(
    schoolId: string,
    data: DomainMutationInput,
    history: DomainHistoryInput,
    tx?: PrismaTx,
  ) {
    const executor = tx || this.prisma;
    const subscription = await this.ensureSubscriptionForSchool(schoolId, executor);
    if (!subscription) {
      throw new NotFoundException('Abonnement introuvable.');
    }

    const updated = await executor.subscription.update({
      where: { id: subscription.id },
      data,
    });

    await executor.school.update({
      where: { id: schoolId },
      data: this.buildSchoolPatch(data),
    });

    await this.createHistory(executor, updated.id, schoolId, {
      ...history,
      fromPlanId: history.fromPlanId ?? subscription.planId,
      toPlanId: history.toPlanId ?? updated.planId,
      fromStatus: history.fromStatus ?? subscription.status,
      toStatus: history.toStatus ?? updated.status,
      effectiveStart: history.effectiveStart ?? updated.startDate,
      effectiveEnd: history.effectiveEnd ?? updated.endDate,
    });

    return executor.subscription.findUnique({
      where: { id: updated.id },
      include: {
        plan: true,
        payments: {
          orderBy: [{ paidAt: 'desc' }, { createdAt: 'desc' }],
        },
        history: {
          orderBy: { createdAt: 'desc' },
          take: 25,
        },
      },
    });
  }

  async recordPaymentForSchool(
    input: DomainPaymentInput,
    tx: PrismaTx = this.prisma,
  ) {
    const subscription = await this.ensureSubscriptionForSchool(input.schoolId, tx);
    if (!subscription) {
      throw new NotFoundException('Abonnement introuvable.');
    }

    const normalizedStatus = normalizeTransactionStatus(input.status || 'SUCCESS');
    const existing =
      (input.transactionId
        ? await tx.subscriptionPayment.findUnique({
            where: { transactionId: input.transactionId },
          })
        : null) ||
      (input.reference
        ? await tx.subscriptionPayment.findFirst({
            where: {
              subscriptionId: subscription.id,
              reference: input.reference,
              amount: input.amount,
            },
          })
        : null);

    const payload: Prisma.SubscriptionPaymentUncheckedCreateInput = {
      subscriptionId: subscription.id,
      schoolId: input.schoolId,
      transactionId: input.transactionId || null,
      createdById: input.createdById || null,
      amount: input.amount,
      currency: input.currency || 'FCFA',
      method: input.method,
      reference: input.reference || null,
      status: normalizedStatus,
      dueDate: input.dueDate || null,
      paidAt:
        input.paidAt ||
        (isSuccessfulTransactionStatus(normalizedStatus) ? new Date() : null),
      notes: input.notes || null,
      invoiceUrl: input.invoiceUrl || null,
      receiptUrl: input.receiptUrl || null,
    };

    const payment = existing
      ? await tx.subscriptionPayment.update({
          where: { id: existing.id },
          data: payload,
        })
      : await tx.subscriptionPayment.create({
          data: payload,
        });

    if (isSuccessfulTransactionStatus(payment.status)) {
      await tx.subscription.update({
        where: { id: subscription.id },
        data: {
          lastPaymentAt: payment.paidAt || payment.createdAt,
          lastPaymentRef: payment.reference || subscription.lastPaymentRef,
        },
      });
    }

    await this.createHistory(tx, subscription.id, input.schoolId, {
      action: 'PAYMENT_RECORDED',
      actorId: input.createdById || null,
      toPlanId: subscription.planId,
      toStatus: subscription.status,
      effectiveStart: subscription.startDate,
      effectiveEnd: subscription.endDate,
      details: {
        paymentId: payment.id,
        transactionId: payment.transactionId,
        amount: payment.amount,
        reference: payment.reference,
        status: payment.status,
        method: payment.method,
      },
    });

    return payment;
  }
}
