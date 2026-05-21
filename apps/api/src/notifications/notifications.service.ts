import { BadRequestException, Injectable, Logger, Optional } from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { randomUUID } from 'crypto';
import { Role } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { SchoolRegistryService } from '../schools/school-registry.service';
import { MailService } from '../common/mail/mail.service';

type GlobalNotificationTarget = {
  roles?: string[];
  schoolIds?: string[];
};

type CreateGlobalNotificationInput = {
  title: string;
  message: string;
  type?: string;
  priority?: string;
  channels?: string[];
  target?: GlobalNotificationTarget;
  targetRole?: string;
  targetSchoolId?: string;
  targetFilter?: string;
  sendAt?: Date | string;
  createdBy: string;
};

type SchoolNotificationChannel = 'EMAIL' | 'WHATSAPP';
type SchoolTargetType = 'OVERDUE' | 'DUE_SOON' | 'STUDENT_IDS';
type ReminderTrigger = 'J_7' | 'J_3' | 'D_DAY' | 'LATE_7' | 'LATE_30';
type WebPushCategory =
  | 'newPayments'
  | 'overduePayments'
  | 'dueSoonPayments'
  | 'newEnrollments'
  | 'subscriptionAlerts'
  | 'technicalAlerts';

type SchoolNotificationActor = {
  userId?: string;
  userEmail?: string;
  userRole?: string;
};

type WebPushSubscriptionRecord = {
  endpoint: string;
  keys?: {
    p256dh?: string;
    auth?: string;
  };
  userId?: string | null;
  userEmail?: string | null;
  userAgent?: string | null;
  createdAt: string;
  updatedAt: string;
};

export type SchoolNotificationConfig = {
  automaticEnabled: boolean;
  skipIfSentWithinHours: number;
  triggers: Record<ReminderTrigger, { enabled: boolean; channels: SchoolNotificationChannel[] }>;
  webPush: {
    enabled: boolean;
    installed: boolean;
    permission: 'default' | 'granted' | 'denied' | 'unsupported';
    categories: Record<WebPushCategory, boolean>;
    lastUpdatedAt?: string | null;
  };
};

export type SchoolNotificationRecord = {
  id: string;
  batchId: string;
  schoolId: string;
  studentId: string;
  studentName: string;
  studentEmail?: string | null;
  studentPhone?: string | null;
  enrollmentId: string | null;
  language?: string | null;
  level?: string | null;
  sessionName?: string | null;
  balance?: number | null;
  dueDate?: string | null;
  channel: SchoolNotificationChannel;
  type: 'MANUAL' | 'PAYMENT_REMINDER';
  targetType: SchoolTargetType;
  reminderTrigger?: ReminderTrigger | null;
  subject: string;
  message: string;
  status: 'DELIVERED' | 'FAILED';
  error?: string | null;
  sentAt: string;
  sentByUserId?: string | null;
  sentByEmail?: string | null;
};

type ReminderCandidate = {
  enrollmentId: string;
  studentId: string;
  studentName: string;
  studentEmail?: string | null;
  studentPhone?: string | null;
  language: string;
  level: string;
  sessionName?: string | null;
  balance: number;
  totalPaid: number;
  price: number;
  dueDate: string;
  status: 'OVERDUE' | 'DUE_SOON' | 'NORMAL';
  daysUntilDue: number;
  daysLate: number;
  lastReminderAt?: string | null;
};

type SendSchoolNotificationInput = {
  targetType: SchoolTargetType;
  channels: SchoolNotificationChannel[];
  message: string;
  subject?: string;
  studentIds?: string[];
};

const DAY_MS = 24 * 60 * 60 * 1000;
const DEFAULT_SCHOOL_NOTIFICATION_CONFIG: SchoolNotificationConfig = {
  automaticEnabled: true,
  skipIfSentWithinHours: 24,
  triggers: {
    J_7: { enabled: true, channels: ['EMAIL', 'WHATSAPP'] },
    J_3: { enabled: true, channels: ['EMAIL', 'WHATSAPP'] },
    D_DAY: { enabled: true, channels: ['EMAIL', 'WHATSAPP'] },
    LATE_7: { enabled: true, channels: ['EMAIL', 'WHATSAPP'] },
    LATE_30: { enabled: true, channels: ['EMAIL'] },
  },
  webPush: {
    enabled: false,
    installed: false,
    permission: 'default',
    categories: {
      newPayments: true,
      overduePayments: true,
      dueSoonPayments: true,
      newEnrollments: false,
      subscriptionAlerts: true,
      technicalAlerts: true,
    },
    lastUpdatedAt: null,
  },
};

