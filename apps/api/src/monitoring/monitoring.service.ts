import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { StorageService } from '../storage/storage.service';
import { Socket } from 'node:net';
import * as os from 'os';

type SystemLogFilters = {
  actor?: string;
  action?: string;
  level?: string;
  type?: string;
  schoolId?: string;
  search?: string;
  startDate?: string;
  endDate?: string;
  limit?: number;
};

@Injectable()
export class MonitoringService {
  constructor(
    private prisma: PrismaService,
    private readonly storage: StorageService,
  ) {}

  private prismaAny() {
    return this.prisma as any;
  }

  private async checkTcp(host: string, port: number, timeoutMs = 2000) {
    return new Promise<boolean>((resolve) => {
      const socket = new Socket();
      const onDone = (ok: boolean) => {
        try {
          socket.destroy();
        } catch {
          // ignore
        }
        resolve(ok);
      };

      socket.setTimeout(timeoutMs);
      socket.once('connect', () => onDone(true));
      socket.once('error', () => onDone(false));
      socket.once('timeout', () => onDone(false));
      socket.connect(port, host);
    });
  }

  private async readJsonSetting<T>(key: string, fallback: T): Promise<T> {
    const row = await this.prisma.findPlatformSetting(key);

    if (!row?.value) {
      return fallback;
    }

    try {
      return JSON.parse(row.value) as T;
    } catch {
      return fallback;
    }
  }

  async getHealth() {
    const memory = process.memoryUsage();
    const totalSystemMemory = Math.max(1, os.totalmem());
    const rssPercent = Math.round((memory.rss / totalSystemMemory) * 100);
    const status: any = {
      timestamp: new Date().toISOString(),
      status: 'UP',
      database: 'DOWN',
      redis: 'DOWN',
      storage: 'DOWN',
      email: 'UNCONFIGURED',
      queues:
        process.env.DISABLE_BULLMQ === 'true' || process.env.NODE_ENV === 'test'
          ? 'DISABLED'
          : 'DOWN',
      uptime: process.uptime(),
      memoryPercent: rssPercent,
      loadAverage1m: Number(os.loadavg()[0].toFixed(2)),
    };

    try {
      await this.prisma.$queryRaw`SELECT 1`;
      status.database = 'UP';
    } catch {
      status.database = 'DOWN';
    }

    try {
      const redisHost = process.env.REDIS_HOST || 'localhost';
      const redisPort = parseInt(process.env.REDIS_PORT || '6379', 10);
      const redisUp = await this.checkTcp(redisHost, redisPort);
      status.redis = redisUp ? 'UP' : 'DOWN';
      if (status.queues !== 'DISABLED') {
        status.queues = redisUp ? 'UP' : 'DOWN';
      }
    } catch {
      status.redis = 'DOWN';
      if (status.queues !== 'DISABLED') {
        status.queues = 'DOWN';
      }
    }

    try {
      const storageHealth = await this.storage.healthCheck();
      status.storage = storageHealth.status;
      status.storageProvider = storageHealth.provider;
      status.storageDetails = storageHealth.details || null;
    } catch {
      status.storage = 'DOWN';
    }

    try {
      const [smtpHost, smtpPort] = await Promise.all([
        this.prisma.findPlatformSetting('smtp_host'),
        this.prisma.findPlatformSetting('smtp_port'),
      ]);
      if (!smtpHost?.value) {
        status.email = 'UNCONFIGURED';
      } else {
        const emailUp = await this.checkTcp(smtpHost.value, parseInt(smtpPort?.value || '587', 10), 1500);
        status.email = emailUp ? 'UP' : 'DOWN';
      }
    } catch {
      status.email = 'DOWN';
    }

    if (status.database !== 'UP') {
      status.status = 'CRITICAL';
    } else if (
      [status.redis, status.storage, status.email, status.queues].some((value) => value === 'DOWN')
    ) {
      status.status = 'DEGRADED';
    }

    return status;
  }

