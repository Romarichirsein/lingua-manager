import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { PrismaService } from '../prisma/prisma.service';
import { Role, StudentStatus, SubscriptionStatus } from '@prisma/client';
import { NotificationsService } from '../notifications/notifications.service';
import { SchoolRegistryService } from '../schools/school-registry.service';
import { ExportService } from '../export/export.service';
import { MonitoringService } from '../monitoring/monitoring.service';
import { StorageService } from '../storage/storage.service';
import { createHash, randomUUID } from 'crypto';
import { gzipSync, gunzipSync } from 'zlib';
import * as fs from 'fs/promises';
import * as path from 'path';

type BackupRecord = {
  id: string;
  schoolId: string;
  schoolName: string;
  planName: string;
  status: 'SUCCESS' | 'FAILED';
  startedAt: string;
  completedAt: string;
  durationMs: number;
  storageUrl: string | null;
  storageKey?: string | null;
  storageProvider?: string | null;
  fileSize: number;
  checksum: string | null;
  retryCount: number;
  nextRetryAt?: string | null;
  error?: string | null;
};

type TaskRunSummary = {
  startedAt: string;
  completedAt: string;
  durationMs: number;
  total: number;
  success: number;
  failed: number;
  skipped?: number;
  archived?: number;
  deleted?: number;
  details?: Record<string, unknown>;
};

const TWO_HOURS_MS = 2 * 60 * 60 * 1000;
const THIRTY_DAYS_MS = 30 * 24 * 60 * 60 * 1000;
const BACKUP_HISTORY_LIMIT = 500;
const HEALTH_HISTORY_LIMIT = 288;
const DAY_MS = 24 * 60 * 60 * 1000;

@Injectable()
export class TasksService {
  private readonly logger = new Logger(TasksService.name);

  constructor(
    private prisma: PrismaService,
    private notifications: NotificationsService,
    private registry: SchoolRegistryService,
    private exportService: ExportService,
    private monitoringService: MonitoringService,
    private readonly storage: StorageService,
  ) {}

