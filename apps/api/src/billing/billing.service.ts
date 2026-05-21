import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Role, SubscriptionStatus } from '@prisma/client';
import { createHmac, timingSafeEqual } from 'crypto';
import { PrismaService } from '../prisma/prisma.service';
import { NotificationsService } from '../notifications/notifications.service';
import { CheckoutDto } from './dto/checkout.dto';
import { SubscriptionDomainService } from '../subscriptions/subscription-domain.service';

@Injectable()
export class BillingService {
  private readonly logger = new Logger(BillingService.name);

  constructor(
    private prisma: PrismaService,
    private configService: ConfigService,
    private notificationsService: NotificationsService,
    private readonly subscriptionDomain: SubscriptionDomainService,
  ) {}

  private generateReference() {
    const year = new Date().getFullYear();
    const stamp = Date.now().toString().slice(-8);
    const random = Math.floor(Math.random() * 10000)
      .toString()
      .padStart(4, '0');
    return `SUB-${year}-${stamp}${random}`;
  }

  async checkout(user: any, dto: CheckoutDto) {
    const schoolId = user?.schoolId;
    if (!schoolId) {
      throw new ForbiddenException('Un compte école est requis.');
    }

    const [school, plan] = await Promise.all([
      this.prisma.school.findUnique({ where: { id: schoolId } }),
      this.prisma.plan.findUnique({ where: { id: dto.planId } }),
    ]);

    if (!school || school.isDeleted) {
      throw new NotFoundException('Ecole introuvable.');
    }
    if (!plan || !plan.isActive) {
      throw new BadRequestException('Plan invalide ou inactif.');
    }

    const durationMonths = dto.durationMonths || 1;
    const amount = plan.priceMonth * durationMonths;
    const provider = dto.provider.toLowerCase();
    const reference = this.generateReference();

    const tx = await this.prisma.paymentTransaction.create({
      data: {
        schoolId,
        planId: plan.id,
        amount,
        currency: school.currency || 'FCFA',
        method: provider === 'mtn' ? 'MTN_MOMO' : 'ORANGE_MONEY',
        reference,
        status: 'PENDING',
        notes: JSON.stringify({
          phone: dto.phone,
          durationMonths,
          provider,
        }),
      },
    });

    return {
      transactionId: tx.id,
      reference: tx.reference,
      amount: tx.amount,
      currency: tx.currency,
      provider,
      status: tx.status,
      checkout: {
        phone: dto.phone,
        description: `Abonnement ${plan.name} (${durationMonths} mois)`,
      },
    };
  }

  private resolveWebhookSecret(provider: 'mtn' | 'orange') {
    const upper = provider.toUpperCase();
    return (
      this.configService.get<string>(`BILLING_WEBHOOK_SECRET_${upper}`) ||
      this.configService.get<string>(`${upper}_WEBHOOK_SECRET`) ||
      this.configService.get<string>('PAYMENT_WEBHOOK_SECRET')
    );
  }

  private isValidSignature(
    payload: any,
    receivedSignature: string | undefined,
    secret: string,
  ) {
    if (!receivedSignature) return false;
    const digest = createHmac('sha256', secret)
      .update(JSON.stringify(payload))
      .digest('hex');
    const expected = Buffer.from(digest);
    const received = Buffer.from(receivedSignature);
    if (expected.length !== received.length) return false;
    return timingSafeEqual(expected, received);
  }

  private mapProviderStatus(rawStatus?: string) {
    const status = (rawStatus || '').toLowerCase();
    if (
      status.includes('success') ||
      status.includes('paid') ||
      status.includes('completed')
    ) {
      return 'SUCCESS';
    }
    if (status.includes('pending') || status.includes('wait')) {
      return 'PENDING';
    }
    if (status.includes('cancel')) {
      return 'CANCELLED';
    }
    return 'FAILED';
  }