  async getMetrics() {
    const memory = process.memoryUsage();
    const totalSystemMemory = Math.max(1, os.totalmem());
    const [
      schools,
      users,
      students,
      backupStatus,
      lastBackupRun,
      lastReminderRun,
      lastSubscriptionRun,
      lastMonthlyReports,
      healthHistory,
      http,
    ] = await Promise.all([
      this.prisma.school.count({ where: { isDeleted: false } }),
      this.prisma.user.count({ where: { isActive: true } }),
      this.prisma.student.count(),
      this.prisma.findPlatformSetting('backup_last_status'),
      this.readJsonSetting('system:backups:last-run', null),
      this.readJsonSetting('system:reminders:last-run', null),
      this.readJsonSetting('system:subscriptions:last-run', null),
      this.readJsonSetting('system:monthly-reports:last-run', null),
      this.readJsonSetting<any[]>('system:health:history', []),
      this.getHttpPerformance(24),
    ]);

    return {
      cpu: {
        usage: process.cpuUsage(),
        loadAverage: os.loadavg(),
      },
      memory: {
        heapUsed: Math.round(memory.heapUsed / 1024 / 1024),
        heapTotal: Math.round(memory.heapTotal / 1024 / 1024),
        rss: Math.round(memory.rss / 1024 / 1024),
        systemTotalMb: Math.round(totalSystemMemory / 1024 / 1024),
        rssPercent: Math.round((memory.rss / totalSystemMemory) * 100),
      },
      uptime: process.uptime(),
      counts: {
        schools,
        users,
        students,
      },
      backup: {
        lastStatus: backupStatus?.value || 'UNKNOWN',
        lastRun: lastBackupRun,
      },
      reminders: {
        lastRun: lastReminderRun,
      },
      subscriptions: {
        lastRun: lastSubscriptionRun,
      },
      monthlyReports: {
        lastRun: lastMonthlyReports,
      },
      healthHistory: {
        count: healthHistory.length,
        latest: healthHistory[0] || null,
      },
      http,
    };
  }

  async getHttpPerformance(hours = 24) {
    const since = new Date(Date.now() - Math.max(1, hours) * 60 * 60 * 1000);
    const slowThresholdMs = 1000;

    try {
      const rows = await this.prismaAny().apiRequestMetric.findMany({
        where: {
          createdAt: { gte: since },
        },
        orderBy: { createdAt: 'desc' },
        take: 5000,
      });

      const metrics = Array.isArray(rows) ? rows : [];
      const slowRows = metrics.filter((item: any) => item.durationMs >= slowThresholdMs);
      const clientErrors = metrics.filter(
        (item: any) => item.statusCode >= 400 && item.statusCode < 500,
      );
      const serverErrors = metrics.filter((item: any) => item.statusCode >= 500);

      const summarizeByRoute = (items: any[]) => {
        const registry = new Map<string, any>();
        for (const item of items) {
          const key = item.routeKey || `${item.method} ${item.path}`;
          const current = registry.get(key) || {
            routeKey: key,
            path: item.path,
            method: item.method,
            count: 0,
            avgDurationMs: 0,
            maxDurationMs: 0,
            lastSeenAt: item.createdAt,
            statuses: {} as Record<string, number>,
          };
          current.count += 1;
          current.avgDurationMs += item.durationMs;
          current.maxDurationMs = Math.max(current.maxDurationMs, item.durationMs);
          current.lastSeenAt =
            new Date(current.lastSeenAt).getTime() > new Date(item.createdAt).getTime()
              ? current.lastSeenAt
              : item.createdAt;
          current.statuses[item.statusCode] = (current.statuses[item.statusCode] || 0) + 1;
          registry.set(key, current);
        }

        return Array.from(registry.values()).map((item) => ({
          ...item,
          avgDurationMs: Math.round(item.avgDurationMs / Math.max(1, item.count)),
        }));
      };

      return {
        hours,
        slowThresholdMs,
        totals: {
          sampled: metrics.length,
          slow: slowRows.length,
          clientErrors: clientErrors.length,
          serverErrors: serverErrors.length,
        },
        topSlowEndpoints: summarizeByRoute(slowRows)
          .sort((left, right) => {
            if (right.avgDurationMs !== left.avgDurationMs) {
              return right.avgDurationMs - left.avgDurationMs;
            }
            return right.count - left.count;
          })
          .slice(0, 10),
        clientErrorEndpoints: summarizeByRoute(clientErrors)
          .sort((left, right) => right.count - left.count)
          .slice(0, 10),
        serverErrorEndpoints: summarizeByRoute(serverErrors)
          .sort((left, right) => right.count - left.count)
          .slice(0, 10),
        recentIncidents: metrics.slice(0, 20),
      };
    } catch (error: any) {
      if (
        error?.code === 'P2021' ||
        `${error?.message || ''}`.includes('does not exist')
      ) {
        return {
          hours,
          slowThresholdMs,
          totals: {
            sampled: 0,
            slow: 0,
            clientErrors: 0,
            serverErrors: 0,
          },
          topSlowEndpoints: [],
          clientErrorEndpoints: [],
          serverErrorEndpoints: [],
          recentIncidents: [],
        };
      }
      throw error;
    }
  }