  @Cron('0 6 * * *')
  async handleSubscriptionLifecycle() {
    const startedAt = Date.now();
    this.logger.log('Starting subscription lifecycle cron job...');

    const now = new Date();
    const basicPlan = await this.prisma.plan.findFirst({ where: { name: 'BASIC' } });
    let reminderCount = 0;
    let graceCount = 0;
    let downgradedCount = 0;
    let suspendedCount = 0;

    for (const offset of [7, 3, 0]) {
      reminderCount += await this.notifyExpiringSchools(offset);
    }

    const activeExpired = await this.prisma.school.findMany({
      where: {
        isDeleted: false,
        subscriptionStatus: { in: [SubscriptionStatus.ACTIVE, SubscriptionStatus.TRIAL] },
        subscriptionEnd: { lt: now },
      },
      include: {
        users: {
          where: { role: Role.SCHOOL_ADMIN, isActive: true },
          select: { id: true },
        },
      },
    });

    for (const school of activeExpired) {
      const graceEndDate = new Date(school.subscriptionEnd || now);
      graceEndDate.setDate(graceEndDate.getDate() + 7);

      await this.prisma.school.update({
        where: { id: school.id },
        data: {
          subscriptionStatus: SubscriptionStatus.GRACE_PERIOD,
          graceEndDate,
          updatedAt: new Date(),
        },
      });

      await this.notifySchoolAdmins(
        school.id,
        'Abonnement expire',
        `Votre abonnement est expire. Une periode de grace est active jusqu'au ${graceEndDate.toLocaleDateString('fr-FR')}.`,
        'WARNING',
      );
      await this.logSystemAudit('SUBSCRIPTION_ENTERED_GRACE_PERIOD', 'School', school.id, {
        schoolId: school.id,
        schoolName: school.name,
        graceEndDate: graceEndDate.toISOString(),
      }, school.id);
      graceCount += 1;
    }

    const graceExpired = await this.prisma.school.findMany({
      where: {
        isDeleted: false,
        subscriptionStatus: SubscriptionStatus.GRACE_PERIOD,
        graceEndDate: { lt: now },
      },
    });

    for (const school of graceExpired) {
      await this.prisma.school.update({
        where: { id: school.id },
        data: {
          subscriptionStatus: SubscriptionStatus.EXPIRED,
          planId: basicPlan?.id || school.planId,
          updatedAt: new Date(),
        },
      });
      await this.notifySchoolAdmins(
        school.id,
        'Downgrade automatique',
        'Votre ecole a ete repassee sur le plan de base faute de renouvellement apres la periode de grace.',
        'WARNING',
      );
      await this.logSystemAudit('SUBSCRIPTION_DOWNGRADED_TO_BASIC', 'School', school.id, {
        schoolId: school.id,
        schoolName: school.name,
        appliedPlanId: basicPlan?.id || school.planId,
      }, school.id);
      downgradedCount += 1;
    }

    const suspensionThreshold = new Date(Date.now() - THIRTY_DAYS_MS);
    const toSuspend = await this.prisma.school.findMany({
      where: {
        isDeleted: false,
        subscriptionStatus: SubscriptionStatus.EXPIRED,
        subscriptionEnd: { lt: suspensionThreshold },
      },
    });

    for (const school of toSuspend) {
      await this.prisma.school.update({
        where: { id: school.id },
        data: {
          subscriptionStatus: SubscriptionStatus.SUSPENDED,
          suspendedAt: new Date(),
          suspendedReason: 'Abonnement impaye au-dela de 30 jours',
          updatedAt: new Date(),
        },
      });
      await this.notifySchoolAdmins(
        school.id,
        'Compte suspendu',
        'Votre compte a ete suspendu apres plus de 30 jours sans renouvellement. Regularisez pour restaurer l acces.',
        'DANGER',
      );
      await this.notifySuperAdmins(
        'Ecole suspendue automatiquement',
        `${school.name} a ete suspendue automatiquement pour impaye prolonge.`,
      );
      await this.logSystemAudit('SUBSCRIPTION_SUSPENDED', 'School', school.id, {
        schoolId: school.id,
        schoolName: school.name,
      }, school.id);
      suspendedCount += 1;
    }

    await this.recordTaskSummary('system:subscriptions:last-run', {
      startedAt: new Date(startedAt).toISOString(),
      completedAt: new Date().toISOString(),
      durationMs: Date.now() - startedAt,
      total: reminderCount + graceCount + downgradedCount + suspendedCount,
      success: reminderCount + graceCount + downgradedCount + suspendedCount,
      failed: 0,
      details: {
        reminders: reminderCount,
        enteredGrace: graceCount,
        downgraded: downgradedCount,
        suspended: suspendedCount,
      },
    });
  }

  @Cron('0 3 * * *')
  async handleDailyAutomaticBackups() {
    const startedAt = Date.now();
    this.logger.log('Starting daily school backup cron job...');

    const schools = await this.prisma.school.findMany({
      where: {
        isDeleted: false,
        subscriptionStatus: SubscriptionStatus.ACTIVE,
        planId: { not: null },
      },
      include: {
        plan: true,
      },
    });

    let success = 0;
    let failed = 0;
    let skipped = 0;

    for (const school of schools) {
      if (!this.planHasFeature(school.plan?.features, 'auto_backups')) {
        skipped += 1;
        continue;
      }

      const history = await this.getSchoolBackupHistory(school.id);
      const lastSuccess = history.find((entry) => entry.status === 'SUCCESS');
      if (
        lastSuccess &&
        Date.now() - new Date(lastSuccess.completedAt).getTime() < 23 * 60 * 60 * 1000
      ) {
        skipped += 1;
        continue;
      }

      const result = await this.executeSchoolBackup(school.id, 0);
      if (result.status === 'SUCCESS') {
        success += 1;
      } else {
        failed += 1;
      }
    }

    const summary: TaskRunSummary = {
      startedAt: new Date(startedAt).toISOString(),
      completedAt: new Date().toISOString(),
      durationMs: Date.now() - startedAt,
      total: schools.length,
      success,
      failed,
      skipped,
    };
    await this.recordTaskSummary('system:backups:last-run', summary);

    if (schools.length > 0 && failed / Math.max(1, schools.length) > 0.01) {
      await this.notifySuperAdmins(
        'Taux d echec backup eleve',
        `Le taux d echec des sauvegardes automatiques a depasse 1% (${failed}/${schools.length}).`,
      );
    }
  }

