import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Job } from 'bullmq';
import { PrismaService } from '../prisma/prisma.service';
import { Logger } from '@nestjs/common';
import { Role } from '@prisma/client';

@Processor('global-notifications')
export class GlobalNotificationProcessor extends WorkerHost {
  private readonly logger = new Logger(GlobalNotificationProcessor.name);

  constructor(private prisma: PrismaService) {
    super();
  }

  async process(job: Job<any, any, string>): Promise<any> {
    const { notificationId } = job.data;

    // 1. Fetch the Global Notification
    const notification = await this.prisma.notificationGlobal.findUnique({
      where: { id: notificationId },
    });

    if (!notification || notification.status !== 'SCHEDULED') {
      this.logger.warn(
        `Notification ${notificationId} not found or not scheduled.`,
      );
      return;
    }

    // 2. Update status to SENDING
    await this.prisma.notificationGlobal.update({
      where: { id: notificationId },
      data: { status: 'SENDING' },
    });

    try {
      // 3. Parse target filter
      const filter = notification.targetFilter
        ? JSON.parse(notification.targetFilter)
        : {};
      const { roles, schoolIds } = filter;

      // 4. Find matching users
      const users = await this.prisma.user.findMany({
        where: {
          AND: [
            roles ? { role: { in: roles as Role[] } } : {},
            schoolIds ? { schoolId: { in: schoolIds } } : {},
          ],
        },
        select: { id: true },
      });

      // 5. Create recipient records in bulk (or sequential if too many)
      // For now, simple loop to avoid complex batching logic
      for (const user of users) {
        await this.prisma.notificationGlobalRecipient.upsert({
          where: {
            notificationId_userId: {
              notificationId: notificationId,
              userId: user.id,
            },
          },
          update: {},
          create: {
            notificationId: notificationId,
            userId: user.id,
            status: 'SENT',
            sentAt: new Date(),
          },
        });

        // Also create user-facing in-app notification feed entry.
        await this.prisma.notification.create({
          data: {
            userId: user.id,
            title: notification.title,
            message: notification.message,
            type: notification.type || 'INFO',
            link: `global:${notificationId}`,
          },
        });
      }

      // 6. Final update
      await this.prisma.notificationGlobal.update({
        where: { id: notificationId },
        data: {
          status: 'SENT',
          sentAt: new Date(),
          recipientCount: users.length,
          sentCount: users.length,
        },
      });

      this.logger.log(
        `Global notification ${notificationId} sent to ${users.length} users.`,
      );
    } catch (error) {
      this.logger.error(
        `Failed to process global notification ${notificationId}:`,
        error,
      );
      await this.prisma.notificationGlobal.update({
        where: { id: notificationId },
        data: { status: 'FAILED' },
      });
    }
  }
}
