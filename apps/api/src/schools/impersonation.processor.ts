import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Job } from 'bullmq';
import { PrismaService } from '../prisma/prisma.service';
import { Logger } from '@nestjs/common';

@Processor('impersonation')
export class ImpersonationProcessor extends WorkerHost {
  private readonly logger = new Logger(ImpersonationProcessor.name);

  constructor(private prisma: PrismaService) {
    super();
  }

  async process(job: Job<any, any, string>): Promise<any> {
    if (job.name === 'expire-impersonation-session') {
      const { sessionId } = job.data;
      this.logger.log(
        `Processing expiration for impersonation session: ${sessionId}`,
      );

      const session = await this.prisma.impersonationSession.findUnique({
        where: { id: sessionId },
        include: { targetUser: true, school: true },
      });

      if (!session || session.status !== 'ACTIVE') {
        return;
      }

      await this.prisma.impersonationSession.update({
        where: { id: sessionId },
        data: {
          status: 'EXPIRED',
          endedAt: new Date(),
        },
      });

      // Notify the target user (school admin)
      await this.prisma.notification.create({
        data: {
          userId: session.targetUserId,
          title: "Session d'assistance terminée",
          message: `La session d'impersonation effectuée par le Super Admin sur votre compte est terminée (expiration après 2h).`,
          type: 'INFO',
        },
      });

      this.logger.log(
        `Impersonation session ${sessionId} expired and target user notified.`,
      );
    }
  }
}