  @Cron('0 */2 * * *')
  async handleFailedBackupRetries() {
    const startedAt = Date.now();
    const schools = await this.prisma.school.findMany({
      where: {
        isDeleted: false,
        subscriptionStatus: SubscriptionStatus.ACTIVE,
        planId: { not: null },
      },
      include: { plan: true },
    });

    let total = 0;
    let success = 0;
    let failed = 0;

    for (const school of schools) {
      if (!this.planHasFeature(school.plan?.features, 'auto_backups')) {
        continue;
      }

      const history = await this.getSchoolBackupHistory(school.id);
      const latest = history[0];
      if (
        !latest ||
        latest.status !== 'FAILED' ||
        !latest.nextRetryAt ||
        latest.retryCount >= 3 ||
        new Date(latest.nextRetryAt) > new Date()
      ) {
        continue;
      }

      total += 1;
      const result = await this.executeSchoolBackup(school.id, latest.retryCount + 1);
      if (result.status === 'SUCCESS') {
        success += 1;
      } else {
        failed += 1;
      }
    }

    if (total > 0) {
      await this.recordTaskSummary('system:backups:last-retry-run', {
        startedAt: new Date(startedAt).toISOString(),
        completedAt: new Date().toISOString(),
        durationMs: Date.now() - startedAt,
        total,
        success,
        failed,
      });
    }
  }

  @Cron('0 8 * * *')
  async handleAutomaticPaymentReminders() {
    const startedAt = Date.now();
    this.logger.log('Starting payment reminder cron job...');

    const overdueSummary = await this.processOverdueNotifications([1, 3, 5, 7, 30]);
    const remindersSummary = await this.notifications.processAutomaticSchoolPaymentReminders();

    const summary: TaskRunSummary = {
      startedAt: new Date(startedAt).toISOString(),
      completedAt: new Date().toISOString(),
      durationMs: Date.now() - startedAt,
      total: overdueSummary.total + remindersSummary.delivered + remindersSummary.failed,
      success: overdueSummary.notifiedSchools + remindersSummary.delivered,
      failed: remindersSummary.failed,
      details: {
        overduePaymentMatches: overdueSummary.total,
        notifiedSchools: overdueSummary.notifiedSchools,
        delivered: remindersSummary.delivered,
        failed: remindersSummary.failed,
      },
    };

    await this.recordTaskSummary('system:reminders:last-run', summary);

    if (remindersSummary.failed > 0) {
      await this.notifySuperAdmins(
        'Echecs de relances automatiques',
        `${remindersSummary.failed} relance(s) automatique(s) ont echoue lors du dernier passage.`,
      );
    }
  }

  @Cron('0 1 * * *')
  async handleDailySchoolStats() {
    const startedAt = Date.now();
    const target = new Date();
    target.setDate(target.getDate() - 1);
    const startOfTargetDay = new Date(target);
    startOfTargetDay.setHours(0, 0, 0, 0);
    const endOfTargetDay = new Date(target);
    endOfTargetDay.setHours(23, 59, 59, 999);

    const schools = await this.prisma.school.findMany({
      where: { isDeleted: false },
      select: { id: true, name: true },
    });

    let success = 0;
    let failed = 0;

    for (const school of schools) {
      try {
        const [
          newStudents,
          newEnrollments,
          paymentsCount,
          paymentsAmount,
          activeStudents,
          inactiveStudents,
          outstandingBalance,
        ] = await Promise.all([
          this.prisma.student.count({
            where: {
              schoolId: school.id,
              createdAt: { gte: startOfTargetDay, lte: endOfTargetDay },
            },
          }),
          this.prisma.enrollment.count({
            where: {
              schoolId: school.id,
              registrationDate: { gte: startOfTargetDay, lte: endOfTargetDay },
            },
          }),
          this.prisma.payment.count({
            where: {
              student: { schoolId: school.id },
              status: 'COMPLETED',
              date: { gte: startOfTargetDay, lte: endOfTargetDay },
            },
          }),
          this.prisma.payment.aggregate({
            where: {
              student: { schoolId: school.id },
              status: 'COMPLETED',
              date: { gte: startOfTargetDay, lte: endOfTargetDay },
            },
            _sum: { amount: true },
          }),
          this.prisma.student.count({
            where: {
              schoolId: school.id,
              status: StudentStatus.ACTIVE,
            },
          }),
          this.prisma.student.count({
            where: {
              schoolId: school.id,
              status: StudentStatus.INACTIVE,
            },
          }),
          this.prisma.enrollment.aggregate({
            where: {
              schoolId: school.id,
              status: { in: ['EN_COURS', 'SUSPENDU'] },
            },
            _sum: { balance: true },
          }),
        ]);

        await this.prisma.dailyStat.upsert({
          where: {
            schoolId_date: {
              schoolId: school.id,
              date: startOfTargetDay,
            },
          },
          update: {
            newStudents,
            newEnrollments,
            paymentsCount,
            paymentsAmount: paymentsAmount._sum.amount || 0,
            activeStudents,
            inactiveStudents,
            outstandingAmount: outstandingBalance._sum.balance || 0,
          },
          create: {
            schoolId: school.id,
            date: startOfTargetDay,
            newStudents,
            newEnrollments,
            paymentsCount,
            paymentsAmount: paymentsAmount._sum.amount || 0,
            activeStudents,
            inactiveStudents,
            outstandingAmount: outstandingBalance._sum.balance || 0,
          },
        });

        success += 1;
      } catch (error: any) {
        failed += 1;
        await this.logSystemAudit('DAILY_STATS_FAILED', 'DailyStat', school.id, {
          schoolId: school.id,
          schoolName: school.name,
          date: startOfTargetDay.toISOString(),
          error: error?.message || 'unknown_error',
        }, school.id);
      }
    }

    await this.recordTaskSummary('system:daily-stats:last-run', {
      startedAt: new Date(startedAt).toISOString(),
      completedAt: new Date().toISOString(),
      durationMs: Date.now() - startedAt,
      total: schools.length,
      success,
      failed,
      details: {
        date: startOfTargetDay.toISOString(),
      },
    });
  }