@Injectable()
export class NotificationsService {
  private readonly logger = new Logger(NotificationsService.name);

  constructor(
    private prisma: PrismaService,
    private readonly registry: SchoolRegistryService,
    private readonly mail: MailService,
    @Optional()
    @InjectQueue('global-notifications')
    private globalNotifQueue?: Queue,
  ) {}

  async create(data: {
    userId: string;
    title: string;
    message: string;
    type?: string;
  }) {
    return this.prisma.notification.create({
      data: {
        ...data,
        type: data.type || 'INFO',
      },
    });
  }

  async findAllForUser(userId: string) {
    return this.prisma.notification.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      take: 20,
    });
  }

  async markAsRead(id: string, userId: string) {
    const notification = await this.prisma.notification.findFirst({
      where: { id, userId },
      select: { id: true, isRead: true, link: true },
    });

    if (!notification) {
      return { count: 0 };
    }

    if (!notification.isRead) {
      await this.prisma.notification.update({
        where: { id: notification.id },
        data: { isRead: true },
      });
    }

    const globalId = notification.link?.startsWith('global:')
      ? notification.link.replace('global:', '')
      : null;

    if (globalId) {
      await this.prisma.notificationGlobalRecipient.updateMany({
        where: {
          notificationId: globalId,
          userId,
          status: { not: 'READ' },
        },
        data: {
          status: 'READ',
          readAt: new Date(),
        },
      });

      const readCount = await this.prisma.notificationGlobalRecipient.count({
        where: { notificationId: globalId, status: 'READ' },
      });

      await this.prisma.notificationGlobal.updateMany({
        where: { id: globalId },
        data: { readCount },
      });
    }

    return { count: 1 };
  }

  async markAllAsRead(userId: string) {
    const unreadGlobalNotifications = await this.prisma.notification.findMany({
      where: {
        userId,
        isRead: false,
        link: { startsWith: 'global:' },
      },
      select: { link: true },
    });

    const updated = await this.prisma.notification.updateMany({
      where: { userId },
      data: { isRead: true },
    });

    const globalIds = Array.from(
      new Set(
        unreadGlobalNotifications
          .map((notification) => notification.link?.replace('global:', ''))
          .filter(Boolean) as string[],
      ),
    );

    for (const globalId of globalIds) {
      await this.prisma.notificationGlobalRecipient.updateMany({
        where: {
          notificationId: globalId,
          userId,
          status: { not: 'READ' },
        },
        data: {
          status: 'READ',
          readAt: new Date(),
        },
      });

      const readCount = await this.prisma.notificationGlobalRecipient.count({
        where: { notificationId: globalId, status: 'READ' },
      });

      await this.prisma.notificationGlobal.updateMany({
        where: { id: globalId },
        data: { readCount },
      });
    }

    return updated;
  }

  async delete(id: string, userId: string) {
    return this.prisma.notification.deleteMany({
      where: { id, userId },
    });
  }

  async getSchoolNotificationCenter(schoolId: string) {
    const [config, history, candidates, subscriptions] = await Promise.all([
      this.getSchoolNotificationConfig(schoolId),
      this.getSchoolNotificationHistory(schoolId),
      this.getReminderCandidates(schoolId),
      this.getSchoolWebPushSubscriptions(schoolId),
    ]);

    const now = new Date();
    const startOfToday = this.startOfDay(now);
    const startOfWeek = new Date(startOfToday.getTime() - 6 * DAY_MS);

    const sentToday = history.filter((record) => new Date(record.sentAt) >= startOfToday).length;
    const sentThisWeek = history.filter((record) => new Date(record.sentAt) >= startOfWeek).length;
    const delivered = history.filter((record) => record.status === 'DELIVERED').length;
    const failed = history.filter((record) => record.status === 'FAILED').length;

    return {
      config,
      summary: {
        total: history.length,
        delivered,
        failed,
        sentToday,
        sentThisWeek,
        overdueCount: candidates.overdue.length,
        overdueAmount: candidates.overdue.reduce((sum, item) => sum + item.balance, 0),
        dueSoonCount: candidates.dueSoon.length,
        dueSoonAmount: candidates.dueSoon.reduce((sum, item) => sum + item.balance, 0),
        webPushSubscriptions: subscriptions.total,
      },
      templates: {
        courteous: {
          subject: 'Rappel de paiement',
          message:
            'Bonjour [Nom], votre inscription [Langue] [Niveau] session [Session] presente un reste de [MontantReste] FCFA. Echeance: [DateEcheance]. Merci de regulariser rapidement.',
        },
        firm: {
          subject: 'Paiement en retard',
          message:
            'Bonjour [Nom], votre paiement pour [Langue] [Niveau] session [Session] est en retard. Montant restant: [MontantReste] FCFA. Merci de contacter votre ecole au plus vite.',
        },
      },
      reminderCandidates: candidates,
      history: history.slice(0, 150),
    };
  }

  async updateSchoolNotificationConfig(
    schoolId: string,
    input: Partial<SchoolNotificationConfig>,
    actor?: SchoolNotificationActor,
  ) {
    const current = await this.getSchoolNotificationConfig(schoolId);
    const next: SchoolNotificationConfig = {
      automaticEnabled:
        typeof input.automaticEnabled === 'boolean'
          ? input.automaticEnabled
          : current.automaticEnabled,
      skipIfSentWithinHours:
        typeof input.skipIfSentWithinHours === 'number' && input.skipIfSentWithinHours > 0
          ? input.skipIfSentWithinHours
          : current.skipIfSentWithinHours,
      triggers: { ...current.triggers },
      webPush: {
        ...current.webPush,
        ...(input.webPush || {}),
        categories: {
          ...current.webPush.categories,
          ...(input.webPush?.categories || {}),
        },
        permission: this.normalizeWebPushPermission(
          input.webPush?.permission || current.webPush.permission,
        ),
        lastUpdatedAt: new Date().toISOString(),
      },
    };

    for (const trigger of Object.keys(current.triggers) as ReminderTrigger[]) {
      const incoming = input.triggers?.[trigger];
      if (!incoming) {
        continue;
      }
      next.triggers[trigger] = {
        enabled:
          typeof incoming.enabled === 'boolean'
            ? incoming.enabled
            : current.triggers[trigger].enabled,
        channels: this.normalizeSchoolChannels(
          incoming.channels || current.triggers[trigger].channels,
        ),
      };
    }

    await this.registry.setJson(
      this.getSchoolConfigKey(schoolId),
      next,
      'School notification settings',
    );

    await this.logSchoolNotificationAudit(
      'notifications.school_config_updated',
      schoolId,
      {
        config: next,
      },
      actor,
    );

    return next;
  }

  async sendSchoolNotifications(
    schoolId: string,
    input: SendSchoolNotificationInput,
    actor?: SchoolNotificationActor,
  ) {
    const candidates = await this.getTargetCandidates(schoolId, input.targetType, input.studentIds);
    if (candidates.length === 0) {
      throw new BadRequestException('Aucun eleve correspondant pour cette relance');
    }

    const batch = await this.dispatchSchoolNotifications({
      schoolId,
      candidates,
      channels: this.normalizeSchoolChannels(input.channels),
      subject: input.subject || this.getDefaultSubject(input.targetType),
      message: input.message,
      type: input.targetType === 'STUDENT_IDS' ? 'MANUAL' : 'PAYMENT_REMINDER',
      targetType: input.targetType,
      reminderTrigger: null,
      actor,
    });

    return batch;
  }

  async getSchoolWebPushSubscriptions(schoolId: string) {
    const subscriptions = await this.registry.getJson<WebPushSubscriptionRecord[]>(
      this.getSchoolWebPushKey(schoolId),
      [],
    );

    return {
      total: subscriptions.length,
      subscriptions: subscriptions.map((subscription) => ({
        endpoint: subscription.endpoint,
        userId: subscription.userId || null,
        userEmail: subscription.userEmail || null,
        userAgent: subscription.userAgent || null,
        createdAt: subscription.createdAt,
        updatedAt: subscription.updatedAt,
      })),
    };
  }

  async registerSchoolWebPushSubscription(
    schoolId: string,
    input: {
      subscription: {
        endpoint: string;
        keys?: { p256dh?: string; auth?: string };
      };
      userAgent?: string;
    },
    actor?: SchoolNotificationActor,
  ) {
    if (!input?.subscription?.endpoint) {
      throw new BadRequestException('Abonnement push invalide');
    }

    const current = await this.registry.getJson<WebPushSubscriptionRecord[]>(
      this.getSchoolWebPushKey(schoolId),
      [],
    );
    const now = new Date().toISOString();
    const existingIndex = current.findIndex(
      (subscription) => subscription.endpoint === input.subscription.endpoint,
    );

    const nextRecord: WebPushSubscriptionRecord = {
      endpoint: input.subscription.endpoint,
      keys: input.subscription.keys || {},
      userId: actor?.userId || null,
      userEmail: actor?.userEmail || null,
      userAgent: input.userAgent || null,
      createdAt:
        existingIndex >= 0 ? current[existingIndex].createdAt : now,
      updatedAt: now,
    };

    if (existingIndex >= 0) {
      current[existingIndex] = nextRecord;
    } else {
      current.push(nextRecord);
    }

    await this.registry.setJson(
      this.getSchoolWebPushKey(schoolId),
      current,
      'School web push subscriptions',
    );

    await this.logSchoolNotificationAudit(
      'notifications.web_push_registered',
      schoolId,
      {
        endpoint: nextRecord.endpoint,
        userId: nextRecord.userId,
        userEmail: nextRecord.userEmail,
      },
      actor,
    );

    return {
      success: true,
      total: current.length,
      endpoint: nextRecord.endpoint,
    };
  }

  async removeSchoolWebPushSubscription(
    schoolId: string,
    endpoint: string,
    actor?: SchoolNotificationActor,
  ) {
    if (!endpoint) {
      throw new BadRequestException('Endpoint requis');
    }

    const current = await this.registry.getJson<WebPushSubscriptionRecord[]>(
      this.getSchoolWebPushKey(schoolId),
      [],
    );
    const next = current.filter((subscription) => subscription.endpoint !== endpoint);

    await this.registry.setJson(
      this.getSchoolWebPushKey(schoolId),
      next,
      'School web push subscriptions',
    );

    await this.logSchoolNotificationAudit(
      'notifications.web_push_removed',
      schoolId,
      { endpoint },
      actor,
    );

    return {
      success: true,
      total: next.length,
    };
  }

  async processAutomaticSchoolPaymentReminders() {
    const schools = await this.prisma.school.findMany({
      select: {
        id: true,
      },
    });

    let totalDelivered = 0;
    let totalFailed = 0;

    for (const school of schools) {
      const config = await this.getSchoolNotificationConfig(school.id);
      if (!config.automaticEnabled) {
        continue;
      }

      const candidates = await this.getReminderCandidates(school.id);
      const groups: Record<ReminderTrigger, ReminderCandidate[]> = {
        J_7: candidates.dueSoon.filter((candidate) => candidate.daysUntilDue === 7),
        J_3: candidates.dueSoon.filter((candidate) => candidate.daysUntilDue === 3),
        D_DAY: candidates.dueSoon.filter((candidate) => candidate.daysUntilDue === 0),
        LATE_7: candidates.overdue.filter((candidate) => candidate.daysLate === 7),
        LATE_30: candidates.overdue.filter((candidate) => candidate.daysLate === 30),
      };

      for (const trigger of Object.keys(groups) as ReminderTrigger[]) {
        const triggerConfig = config.triggers[trigger];
        if (!triggerConfig.enabled || groups[trigger].length === 0) {
          continue;
        }

        const batch = await this.dispatchSchoolNotifications({
          schoolId: school.id,
          candidates: groups[trigger],
          channels: triggerConfig.channels,
          subject: this.getAutomaticSubject(trigger),
          message: this.getAutomaticMessage(trigger),
          type: 'PAYMENT_REMINDER',
          targetType: groups[trigger][0].status === 'OVERDUE' ? 'OVERDUE' : 'DUE_SOON',
          reminderTrigger: trigger,
          actor: {
            userId: 'SYSTEM',
            userEmail: 'system@linguamanager.local',
            userRole: 'SYSTEM',
          },
          dedupeWithinHours: config.skipIfSentWithinHours,
        });

        totalDelivered += batch.summary.delivered;
        totalFailed += batch.summary.failed;

        if (batch.summary.total > 0) {
          await this.notifySchoolAdmins(
            school.id,
            `Relances automatiques ${trigger}`,
            `${batch.summary.delivered} notification(s) envoyee(s), ${batch.summary.failed} echec(s).`,
          );
        }
      }
    }

    return {
      delivered: totalDelivered,
      failed: totalFailed,
    };
  }

  private async getReminderCandidates(schoolId: string) {
    const [history, enrollments] = await Promise.all([
      this.getSchoolNotificationHistory(schoolId),
      this.prisma.enrollment.findMany({
        where: {
          schoolId,
          status: { in: ['EN_COURS', 'TERMINE'] },
        },
        include: {
          student: {
            select: {
              id: true,
              name: true,
              email: true,
              phone: true,
            },
          },
          session: {
            select: {
              name: true,
            },
          },
          payments: {
            select: {
              dueDate: true,
              status: true,
              date: true,
            },
          },
        },
      }),
    ]);

    const now = new Date();
    const candidates = enrollments
      .filter((enrollment) => enrollment.balance > 0)
      .map((enrollment) => {
        const dueDate = this.resolveDueDate(enrollment);
        const daysUntilDue = this.diffInCalendarDays(now, dueDate);
        const status: ReminderCandidate['status'] =
          daysUntilDue < 0 ? 'OVERDUE' : daysUntilDue <= 7 ? 'DUE_SOON' : 'NORMAL';
        const lastReminderAt = history
          .filter((record) => record.enrollmentId === enrollment.id)
          .sort(
            (left, right) =>
              new Date(right.sentAt).getTime() - new Date(left.sentAt).getTime(),
          )[0]?.sentAt;

        return {
          enrollmentId: enrollment.id,
          studentId: enrollment.student.id,
          studentName: enrollment.student.name,
          studentEmail: enrollment.student.email,
          studentPhone: enrollment.student.phone,
          language: enrollment.language,
          level: enrollment.level,
          sessionName: enrollment.session?.name || null,
          balance: enrollment.balance,
          totalPaid: enrollment.totalPaid,
          price: enrollment.price,
          dueDate: dueDate.toISOString(),
          status,
          daysUntilDue: daysUntilDue >= 0 ? daysUntilDue : 0,
          daysLate: daysUntilDue < 0 ? Math.abs(daysUntilDue) : 0,
          lastReminderAt: lastReminderAt || null,
        } satisfies ReminderCandidate;
      });

    return {
      overdue: candidates
        .filter((candidate) => candidate.status === 'OVERDUE')
        .sort((left, right) => right.daysLate - left.daysLate),
      dueSoon: candidates
        .filter((candidate) => candidate.status === 'DUE_SOON')
        .sort((left, right) => left.daysUntilDue - right.daysUntilDue),
      normal: candidates
        .filter((candidate) => candidate.status === 'NORMAL')
        .sort((left, right) => left.daysUntilDue - right.daysUntilDue),
    };
  }

  private resolveDueDate(enrollment: any) {
    const pendingDueDates = enrollment.payments
      .filter((payment: any) => payment.dueDate && payment.status !== 'COMPLETED')
      .map((payment: any) => new Date(payment.dueDate as Date))
      .sort((left: Date, right: Date) => left.getTime() - right.getTime());

    if (pendingDueDates.length > 0) {
      return pendingDueDates[0];
    }

    if (enrollment.endDate) {
      return new Date(enrollment.endDate);
    }

    const fallback = new Date(enrollment.registrationDate || enrollment.createdAt || Date.now());
    fallback.setDate(fallback.getDate() + 30);
    return fallback;
  }

  private async getTargetCandidates(
    schoolId: string,
    targetType: SchoolTargetType,
    studentIds?: string[],
  ) {
    const candidates = await this.getReminderCandidates(schoolId);

    if (targetType === 'OVERDUE') {
      return candidates.overdue;
    }

    if (targetType === 'DUE_SOON') {
      return candidates.dueSoon;
    }

    const studentIdSet = new Set((studentIds || []).filter(Boolean));
    return [...candidates.overdue, ...candidates.dueSoon, ...candidates.normal].filter(
      (candidate) => studentIdSet.has(candidate.studentId),
    );
  }

  private async dispatchSchoolNotifications(input: {
    schoolId: string;
    candidates: ReminderCandidate[];
    channels: SchoolNotificationChannel[];
    subject: string;
    message: string;
    type: 'MANUAL' | 'PAYMENT_REMINDER';
    targetType: SchoolTargetType;
    reminderTrigger: ReminderTrigger | null;
    actor?: SchoolNotificationActor;
    dedupeWithinHours?: number;
  }) {
    const [history, school] = await Promise.all([
      this.getSchoolNotificationHistory(input.schoolId),
      this.prisma.school.findUnique({
        where: { id: input.schoolId },
        select: { id: true, name: true },
      }),
    ]);

    if (!school) {
      throw new BadRequestException('Ecole introuvable');
    }

    const batchId = randomUUID();
    const now = new Date();
    const recordsToAppend: SchoolNotificationRecord[] = [];

    for (const candidate of input.candidates) {
      for (const channel of input.channels) {
        if (
          input.reminderTrigger &&
          input.dedupeWithinHours &&
          this.hasRecentDelivery(
            history,
            candidate,
            channel,
            input.reminderTrigger,
            input.dedupeWithinHours,
          )
        ) {
          continue;
        }

        const subject = this.applyTemplate(input.subject, candidate, school.name);
        const message = this.applyTemplate(input.message, candidate, school.name);
        const delivery = await this.deliverSchoolNotification(
          channel,
          candidate,
          subject,
          message,
          school.name,
        );

        recordsToAppend.push({
          id: randomUUID(),
          batchId,
          schoolId: input.schoolId,
          studentId: candidate.studentId,
          studentName: candidate.studentName,
          studentEmail: candidate.studentEmail,
          studentPhone: candidate.studentPhone,
          enrollmentId: candidate.enrollmentId,
          language: candidate.language,
          level: candidate.level,
          sessionName: candidate.sessionName,
          balance: candidate.balance,
          dueDate: candidate.dueDate,
          channel,
          type: input.type,
          targetType: input.targetType,
          reminderTrigger: input.reminderTrigger,
          subject,
          message,
          status: delivery.status,
          error: delivery.error,
          sentAt: now.toISOString(),
          sentByUserId: input.actor?.userId || null,
          sentByEmail: input.actor?.userEmail || null,
        });
      }
    }

    const nextHistory = [...recordsToAppend, ...history].slice(0, 2000);
    await this.saveSchoolNotificationHistory(input.schoolId, nextHistory);

    const summary = {
      total: recordsToAppend.length,
      delivered: recordsToAppend.filter((record) => record.status === 'DELIVERED').length,
      failed: recordsToAppend.filter((record) => record.status === 'FAILED').length,
    };

    if (summary.total > 0) {
      await this.logSchoolNotificationAudit(
        'notifications.school_batch_sent',
        input.schoolId,
        {
          batchId,
          type: input.type,
          targetType: input.targetType,
          reminderTrigger: input.reminderTrigger,
          channels: input.channels,
          summary,
        },
        input.actor,
      );
    }

    return {
      batchId,
      summary,
      records: recordsToAppend,
    };
  }

  private hasRecentDelivery(
    history: SchoolNotificationRecord[],
    candidate: ReminderCandidate,
    channel: SchoolNotificationChannel,
    trigger: ReminderTrigger,
    withinHours: number,
  ) {
    const cutoff = Date.now() - withinHours * 60 * 60 * 1000;
    return history.some((record) => {
      return (
        record.studentId === candidate.studentId &&
        record.enrollmentId === candidate.enrollmentId &&
        record.channel === channel &&
        record.reminderTrigger === trigger &&
        record.status === 'DELIVERED' &&
        new Date(record.sentAt).getTime() >= cutoff
      );
    });
  }

  private async deliverSchoolNotification(
    channel: SchoolNotificationChannel,
    candidate: ReminderCandidate,
    subject: string,
    message: string,
    schoolName: string,
  ) {
    if (channel === 'EMAIL' && !candidate.studentEmail) {
      return { status: 'FAILED' as const, error: 'Email absent' };
    }

    if (channel === 'WHATSAPP' && !candidate.studentPhone) {
      return { status: 'FAILED' as const, error: 'Telephone absent' };
    }

    if (channel === 'EMAIL' && candidate.studentEmail) {
      try {
        await this.mail.queuePaymentReminderEmail({
          to: candidate.studentEmail,
          studentName: candidate.studentName,
          schoolName,
          courseLabel: `${candidate.language} ${candidate.level}${candidate.sessionName ? ` - ${candidate.sessionName}` : ''}`,
          balance: candidate.balance,
          dueDate: candidate.dueDate,
          customMessage: message,
        });
      } catch (error: any) {
        return {
          status: 'FAILED' as const,
          error: error?.message || 'email_send_failed',
        };
      }
    }

    return { status: 'DELIVERED' as const, error: null };
  }

  private applyTemplate(
    template: string,
    candidate: ReminderCandidate,
    schoolName: string,
  ) {
    return template
      .replace(/\[Nom\]/g, candidate.studentName)
      .replace(/\[Langue\]/g, candidate.language)
      .replace(/\[Niveau\]/g, candidate.level)
      .replace(/\[Session\]/g, candidate.sessionName || 'Sans session')
      .replace(/\[MontantReste\]/g, candidate.balance.toLocaleString('fr-FR'))
      .replace(/\[DateEcheance\]/g, new Date(candidate.dueDate).toLocaleDateString('fr-FR'))
      .replace(/\[NomEcole\]/g, schoolName);
  }

  private getDefaultSubject(targetType: SchoolTargetType) {
    switch (targetType) {
      case 'OVERDUE':
        return 'Paiement en retard';
      case 'DUE_SOON':
        return 'Rappel echeance paiement';
      default:
        return 'Notification de votre ecole';
    }
  }

  private getAutomaticSubject(trigger: ReminderTrigger) {
    switch (trigger) {
      case 'J_7':
        return 'Rappel paiement J-7';
      case 'J_3':
        return 'Rappel paiement J-3';
      case 'D_DAY':
        return 'Rappel paiement echeance du jour';
      case 'LATE_7':
        return 'Paiement en retard +7 jours';
      case 'LATE_30':
        return 'Paiement en retard +30 jours';
      default:
        return 'Rappel paiement';
    }
  }

  private getAutomaticMessage(trigger: ReminderTrigger) {
    switch (trigger) {
      case 'J_7':
        return 'Bonjour [Nom], votre paiement pour [Langue] [Niveau] session [Session] arrive a echeance le [DateEcheance]. Montant restant: [MontantReste] FCFA. Merci, [NomEcole].';
      case 'J_3':
        return 'Bonjour [Nom], rappel: votre paiement pour [Langue] [Niveau] session [Session] arrive a echeance le [DateEcheance]. Reste: [MontantReste] FCFA. Merci, [NomEcole].';
      case 'D_DAY':
        return 'Bonjour [Nom], votre echeance de paiement est prevue aujourd hui pour [Langue] [Niveau] session [Session]. Montant restant: [MontantReste] FCFA. Merci, [NomEcole].';
      case 'LATE_7':
        return 'Bonjour [Nom], votre paiement pour [Langue] [Niveau] session [Session] est en retard. Montant restant: [MontantReste] FCFA. Merci de regulariser rapidement. [NomEcole].';
      case 'LATE_30':
        return 'Bonjour [Nom], votre paiement pour [Langue] [Niveau] session [Session] presente un retard important. Montant restant: [MontantReste] FCFA. Merci de contacter [NomEcole] rapidement.';
      default:
        return 'Bonjour [Nom], merci de contacter [NomEcole].';
    }
  }

  private normalizeTarget(data: CreateGlobalNotificationInput) {
    if (data.target) {
      return data.target;
    }

    if (data.targetFilter) {
      try {
        const parsed = JSON.parse(data.targetFilter);
        return {
          roles: Array.isArray(parsed?.roles) ? parsed.roles : undefined,
          schoolIds: Array.isArray(parsed?.schoolIds)
            ? parsed.schoolIds
            : undefined,
        };
      } catch {
        this.logger.warn('Invalid targetFilter JSON, falling back to empty.');
      }
    }

    return {
      roles: data.targetRole ? [data.targetRole] : undefined,
      schoolIds: data.targetSchoolId ? [data.targetSchoolId] : undefined,
    };
  }

  private normalizeSendAt(sendAt?: Date | string) {
    if (!sendAt) return new Date();
    const date = sendAt instanceof Date ? sendAt : new Date(sendAt);
    return Number.isNaN(date.getTime()) ? new Date() : date;
  }

  private normalizeChannels(channels?: string[]) {
    if (!channels || channels.length === 0) {
      return ['IN_APP'];
    }
    return channels;
  }

  private normalizeSchoolChannels(
    channels?: string[],
  ): SchoolNotificationChannel[] {
    const allowed = (channels || []).filter((channel) =>
      ['EMAIL', 'WHATSAPP'].includes(channel),
    ) as SchoolNotificationChannel[];
    return allowed.length > 0 ? allowed : ['EMAIL'];
  }

  private normalizeWebPushPermission(
    permission?: string,
  ): 'default' | 'granted' | 'denied' | 'unsupported' {
    if (
      permission === 'default' ||
      permission === 'granted' ||
      permission === 'denied' ||
      permission === 'unsupported'
    ) {
      return permission;
    }

    return 'default';
  }

  async createGlobal(data: CreateGlobalNotificationInput) {
    const target = this.normalizeTarget(data);
    const sendAt = this.normalizeSendAt(data.sendAt);
    const delay = Math.max(0, sendAt.getTime() - Date.now());
    const channels = this.normalizeChannels(data.channels);

    const globalNotif = await this.prisma.notificationGlobal.create({
      data: {
        title: data.title,
        message: data.message,
        type: data.type || 'INFO',
        priority: data.priority || 'NORMAL',
        channels: JSON.stringify(channels),
        targetFilter: JSON.stringify(target),
        sendAt,
        status: 'SCHEDULED',
        createdBy: data.createdBy,
      },
    });

    if (this.globalNotifQueue) {
      await this.globalNotifQueue.add(
        'process-global-notification',
        { notificationId: globalNotif.id },
        {
          delay,
          jobId: globalNotif.id,
          removeOnComplete: 1000,
          removeOnFail: 1000,
        },
      );
    } else {
      this.logger.warn(
        `BullMQ disabled: global notification ${globalNotif.id} left scheduled without queue worker.`,
      );
    }

    return globalNotif;
  }

  async findGlobal(query?: {
    schoolId?: string;
    role?: string;
    all?: boolean;
  }) {
    if (query?.all) {
      return this.prisma.notificationGlobal.findMany({
        orderBy: { createdAt: 'desc' },
        include: {
          _count: {
            select: { recipients: true },
          },
        },
      });
    }

    const notifications = await this.prisma.notificationGlobal.findMany({
      where: {
        status: { in: ['SENT', 'SENDING'] },
        sendAt: { lte: new Date() },
      },
      orderBy: { sendAt: 'desc' },
    });

    return notifications.filter((n) => {
      let filter: GlobalNotificationTarget = {};
      try {
        filter = n.targetFilter ? JSON.parse(n.targetFilter) : {};
      } catch {
        filter = {};
      }

      const roleMatch =
        !filter.roles || (query?.role && filter.roles.includes(query.role));
      const schoolMatch =
        !filter.schoolIds ||
        (query?.schoolId && filter.schoolIds.includes(query.schoolId));
      return roleMatch && schoolMatch;
    });
  }

  async getGlobalStats(id: string) {
    const [total, sent, read] = await Promise.all([
      this.prisma.notificationGlobalRecipient.count({
        where: { notificationId: id },
      }),
      this.prisma.notificationGlobalRecipient.count({
        where: {
          notificationId: id,
          status: { in: ['SENT', 'READ'] },
        },
      }),
      this.prisma.notificationGlobalRecipient.count({
        where: {
          notificationId: id,
          status: 'READ',
        },
      }),
    ]);

    return { total, sent, read };
  }

  private diffInCalendarDays(from: Date, to: Date) {
    return Math.round((this.startOfDay(to).getTime() - this.startOfDay(from).getTime()) / DAY_MS);
  }

  private startOfDay(date: Date) {
    const next = new Date(date);
    next.setHours(0, 0, 0, 0);
    return next;
  }

  private async getSchoolNotificationConfig(schoolId: string) {
    const config = await this.registry.getJson<SchoolNotificationConfig | null>(
      this.getSchoolConfigKey(schoolId),
      null,
    );

    if (!config) {
      return DEFAULT_SCHOOL_NOTIFICATION_CONFIG;
    }

    return {
      automaticEnabled:
        typeof config.automaticEnabled === 'boolean'
          ? config.automaticEnabled
          : DEFAULT_SCHOOL_NOTIFICATION_CONFIG.automaticEnabled,
      skipIfSentWithinHours:
        typeof config.skipIfSentWithinHours === 'number'
          ? config.skipIfSentWithinHours
          : DEFAULT_SCHOOL_NOTIFICATION_CONFIG.skipIfSentWithinHours,
      triggers: {
        ...DEFAULT_SCHOOL_NOTIFICATION_CONFIG.triggers,
        ...config.triggers,
      },
      webPush: {
        ...DEFAULT_SCHOOL_NOTIFICATION_CONFIG.webPush,
        ...config.webPush,
        categories: {
          ...DEFAULT_SCHOOL_NOTIFICATION_CONFIG.webPush.categories,
          ...config.webPush?.categories,
        },
        permission: this.normalizeWebPushPermission(
          config.webPush?.permission ||
            DEFAULT_SCHOOL_NOTIFICATION_CONFIG.webPush.permission,
        ),
      },
    };
  }

  private async getSchoolNotificationHistory(schoolId: string) {
    return this.registry.getJson<SchoolNotificationRecord[]>(
      this.getSchoolHistoryKey(schoolId),
      [],
    );
  }

  private async saveSchoolNotificationHistory(
    schoolId: string,
    history: SchoolNotificationRecord[],
  ) {
    await this.registry.setJson(
      this.getSchoolHistoryKey(schoolId),
      history,
      'School outbound notifications history',
    );
  }

  private getSchoolConfigKey(schoolId: string) {
    return `school:${schoolId}:notification-config`;
  }

  private getSchoolHistoryKey(schoolId: string) {
    return `school:${schoolId}:student-notifications`;
  }

  private getSchoolWebPushKey(schoolId: string) {
    return `school:${schoolId}:web-push-subscriptions`;
  }

  private async notifySchoolAdmins(
    schoolId: string,
    title: string,
    message: string,
  ) {
    const admins = await this.prisma.user.findMany({
      where: {
        schoolId,
        role: Role.SCHOOL_ADMIN,
      },
      select: { id: true },
    });

    for (const admin of admins) {
      await this.create({
        userId: admin.id,
        title,
        message,
        type: 'INFO',
      });
    }
  }

  private async logSchoolNotificationAudit(
    action: string,
    schoolId: string,
    details: Record<string, unknown>,
    actor?: SchoolNotificationActor,
  ) {
    await this.prisma.auditLog.create({
      data: {
        action,
        entityType: 'Notification',
        entityId: null,
        schoolId,
        userId: actor?.userId || 'SYSTEM',
        userEmail: actor?.userEmail || 'system@linguamanager.local',
        userRole: actor?.userRole || null,
        details: JSON.stringify(details),
      },
    });
  }
}