  async getHealthHistory(limit = 48) {
    const history = await this.readJsonSetting<any[]>('system:health:history', []);
    return history.slice(0, Math.max(1, Math.min(limit, 500)));
  }

  private classifyLevel(action?: string) {
    const normalized = String(action || '').toUpperCase();
    if (
      normalized.includes('FAILED') ||
      normalized.includes('ERROR') ||
      normalized.includes('DENIED') ||
      normalized.includes('BLOCKED')
    ) {
      return 'ERROR';
    }
    if (
      normalized.includes('WARN') ||
      normalized.includes('EXPIRED') ||
      normalized.includes('SUSPENDED')
    ) {
      return 'WARNING';
    }
    return 'INFO';
  }

  private classifyType(action?: string, actorType?: string) {
    const normalized = String(action || '').toUpperCase();
    const actor = String(actorType || '').toUpperCase();

    if (normalized.includes('WEBHOOK')) return 'WEBHOOK';
    if (normalized.includes('BACKUP')) return 'BACKUP';
    if (normalized.includes('SUPPORT')) return 'SUPPORT';
    if (normalized.includes('AUTH') || normalized.includes('SECURITY')) return 'AUTH';
    if (normalized.includes('PAYMENT') || normalized.includes('TRANSACTION')) {
      return 'PAYMENT';
    }
    if (normalized.includes('SUBSCRIPTION') || normalized.includes('PLAN')) {
      return 'BILLING';
    }
    if (actor === 'CRON' || actor === 'SYSTEM') return 'SYSTEM';
    return 'AUDIT';
  }

  private addClassification(log: any) {
    return {
      ...log,
      level: this.classifyLevel(log.action),
      type: this.classifyType(log.action, log.actorType),
    };
  }

  async getSystemLogs(filters?: SystemLogFilters) {
    const {
      actor,
      action,
      level,
      type,
      schoolId,
      search,
      startDate,
      endDate,
      limit = 50,
    } = filters || {};

    const where: any = {};
    if (actor) where.actorType = actor;
    if (action) where.action = action;
    if (schoolId) where.schoolId = schoolId;
    if (search) {
      where.OR = [
        { action: { contains: search, mode: 'insensitive' } },
        { userEmail: { contains: search, mode: 'insensitive' } },
        { details: { contains: search, mode: 'insensitive' } },
      ];
    }
    if (startDate || endDate) {
      where.createdAt = {};
      if (startDate) where.createdAt.gte = new Date(startDate);
      if (endDate) where.createdAt.lte = new Date(endDate);
    }

    if (!actor) {
      where.actorType = { in: ['SYSTEM', 'CRON', 'IMPERSONATION'] };
    }

    const logs = await this.prisma.auditLog.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      take: limit,
      include: {
        school: { select: { name: true } },
      },
    });

    let enriched = logs.map((log) => this.addClassification(log));
    if (level) {
      enriched = enriched.filter((log) => log.level === level.toUpperCase());
    }
    if (type) {
      enriched = enriched.filter((log) => log.type === type.toUpperCase());
    }

    return enriched;
  }

  async exportSystemLogs(filters?: SystemLogFilters, format: 'csv' | 'json' = 'csv') {
    const logs = await this.getSystemLogs({ ...(filters || {}), limit: 10000 });

    if (format === 'json') {
      return {
        generatedAt: new Date().toISOString(),
        count: logs.length,
        logs,
      };
    }

    const header =
      'timestamp,level,type,actor,action,userEmail,school,details\n';
    const rows = logs
      .map((log) => {
        const safe = (value: unknown) =>
          `"${String(value ?? '')
            .replace(/"/g, '""')
            .replace(/\r?\n/g, ' ')}"`;
        return [
          safe(log.createdAt),
          safe(log.level),
          safe(log.type),
          safe(log.actorType),
          safe(log.action),
          safe(log.userEmail),
          safe(log.school?.name || 'GLOBAL'),
          safe(log.details || ''),
        ].join(',');
      })
      .join('\n');

    return `${header}${rows}\n`;
  }
}