  @Cron('15 2 * * *')
  async handleStudentAutoArchive() {
    const startedAt = Date.now();
    const schools = await this.prisma.school.findMany({
      where: {
        isDeleted: false,
        settings: {
          autoArchiveEnabled: true,
        },
      },
      include: {
        settings: true,
      },
    });

    let archived = 0;
    let failed = 0;

    for (const school of schools) {
      const archiveDays = school.settings?.autoArchiveDays || 365;
      const cutoff = new Date(Date.now() - archiveDays * DAY_MS);

      try {
        const students = await this.prisma.student.findMany({
          where: {
            schoolId: school.id,
            status: StudentStatus.ACTIVE,
            updatedAt: { lt: cutoff },
            enrollments: {
              none: {
                status: { in: ['EN_COURS', 'SUSPENDU'] },
              },
            },
          },
          select: {
            id: true,
          },
        });

        if (students.length === 0) {
          continue;
        }

        await this.prisma.student.updateMany({
          where: {
            id: { in: students.map((student) => student.id) },
          },
          data: {
            status: StudentStatus.INACTIVE,
          },
        });

        archived += students.length;

        await this.notifySchoolAdmins(
          school.id,
          'Archivage automatique des eleves',
          `${students.length} eleve(s) sans activite recente ont ete archives automatiquement.`,
          'INFO',
        );
        await this.logSystemAudit('STUDENTS_AUTO_ARCHIVED', 'Student', null, {
          schoolId: school.id,
          schoolName: school.name,
          archivedCount: students.length,
          archiveDays,
        }, school.id);
      } catch (error: any) {
        failed += 1;
        await this.logSystemAudit('STUDENTS_AUTO_ARCHIVE_FAILED', 'Student', null, {
          schoolId: school.id,
          schoolName: school.name,
          archiveDays,
          error: error?.message || 'unknown_error',
        }, school.id);
      }
    }

    await this.recordTaskSummary('system:auto-archive:last-run', {
      startedAt: new Date(startedAt).toISOString(),
      completedAt: new Date().toISOString(),
      durationMs: Date.now() - startedAt,
      total: schools.length,
      success: archived,
      failed,
      archived,
    });
  }

  @Cron('0 2 * * *')
  async handleExpiredSessionCleanup() {
    const startedAt = Date.now();
    const deletedRefreshTokens = await this.prisma.refreshToken.deleteMany({
      where: { expiresAt: { lt: new Date() } },
    });

    await this.recordTaskSummary('system:sessions:last-run', {
      startedAt: new Date(startedAt).toISOString(),
      completedAt: new Date().toISOString(),
      durationMs: Date.now() - startedAt,
      total: deletedRefreshTokens.count,
      success: deletedRefreshTokens.count,
      failed: 0,
      deleted: deletedRefreshTokens.count,
    });
  }