  private async activateSchoolSubscription(transactionId: string) {
    const tx = await this.prisma.paymentTransaction.findUnique({
      where: { id: transactionId },
      include: { school: true, plan: true },
    });
    if (!tx) return;
    if (!tx.planId || !tx.plan) return;

    let durationMonths = 1;
    try {
      const meta = tx.notes ? JSON.parse(tx.notes) : {};
      durationMonths = Number(meta?.durationMonths || 1);
    } catch {
      durationMonths = 1;
    }

    const now = new Date();
    const baseStart =
      tx.school.subscriptionEnd && tx.school.subscriptionEnd > now
        ? new Date(tx.school.subscriptionEnd)
        : now;
    const endDate = new Date(baseStart);
    endDate.setDate(endDate.getDate() + tx.plan.durationDays * durationMonths);

    await this.prisma.school.update({
      where: { id: tx.schoolId },
      data: {
        planId: tx.planId,
        subscriptionStatus: SubscriptionStatus.ACTIVE,
        subscriptionStart: baseStart,
        subscriptionEnd: endDate,
      },
    });

    await this.subscriptionDomain.mutateSubscriptionForSchool(
      tx.schoolId,
      {
        planId: tx.planId,
        status: SubscriptionStatus.ACTIVE,
        startDate: baseStart,
        endDate,
        trialEndsAt: tx.school.trialEndsAt || null,
        graceEndDate: null,
        autoRenew: true,
      },
      {
        action: 'WEBHOOK_ACTIVATION',
        actorId: tx.adminId || null,
        details: {
          transactionId: tx.id,
          reference: tx.reference,
          amount: tx.amount,
          planId: tx.planId,
        },
      },
    );

    await this.subscriptionDomain.recordPaymentForSchool({
      schoolId: tx.schoolId,
      transactionId: tx.id,
      createdById: tx.adminId || null,
      amount: tx.amount,
      currency: tx.currency,
      method: tx.method,
      reference: tx.reference || null,
      status: tx.status,
      paidAt: tx.updatedAt || new Date(),
      notes: tx.notes || null,
    });

    await this.prisma.auditLog.create({
      data: {
        action: 'SUBSCRIPTION_ACTIVATED_WEBHOOK',
        entityType: 'PaymentTransaction',
        entityId: tx.id,
        userId: 'SYSTEM',
        userEmail: 'system@linguamanager.cm',
        actorType: 'SYSTEM',
        schoolId: tx.schoolId,
        details: JSON.stringify({
          reference: tx.reference,
          amount: tx.amount,
          plan: tx.plan.name,
          subscriptionEnd: endDate,
        }),
      },
    });

    const admins = await this.prisma.user.findMany({
      where: {
        schoolId: tx.schoolId,
        role: Role.SCHOOL_ADMIN,
        isActive: true,
      },
      select: { id: true },
    });

    for (const admin of admins) {
      await this.notificationsService.create({
        userId: admin.id,
        title: 'Abonnement activé',
        message: `Paiement confirmé (${tx.amount.toLocaleString('fr-CM')} FCFA). Abonnement actif jusqu'au ${endDate.toLocaleDateString('fr-FR')}.`,
        type: 'SUCCESS',
      });
    }
  }

  async handleWebhook(
    provider: 'mtn' | 'orange',
    payload: any,
    signature?: string,
  ) {
    const startedAt = Date.now();
    const secret = this.resolveWebhookSecret(provider);
    if (!secret) {
      throw new UnauthorizedException(
        `Webhook secret manquant pour ${provider}.`,
      );
    }

    const signatureValid = this.isValidSignature(payload, signature, secret);
    if (!signatureValid) {
      throw new UnauthorizedException('Signature webhook invalide.');
    }

    const reference =
      payload?.reference || payload?.tx_ref || payload?.orderId || null;
    if (!reference) {
      throw new BadRequestException('Reference transaction manquante.');
    }

    const amount = Number(payload?.amount || payload?.total || 0);
    const providerStatus = String(payload?.status || payload?.state || '');
    const nextStatus = this.mapProviderStatus(providerStatus);
    const externalId =
      payload?.transaction_id || payload?.externalId || payload?.id || null;

    const existing = await this.prisma.paymentTransaction.findFirst({
      where: { reference },
      include: { school: true, plan: true },
    });

    if (!existing) {
      throw new NotFoundException('Transaction introuvable.');
    }

    if (amount > 0 && Number(existing.amount) !== amount) {
      throw new BadRequestException(
        `Montant invalide pour ${reference} (attendu: ${existing.amount}, reçu: ${amount}).`,
      );
    }

    if (existing.status === 'SUCCESS' && nextStatus === 'SUCCESS') {
      return {
        ok: true,
        idempotent: true,
        reference,
        transactionId: existing.id,
      };
    }

    const updated = await this.prisma.paymentTransaction.update({
      where: { id: existing.id },
      data: {
        status: nextStatus,
        externalId: externalId || existing.externalId,
        providerStatus,
        providerMessage: payload?.message || payload?.reason || null,
        webhookPayload: JSON.stringify(payload),
        webhookReceivedAt: new Date(),
        processingMs: Date.now() - startedAt,
        fees:
          typeof payload?.fees === 'number'
            ? payload.fees
            : existing.fees || undefined,
        netAmount:
          typeof payload?.fees === 'number'
            ? Math.max(0, existing.amount - payload.fees)
            : existing.netAmount || existing.amount,
      },
    });

    if (nextStatus === 'SUCCESS') {
      await this.activateSchoolSubscription(updated.id);
    } else if (nextStatus === 'FAILED' || nextStatus === 'CANCELLED') {
      const admins = await this.prisma.user.findMany({
        where: {
          schoolId: existing.schoolId,
          role: Role.SCHOOL_ADMIN,
          isActive: true,
        },
        select: { id: true },
      });
      for (const admin of admins) {
        await this.notificationsService.create({
          userId: admin.id,
          title: 'Paiement abonnement échoué',
          message: `Le paiement ${reference} a échoué (${providerStatus || 'raison inconnue'}).`,
          type: 'ERROR',
        });
      }
    }

    this.logger.log(
      `Webhook ${provider} traité: ${reference} -> ${nextStatus} (${updated.id})`,
    );

    return {
      ok: true,
      reference,
      status: nextStatus,
      transactionId: updated.id,
    };
  }

  async findTransactionForUser(id: string, user: any) {
    const tx = await this.prisma.paymentTransaction.findUnique({
      where: { id },
      include: { school: true, plan: true, admin: true },
    });
    if (!tx) {
      throw new NotFoundException('Transaction introuvable.');
    }

    if (user?.role === Role.SUPER_ADMIN) {
      return tx;
    }

    if (!user?.schoolId || user.schoolId !== tx.schoolId) {
      throw new ForbiddenException('Accès non autorisé.');
    }

    return tx;
  }
}
