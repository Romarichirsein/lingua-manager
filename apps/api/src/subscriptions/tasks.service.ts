import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { PrismaService } from '../prisma/prisma.service';
import { SubscriptionStatus, Role } from '@prisma/client';
import { NotificationsService } from '../notifications/notifications.service';

@Injectable()
export class TasksService {
  private readonly logger = new Logger(TasksService.name);

  constructor(
    private prisma: PrismaService,
    private notifications: NotificationsService,
  ) {}

  @Cron(CronExpression.EVERY_DAY_AT_MIDNIGHT)
  async handleSubscriptionExpirations() {
    this.logger.log('Running subscription expiration check...');

    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());

    // 1. TRIAL or ACTIVE -> EXPIRED (if end date passed)
    const expiredSchools = await this.prisma.school.updateMany({
      where: {
        subscriptionEnd: { lt: today },
        subscriptionStatus: {
          in: [
            SubscriptionStatus.ACTIVE,
            SubscriptionStatus.TRIAL,
            SubscriptionStatus.GRACE_PERIOD,
          ],
        },
        isDeleted: false,
      },
      data: {
        subscriptionStatus: SubscriptionStatus.EXPIRED,
      },
    });

    if (expiredSchools.count > 0) {
      this.logger.log(`Expired ${expiredSchools.count} subscriptions.`);
    }

    // 2. Identify schools near expiry (7, 3, 1 days)
    const expirationThresholds = [7, 3, 1];

    for (const days of expirationThresholds) {
      const targetDate = new Date(today.getTime() + days * 24 * 60 * 60 * 1000);
      const nextDay = new Date(targetDate.getTime() + 24 * 60 * 60 * 1000);

      const schoolsExpiring = await this.prisma.school.findMany({
        where: {
          subscriptionEnd: {
            gte: targetDate,
            lt: nextDay,
          },
          subscriptionStatus: {
            in: [SubscriptionStatus.ACTIVE, SubscriptionStatus.TRIAL],
          },
          isDeleted: false,
        },
        include: {
          users: {
            where: { role: Role.SCHOOL_ADMIN, isActive: true },
          },
        },
      });

      for (const school of schoolsExpiring) {
        this.logger.log(`Notifying ${school.name} - Expiring in ${days} days`);

        for (const admin of school.users) {
          await this.notifications.create({
            userId: admin.id,
            title: `Expiration de l'abonnement dans ${days} jour(s)`,
            message: `Votre abonnement pour "${school.name}" expire le ${school.subscriptionEnd?.toLocaleDateString()}. Veuillez le renouveler pour éviter toute interruption.`,
            type: 'WARNING',
          });
        }
      }
    }
  }
}