  @Cron('30 2 * * *')
  async handleExpiredTokenCleanup() {
    const startedAt = Date.now();
    const expiredUsers = await this.prisma.user.findMany({
      where: {
        resetToken: { not: null },
        resetTokenExpires: { lt: new Date() },
      },
      select: { id: true },
    });

    if (expiredUsers.length > 0) {
      await this.prisma.user.updateMany({
        where: {
          id: { in: expiredUsers.map((user) => user.id) },
        },
        data: {
          resetToken: null,
          resetTokenExpires: null,
        },
      });
    }

    await this.recordTaskSummary('system:token-cleanup:last-run', {
      startedAt: new Date(startedAt).toISOString(),
      completedAt: new Date().toISOString(),
      durationMs: Date.now() - startedAt,
      total: expiredUsers.length,
      success: expiredUsers.length,
      failed: 0,
      deleted: expiredUsers.length,
    });
  }

  @Cron('0 1 * * 0')
  async handleNotificationArchival() {
    const startedAt = Date.now();
    const cutoff = new Date(Date.now() - 90 * 24 * 60 * 60 * 1000);
    const oldNotifications = await this.prisma.notification.findMany({
      where: { createdAt: { lt: cutoff } },
      orderBy: { createdAt: 'asc' },
      take: 5000,
    });

    if (oldNotifications.length > 0) {
      const archiveDir = path.join(process.cwd(), 'archives', 'notifications');
      await fs.mkdir(archiveDir, { recursive: true });
      const archiveFile = path.join(
        archiveDir,
        `notifications-${new Date().toISOString().replace(/[:.]/g, '-')}.json.gz`,
      );
      const payload = gzipSync(
        Buffer.from(
          JSON.stringify(
            {
              archivedAt: new Date().toISOString(),
              count: oldNotifications.length,
              notifications: oldNotifications,
            },
            null,
            2,
          ),
          'utf8',
        ),
      );
      await fs.writeFile(archiveFile, payload);
      await this.prisma.notification.deleteMany({
        where: { id: { in: oldNotifications.map((item) => item.id) } },
      });
      await this.logSystemAudit('NOTIFICATIONS_ARCHIVED', 'Notification', null, {
        archivedCount: oldNotifications.length,
        archiveFile,
      });
    }

    await this.recordTaskSummary('system:notification-archive:last-run', {
      startedAt: new Date(startedAt).toISOString(),
      completedAt: new Date().toISOString(),
      durationMs: Date.now() - startedAt,
      total: oldNotifications.length,
      success: oldNotifications.length,
      failed: 0,
      archived: oldNotifications.length,
    });
  }

  @Cron('0 8 1 * *')
  async handleMonthlySchoolReports() {
    const startedAt = Date.now();
    const schools = await this.prisma.school.findMany({
      where: {
        isDeleted: false,
        subscriptionStatus: SubscriptionStatus.ACTIVE,
      },
      include: { plan: true },
    });

    const previousMonth = new Date();
    previousMonth.setMonth(previousMonth.getMonth() - 1);
    const label = `${previousMonth.getFullYear()}-${String(previousMonth.getMonth() + 1).padStart(2, '0')}`;

    let generated = 0;
    let failed = 0;

    for (const school of schools) {
      if (school.plan?.name !== 'PREMIUM') {
        continue;
      }

      try {
        const pdf = await this.exportService.generateSchoolPerformancePDF(school.id);
        const reportDir = path.join(process.cwd(), 'reports', 'schools', school.id);
        await fs.mkdir(reportDir, { recursive: true });
        const reportPath = path.join(reportDir, `${label}.pdf`);
        await fs.writeFile(reportPath, pdf);

        await this.registry.setJson(
          `system:monthly-reports:${school.id}:${label}`,
          {
            schoolId: school.id,
            schoolName: school.name,
            month: label,
            filePath: reportPath,
            generatedAt: new Date().toISOString(),
          },
          'School monthly report metadata',
        );

        await this.notifySchoolAdmins(
          school.id,
          'Rapport mensuel genere',
          `Votre rapport mensuel ${label} a ete genere automatiquement et archive.`,
          'INFO',
        );
        await this.logSystemAudit('MONTHLY_REPORT_GENERATED', 'Report', school.id, {
          schoolId: school.id,
          schoolName: school.name,
          month: label,
          filePath: reportPath,
        }, school.id);
        generated += 1;
      } catch (error: any) {
        failed += 1;
        await this.notifySchoolAdmins(
          school.id,
          'Echec rapport mensuel',
          `La generation du rapport mensuel ${label} a echoue: ${error?.message || 'unknown_error'}.`,
          'WARNING',
        );
      }
    }

    await this.recordTaskSummary('system:monthly-reports:last-run', {
      startedAt: new Date(startedAt).toISOString(),
      completedAt: new Date().toISOString(),
      durationMs: Date.now() - startedAt,
      total: schools.length,
      success: generated,
      failed,
      details: { month: label },
    });
  }

  @Cron('*/5 * * * *')
  async handleSystemHealthMonitoring() {
    const health = await this.monitoringService.getHealth();
    const metrics = await this.monitoringService.getMetrics();
    const history = await this.registry.getJson<any[]>('system:health:history', []);
    const snapshot = {
      id: randomUUID(),
      timestamp: new Date().toISOString(),
      health,
      metrics,
    };

    await this.registry.setJson(
      'system:health:history',
      [snapshot, ...history].slice(0, HEALTH_HISTORY_LIMIT),
      'System health history',
    );

    const unhealthy = [health.database, health.redis, health.storage, health.email, health.queues].filter(
      (status) => status && !['UP', 'DISABLED', 'UNCONFIGURED'].includes(status),
    );

    const lastAlert = await this.registry.getJson<{ signature?: string; sentAt?: string }>(
      'system:health:last-alert',
      {},
    );
    const signature = JSON.stringify({
      database: health.database,
      redis: health.redis,
      storage: health.storage,
      email: health.email,
      queues: health.queues,
    });

    if (unhealthy.length > 0) {
      const shouldAlert =
        !lastAlert.signature ||
        lastAlert.signature !== signature ||
        !lastAlert.sentAt ||
        Date.now() - new Date(lastAlert.sentAt).getTime() > 30 * 60 * 1000;

      if (shouldAlert) {
        await this.notifySuperAdmins(
          'Alerte sante systeme',
          `Etat degrade detecte. Database=${health.database}, Redis=${health.redis}, Storage=${health.storage}, Email=${health.email}, Queues=${health.queues}.`,
        );
        await this.registry.setJson(
          'system:health:last-alert',
          { signature, sentAt: new Date().toISOString() },
          'Last system health alert',
        );
      }
    }
  }

  @Cron('*/5 * * * *')
  async handleImpersonationCleanup() {
    this.logger.debug('Checking for expired impersonation sessions...');
    const twoHoursAgo = new Date(Date.now() - 2 * 60 * 60 * 1000);

    const expiredSessions = await this.prisma.impersonationSession.findMany({
      where: { status: 'ACTIVE', startedAt: { lte: twoHoursAgo } },
      include: { school: true, targetUser: true },
    });

    for (const session of expiredSessions) {
      await this.prisma.impersonationSession.update({
        where: { id: session.id },
        data: { status: 'EXPIRED', endedAt: new Date() },
      });

      await this.notifications.create({
        userId: session.targetUserId,
        title: "Session d'assistance terminee",
        message: "La session d'impersonation effectuee par le Super Admin s'est terminee apres 2 heures.",
        type: 'INFO',
      });
      this.logger.log(
        `Impersonation session ${session.id} for school ${session.school.name} has expired.`,
      );
    }
  }

  private async notifyExpiringSchools(days: number) {
    const targetDate = new Date();
    targetDate.setDate(targetDate.getDate() + days);
    const startOfTargetDay = new Date(targetDate.setHours(0, 0, 0, 0));
    const endOfTargetDay = new Date(targetDate.setHours(23, 59, 59, 999));

    const schools = await this.prisma.school.findMany({
      where: {
        isDeleted: false,
        subscriptionEnd: { gte: startOfTargetDay, lte: endOfTargetDay },
        subscriptionStatus: { in: [SubscriptionStatus.ACTIVE, SubscriptionStatus.TRIAL] },
      },
      select: { id: true, name: true, subscriptionEnd: true },
    });

    for (const school of schools) {
      const urgency = days === 0 ? 'DANGER' : days <= 3 ? 'WARNING' : 'INFO';
      const label = days === 0 ? "expire aujourd'hui" : `expire dans ${days} jour(s)`;
      await this.notifySchoolAdmins(
        school.id,
        `Abonnement ${label}`,
        `Votre abonnement ${label}. Date de fin: ${school.subscriptionEnd?.toLocaleDateString('fr-FR')}.`,
        urgency,
      );
    }

    return schools.length;
  }

  private async processOverdueNotifications(daysList: number[]) {
    let total = 0;
    let notifiedSchools = 0;

    for (const days of daysList) {
      const targetDate = new Date();
      targetDate.setDate(targetDate.getDate() - days);
      const startOfTargetDay = new Date(targetDate.setHours(0, 0, 0, 0));
      const endOfTargetDay = new Date(targetDate.setHours(23, 59, 59, 999));

      const overduePayments = await this.prisma.payment.findMany({
        where: {
          status: 'PENDING',
          dueDate: { gte: startOfTargetDay, lte: endOfTargetDay },
        },
        include: { student: { include: { school: true } } },
      });

      total += overduePayments.length;
      const schoolOverdues = new Map<string, { count: number; total: number }>();
      for (const payment of overduePayments) {
        const schoolId = payment.student.schoolId;
        const current = schoolOverdues.get(schoolId) || { count: 0, total: 0 };
        schoolOverdues.set(schoolId, {
          count: current.count + 1,
          total: current.total + payment.amount,
        });
      }

      for (const [schoolId, stats] of schoolOverdues) {
        await this.notifySchoolAdmins(
          schoolId,
          `Retard de paiement : ${days} jour(s)`,
          `Alerte: ${stats.count} tranche(s) sont en retard de ${days} jour(s) pour un total de ${Math.round(stats.total).toLocaleString('fr-FR')} FCFA.`,
          'DANGER',
        );
        notifiedSchools += 1;
      }
    }

    return { total, notifiedSchools };
  }

  private async executeSchoolBackup(schoolId: string, retryCount: number) {
    const startedAt = Date.now();
    const startedIso = new Date(startedAt).toISOString();

    const school = await this.prisma.school.findUnique({
      where: { id: schoolId },
      include: { plan: true },
    });

    if (!school || !school.plan) {
      throw new Error(`School ${schoolId} not found or plan missing`);
    }

    try {
      const snapshot = await this.prisma.school.findUnique({
        where: { id: schoolId },
        include: {
          plan: true,
          users: true,
          students: { include: { payments: true } },
          enrollments: { include: { payments: true, student: true, session: true } },
          sessions: true,
          documents: true,
          renewalRequests: true,
          transactions: true,
        },
      });

      if (!snapshot) {
        throw new Error(`School ${schoolId} snapshot unavailable`);
      }

      const payload = Buffer.from(
        JSON.stringify(
          {
            generatedAt: new Date().toISOString(),
            schoolId: snapshot.id,
            schoolName: snapshot.name,
            plan: snapshot.plan?.name || 'UNKNOWN',
            payload: snapshot,
          },
          null,
          2,
        ),
        'utf8',
      );
      const compressed = gzipSync(payload);
      const verified = gunzipSync(compressed);
      if (verified.byteLength === 0) {
        throw new Error('Backup verification failed');
      }

      const checksum = createHash('sha256').update(compressed).digest('hex');
      const datePart = new Date().toISOString().slice(0, 10);
      const fileName = `backup-${new Date().toISOString().replace(/[:.]/g, '-')}.json.gz`;
      const storageKey = `schools/${schoolId}/${datePart}/${fileName}`;
      const upload = await this.storage.uploadObject({
        key: storageKey,
        body: compressed,
        contentType: 'application/gzip',
        contentEncoding: 'gzip',
        metadata: {
          schoolid: schoolId,
          schoolname: school.name,
          plan: school.plan.name,
        },
      });

      const completedAt = new Date().toISOString();
      const record: BackupRecord = {
        id: randomUUID(),
        schoolId,
        schoolName: school.name,
        planName: school.plan.name,
        status: 'SUCCESS',
        startedAt: startedIso,
        completedAt,
        durationMs: Date.now() - startedAt,
        storageUrl: upload.url,
        storageKey: upload.key,
        storageProvider: upload.provider,
        fileSize: compressed.byteLength,
        checksum,
        retryCount,
        nextRetryAt: null,
        error: null,
      };

      await this.appendBackupRecord(record, school.plan.name === 'PREMIUM' ? 90 : 30);
      await this.logSystemAudit('BACKUP_CREATED', 'Backup', record.id, {
        schoolId,
        schoolName: school.name,
        storageUrl: upload.url,
        storageKey: upload.key,
        storageProvider: upload.provider,
        checksum,
        fileSize: compressed.byteLength,
      }, schoolId);

      return record;
    } catch (error: any) {
      const record: BackupRecord = {
        id: randomUUID(),
        schoolId,
        schoolName: school.name,
        planName: school.plan.name,
        status: 'FAILED',
        startedAt: startedIso,
        completedAt: new Date().toISOString(),
        durationMs: Date.now() - startedAt,
        storageUrl: null,
        storageKey: null,
        storageProvider: null,
        fileSize: 0,
        checksum: null,
        retryCount,
        nextRetryAt: retryCount < 3 ? new Date(Date.now() + TWO_HOURS_MS).toISOString() : null,
        error: error?.message || 'unknown_error',
      };

      await this.appendBackupRecord(record, school.plan.name === 'PREMIUM' ? 90 : 30);
      await this.notifySchoolAdmins(
        schoolId,
        'Echec sauvegarde quotidienne',
        `La sauvegarde automatique a echoue: ${record.error}.`,
        'WARNING',
      );
      await this.notifySuperAdmins(
        'Echec sauvegarde ecole',
        `${school.name}: ${record.error || 'unknown_error'}`,
      );
      await this.logSystemAudit('BACKUP_FAILED', 'Backup', record.id, {
        schoolId,
        schoolName: school.name,
        error: record.error,
        retryCount,
        nextRetryAt: record.nextRetryAt,
      }, schoolId);

      return record;
    }
  }

  private async appendBackupRecord(record: BackupRecord, retentionLimit: number) {
    const schoolKey = `system:backups:school:${record.schoolId}`;
    const history = await this.registry.getJson<BackupRecord[]>(schoolKey, []);
    const nextHistory = [record, ...history];
    const retained = nextHistory.slice(0, retentionLimit);
    const removed = nextHistory.slice(retentionLimit);

    for (const old of removed) {
      if (old.storageKey || old.storageUrl) {
        await this.storage.deleteObject(old.storageKey || old.storageUrl || '');
      }
    }

    await this.registry.setJson(schoolKey, retained, 'School backup history');

    const globalHistory = await this.registry.getJson<BackupRecord[]>('system:backups:history', []);
    await this.registry.setJson(
      'system:backups:history',
      [record, ...globalHistory].slice(0, BACKUP_HISTORY_LIMIT),
      'Global backup history',
    );
  }

  private planHasFeature(planFeatures: unknown, key: string) {
    if (!planFeatures) {
      return false;
    }

    const features =
      typeof planFeatures === 'string'
        ? (() => {
            try {
              return JSON.parse(planFeatures) as Record<string, boolean>;
            } catch {
              return {};
            }
          })()
        : (planFeatures as Record<string, boolean>);

    return Boolean(features?.[key]);
  }

  private async getSchoolBackupHistory(schoolId: string) {
    return this.registry.getJson<BackupRecord[]>(`system:backups:school:${schoolId}`, []);
  }

  private async notifySchoolAdmins(
    schoolId: string,
    title: string,
    message: string,
    type: string,
  ) {
    const admins = await this.prisma.user.findMany({
      where: { schoolId, role: Role.SCHOOL_ADMIN, isActive: true },
      select: { id: true },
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

  private async notifySuperAdmins(title: string, message: string) {
    const superAdmins = await this.prisma.user.findMany({
      where: { role: Role.SUPER_ADMIN, isActive: true },
      select: { id: true },
    });

    for (const admin of superAdmins) {
      await this.notifications.create({
        userId: admin.id,
        title,
        message,
        type: 'SYSTEM',
      });
    }
  }

  private async logSystemAudit(
    action: string,
    entityType: string,
    entityId: string | null,
    details?: Record<string, unknown>,
    schoolId?: string,
  ) {
    await this.prisma.auditLog.create({
      data: {
        action,
        entityType,
        entityId,
        userId: 'SYSTEM',
        userEmail: 'system@linguamanager.local',
        actorType: 'CRON',
        schoolId,
        details: details ? JSON.stringify(details) : null,
      },
    });
  }

  private async recordTaskSummary(key: string, summary: TaskRunSummary) {
    await this.registry.setJson(key, summary, `Task summary for ${key}`);
    await this.logSystemAudit('SYSTEM_TASK_RUN', 'Task', key, {
      key,
      summary,
    });
  }
}
