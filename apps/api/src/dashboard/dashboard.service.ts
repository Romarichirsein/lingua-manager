import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { SubscriptionStatus } from '@prisma/client';
import { LEGACY_SUCCESS_TRANSACTION_STATUSES } from '../common/transactions/transaction-status.util';
import { MonitoringService } from '../monitoring/monitoring.service';
import { AlertRulesService } from './alert-rules.service';

type DashboardAlertSeverity = 'critical' | 'warning' | 'info' | 'success';
type DashboardAlertCategory =
  | 'system'
  | 'subscription'
  | 'support'
  | 'task'
  | 'notification';

type DashboardAlertItem = {
  id: string;
  severity: DashboardAlertSeverity;
  category: DashboardAlertCategory;
  title: string;
  message: string;
  timestamp: string;
  href?: string;
  source?: string;
  metadata?: Record<string, unknown>;
};

type TaskRunSummary = {
  startedAt?: string;
  completedAt?: string;
  durationMs?: number;
  total?: number;
  success?: number;
  failed?: number;
  skipped?: number;
  archived?: number;
  deleted?: number;
  details?: Record<string, unknown>;
};

@Injectable()
export class DashboardService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly monitoringService: MonitoringService,
    private readonly alertRulesService: AlertRulesService,
  ) {}

  async getSuperAdminStats(period = '30d') {
    const successStatuses = [...LEGACY_SUCCESS_TRANSACTION_STATUSES];
    const periodRange = this.resolvePeriodRange(period);
    const alertRules = await this.alertRulesService.getAlertRuleMap();
    const now = new Date();
    const startOfCurrentMonth = new Date(now.getFullYear(), now.getMonth(), 1);
    const startOfLastMonth = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    const endOfLastMonth = new Date(now.getFullYear(), now.getMonth(), 0);

    console.time('[DASHBOARD] Part 1 (Basic counts/MRR)');
    const [
      totalSchools,
      activeSchools,
      trialSchools,
      expiredSchools,
      schoolsThisMonth,
      schoolsLastMonth,
      mrrResult,
      mrrLastMonthResult,
    ] = await Promise.all([
      this.prisma.school.count({ where: { isDeleted: false } }),
      this.prisma.school.count({
        where: {
          isDeleted: false,
          subscriptionStatus: SubscriptionStatus.ACTIVE,
        },
      }),
      this.prisma.school.count({
        where: {
          isDeleted: false,
          subscriptionStatus: SubscriptionStatus.TRIAL,
        },
      }),
      this.prisma.school.count({
        where: {
          isDeleted: false,
          subscriptionStatus: SubscriptionStatus.EXPIRED,
        },
      }),
      this.prisma.school.count({ where: { isDeleted: false, createdAt: { gte: startOfCurrentMonth } } }),
      this.prisma.school.count({
        where: {
          isDeleted: false,
          createdAt: { gte: startOfLastMonth, lte: endOfLastMonth },
        },
      }),
      this.calculateMRR(),
      this.calculateMRR(startOfLastMonth, endOfLastMonth),
    ]);
    console.timeEnd('[DASHBOARD] Part 1 (Basic counts/MRR)');

    console.time('[DASHBOARD] Part 2 (Churn)');
    const churnThisMonth = await this.prisma.school.count({
      where: {
        subscriptionStatus: SubscriptionStatus.EXPIRED,
        updatedAt: { gte: startOfCurrentMonth },
      },
    });

    const churnLastMonth = await this.prisma.school.count({
      where: {
        subscriptionStatus: SubscriptionStatus.EXPIRED,
        updatedAt: { gte: startOfLastMonth, lt: startOfCurrentMonth },
      },
    });

    const activeSchoolsLastMonth = await this.prisma.school.count({
      where: {
        isDeleted: false,
        subscriptionStatus: SubscriptionStatus.ACTIVE,
        createdAt: { lt: startOfCurrentMonth },
      },
    });
    console.timeEnd('[DASHBOARD] Part 2 (Churn)');

    const churnRate = activeSchoolsLastMonth > 0
      ? Math.round((churnThisMonth / activeSchoolsLastMonth) * 1000) / 10
      : 0;

    const churnRateLastMonth = (activeSchoolsLastMonth - schoolsLastMonth) > 0
      ? Math.round((churnLastMonth / (activeSchoolsLastMonth - schoolsLastMonth)) * 1000) / 10
      : 0;

    const churnVariation = this.getVariation(churnRate, churnRateLastMonth);

    console.time('[DASHBOARD] Part 3 (Complexity Queries)');
    const [
      totalStudents,
      activeStudents,
      validatedRevenue,
      pendingRevenue,
      pendingRequests,
      failedTransactions,
      expiringSchoolsData,
      urgentPendingRequests,
      periodRevenueAgg,
      trialsEndedInPeriod,
      convertedFromTrialsInPeriod,
      topSchoolsByStudents,
      dailyActivity,
      monthlyRevenue,
      planDistribution,
      monthlySignups,
    ] = await Promise.all([
      this.prisma.student.count({ where: { school: { isDeleted: false } } }),
      this.prisma.student.count({
        where: { school: { isDeleted: false }, status: 'ACTIVE' },
      }),
      this.prisma.paymentTransaction.aggregate({
        _sum: { amount: true },
        where: { status: { in: successStatuses } },
      }),
      this.prisma.paymentTransaction.aggregate({
        _sum: { amount: true },
        where: { status: 'PENDING' },
      }),
      this.prisma.renewalRequest.count({ where: { status: 'PENDING' } }),
      this.prisma.paymentTransaction.count({ where: { status: 'FAILED' } }),
      this.getExpiringSchools(
        now,
        alertRules.subscriptions_expiring?.enabled
          ? alertRules.subscriptions_expiring.warningThreshold
          : 0,
      ),
      this.getUrgentPendingRequests(
        alertRules.renewal_requests?.enabled
          ? alertRules.renewal_requests.warningThreshold
          : 0,
      ),
      this.prisma.paymentTransaction.aggregate({
        _sum: { amount: true },
        where: {
          status: { in: successStatuses },
          createdAt: { gte: periodRange.start, lte: periodRange.end },
        },
      }),
      this.prisma.school.count({
        where: {
          isDeleted: false,
          trialEndsAt: { gte: periodRange.start, lte: periodRange.end },
        },
      }),
      this.prisma.school.count({
        where: {
          isDeleted: false,
          subscriptionStatus: SubscriptionStatus.ACTIVE,
          subscriptionStart: { gte: periodRange.start, lte: periodRange.end },
        },
      }),
      this.getTopSchoolsByStudents(),
      this.getDailyActivity(periodRange.start, periodRange.end),
      this.getMonthlyRevenue(),
      this.getPlanDistribution(),
      this.getMonthlySignups(),
    ]);
    console.timeEnd('[DASHBOARD] Part 3 (Complexity Queries)');

    const revenueThisMonth = (monthlyRevenue as any[])[monthlyRevenue.length - 1]?.revenue || 0;

    const mrr = mrrResult;
    const mrrLastMonth = mrrLastMonthResult;
    const mrrVariation = this.getVariation(mrr, mrrLastMonth);
    const conversionRate =
      trialsEndedInPeriod > 0
        ? Math.round((convertedFromTrialsInPeriod / trialsEndedInPeriod) * 1000) /
          10
        : 0;
    const periodRevenue = periodRevenueAgg._sum.amount || 0;

    return {
      updatedAt: now.toISOString(),
      autoRefreshSeconds: 60,
      period: periodRange.key,
      periodStart: periodRange.start,
      periodEnd: periodRange.end,
      totalSchools,
      activeSchools,
      trialSchools,
      expiredSuspendedSchools: expiredSchools,
      newSchoolsThisMonth: schoolsThisMonth,
      newSchoolsLastMonth: schoolsLastMonth,
      occupancyRate:
        totalSchools > 0 ? Math.round((activeSchools / totalSchools) * 100) : 0,
      totalStudents,
      activeStudents,
      validatedRevenue: validatedRevenue._sum.amount || 0,
      pendingRevenue: pendingRevenue._sum.amount || 0,
      failedTransactions,
      revenueThisMonth,
      periodRevenue,
      pendingRequests,
      mrr,
      mrrVariation,
      arr: mrr * 12,
      churnRate,
      churnVariation,
      churnThisMonth,
      conversionTrialToPaid: conversionRate,
      trialsEndedInPeriod,
      convertedFromTrialsInPeriod,
      topSchoolsByStudents,
      charts: {
        monthlyRevenue,
        planDistribution,
        monthlySignups,
        dailyActivity,
      },
      alerts: {
        expiringSchools: expiringSchoolsData,
        urgentPendingRequests,
      },
      recentActivity: await this.prisma.auditLog.findMany({
        orderBy: { createdAt: 'desc' },
        take: 10,
        include: { school: { select: { name: true } } },
      }),
    };
  }

  async getSuperAdminAnalytics(period = '30d') {
    const periodRange = this.resolvePeriodRange(period);
    const [
      stats,
      health,
      totalUsers,
      activeUsers30d,
      activeUsers7d,
      loginCount30d,
      loginCount7d,
      supportOpen,
      supportInProgress,
      supportCritical,
      acquisitionChannels,
      subscriptionStatusTimeline,
      paymentSuccessRate,
      cityDistribution,
      schools,
    ] = await Promise.all([
      this.getSuperAdminStats(period),
      this.monitoringService.getHealth(),
      this.prisma.user.count(),
      this.prisma.user.count({
        where: {
          isActive: true,
          lastLoginAt: { gte: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000) },
        },
      }),
      this.prisma.user.count({
        where: {
          isActive: true,
          lastLoginAt: { gte: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000) },
        },
      }),
      this.prisma.loginLog.count({
        where: {
          success: true,
          createdAt: { gte: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000) },
        },
      }),
      this.prisma.loginLog.count({
        where: {
          success: true,
          createdAt: { gte: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000) },
        },
      }),
      this.prisma.supportTicket.count({
        where: { status: { in: ['NEW', 'IN_PROGRESS'] as any } },
      }),
      this.prisma.supportTicket.count({
        where: { status: 'IN_PROGRESS' as any },
      }),
      this.prisma.supportTicket.count({
        where: {
          priority: { in: ['CRITICAL', 'HIGH'] as any },
          status: { in: ['NEW', 'IN_PROGRESS'] as any },
        },
      }),
      this.getAcquisitionChannels(),
      this.getSubscriptionStatusOverTime(),
      this.getPaymentSuccessRate(),
      this.getCityDistribution(),
      this.getSchoolPerformance(periodRange.start, periodRange.end),
    ]);

    return {
      updatedAt: new Date().toISOString(),
      autoRefreshSeconds: 60,
      period: stats.period,
      periodStart: stats.periodStart,
      periodEnd: stats.periodEnd,
      summary: {
        schools: {
          total: stats.totalSchools,
          active: stats.activeSchools,
          trial: stats.trialSchools,
          expiredOrSuspended: stats.expiredSuspendedSchools,
          newThisMonth: stats.newSchoolsThisMonth,
        },
        users: {
          total: totalUsers,
          active30d: activeUsers30d,
          active7d: activeUsers7d,
          loginCount30d,
          loginCount7d,
        },
        students: {
          total: stats.totalStudents,
          active: stats.activeStudents,
        },
        subscriptions: {
          mrr: stats.mrr,
          arr: stats.arr,
          conversionTrialToPaid: stats.conversionTrialToPaid,
          churnRate: stats.churnRate,
          pendingRequests: stats.pendingRequests,
          expiringSoon: stats.alerts?.expiringSchools?.length || 0,
          urgentRenewals: stats.alerts?.urgentPendingRequests?.length || 0,
        },
      },
      finance: {
        mrr: stats.mrr,
        arr: stats.arr,
        validatedRevenue: stats.validatedRevenue,
        pendingRevenue: stats.pendingRevenue,
        periodRevenue: stats.periodRevenue,
        revenueThisMonth: stats.revenueThisMonth,
        averageTransactionValue:
          paymentSuccessRate.success > 0
            ? Math.round((stats.periodRevenue || 0) / paymentSuccessRate.success)
            : 0,
        paymentSuccessRate,
      },
      support: {
        open: supportOpen,
        inProgress: supportInProgress,
        criticalOrHigh: supportCritical,
      },
      health,
      charts: {
        monthlyRevenue: stats.charts.monthlyRevenue,
        monthlySignups: stats.charts.monthlySignups,
        planDistribution: stats.charts.planDistribution,
        dailyActivity: stats.charts.dailyActivity,
        acquisitionChannels,
        subscriptionStatusTimeline,
        cityDistribution,
      },
      schools,
      recentActivity: stats.recentActivity.slice(0, 8),
      alerts: stats.alerts,
    };
  }

  async getSchoolStats(schoolId: string, period = '30d') {
    const periodRange = this.resolvePeriodRange(period);
    const now = new Date();
    const startOfCurrentMonth = new Date(now.getFullYear(), now.getMonth(), 1);
    const startOfLastMonth = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    const endOfLastMonth = new Date(now.getFullYear(), now.getMonth(), 0);

    const [
      activeStudents,
      activeStudentsLastMonth,
      newEnrollments,
      newEnrollmentsLastMonth,
      revenueCollected,
      revenueCollectedLastMonth,
      totalToCollect,
      school,
      revenueHistory,
      enrollmentHistory,
      languageDistribution,
      levelDistribution,
      dailyActivity,
      activeSessions,
      teacherDistribution,
    ] = await Promise.all([
      this.prisma.student.count({
        where: { schoolId, status: 'ACTIVE', enrollments: { some: { status: 'EN_COURS' } } },
      }),
      this.prisma.student.count({
        where: { schoolId, status: 'ACTIVE', createdAt: { lt: startOfCurrentMonth } },
      }),
      this.prisma.enrollment.count({
        where: { schoolId, registrationDate: { gte: startOfCurrentMonth } },
      }),
      this.prisma.enrollment.count({
        where: { schoolId, registrationDate: { gte: startOfLastMonth, lte: endOfLastMonth } },
      }),
      this.prisma.payment.aggregate({
        where: { student: { schoolId }, status: 'COMPLETED', date: { gte: startOfCurrentMonth } },
        _sum: { amount: true },
      }),
      this.prisma.payment.aggregate({
        where: { student: { schoolId }, status: 'COMPLETED', date: { gte: startOfLastMonth, lte: endOfLastMonth } },
        _sum: { amount: true },
      }),
      this.prisma.enrollment.aggregate({
        where: { schoolId, status: 'EN_COURS' },
        _sum: { balance: true },
      }),
      this.prisma.school.findUnique({
        where: { id: schoolId },
        include: { plan: true },
      }),
      this.getSchoolRevenueHistory(schoolId),
      this.getSchoolEnrollmentHistory(schoolId),
      this.getLanguageDistribution(schoolId),
      this.getLevelDistribution(schoolId),
      this.getSchoolDailyActivity(schoolId, periodRange.start, periodRange.end),
      this.getActiveSessions(schoolId),
      this.getTeacherDistribution(schoolId),
    ]);

    return {
      kpis: {
        activeStudents: {
          value: activeStudents,
          variation: this.getVariation(activeStudents, activeStudentsLastMonth),
        },
        newEnrollments: {
          value: newEnrollments,
          variation: this.getVariation(newEnrollments, newEnrollmentsLastMonth),
        },
        revenueCollected: {
          value: revenueCollected._sum.amount || 0,
          variation: this.getVariation(revenueCollected._sum.amount || 0, revenueCollectedLastMonth._sum.amount || 0),
        },
        balanceToCollect: {
          value: totalToCollect._sum.balance || 0,
        },
        subscription: {
          plan: school?.plan?.name || 'Gratuit',
          status: school?.subscriptionStatus || 'TRIAL',
          daysLeft: school?.subscriptionEnd 
            ? Math.ceil((new Date(school.subscriptionEnd).getTime() - now.getTime()) / (1000 * 3600 * 24))
            : 0,
        },
      },
      charts: {
        revenueHistory,
        enrollmentHistory,
        languageDistribution,
        levelDistribution,
        dailyActivity,
        teacherDistribution,
      },
      activeSessions,
    };
  }

  private async getSchoolRevenueHistory(schoolId: string) {
    const now = new Date();
    const queries: Promise<any>[] = [];
    for (let i = 5; i >= 0; i--) {
      const start = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const end = new Date(now.getFullYear(), now.getMonth() - i + 1, 0, 23, 59, 59, 999);
      queries.push(
        this.prisma.payment.aggregate({
          where: { student: { schoolId }, status: 'COMPLETED', date: { gte: start, lte: end } },
          _sum: { amount: true },
        }).then(agg => ({
          month: start.toLocaleString('fr-FR', { month: 'short' }),
          revenue: agg._sum.amount || 0,
        }))
      );
    }
    return Promise.all(queries);
  }

  private async getSchoolEnrollmentHistory(schoolId: string) {
    const now = new Date();
    const queries: Promise<any>[] = [];
    for (let i = 5; i >= 0; i--) {
      const start = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const end = new Date(now.getFullYear(), now.getMonth() - i + 1, 0, 23, 59, 59, 999);
      queries.push(
        this.prisma.enrollment.count({
          where: { schoolId, registrationDate: { gte: start, lte: end } },
        }).then(count => ({
          month: start.toLocaleString('fr-FR', { month: 'short' }),
          count,
        }))
      );
    }
    return Promise.all(queries);
  }

  private async getLanguageDistribution(schoolId: string) {
    const grouped = await this.prisma.enrollment.groupBy({
      by: ['language'],
      where: { schoolId, status: 'EN_COURS' },
      _count: { language: true },
    });
    return grouped.map(g => ({ name: g.language, value: g._count.language }));
  }

  private async getLevelDistribution(schoolId: string) {
    const grouped = await this.prisma.enrollment.groupBy({
      by: ['level'],
      where: { schoolId, status: 'EN_COURS' },
      _count: { level: true },
    });
    return grouped.map(g => ({ name: g.level, value: g._count.level }));
  }

  private async getSchoolDailyActivity(schoolId: string, start: Date, end: Date) {
    const cursor = new Date(start);
    const queries: Promise<any>[] = [];
    while (cursor <= end) {
      const dStart = new Date(cursor);
      dStart.setHours(0, 0, 0, 0);
      const dEnd = new Date(cursor);
      dEnd.setHours(23, 59, 59, 999);
      
      const dayStr = dStart.toISOString().slice(0, 10);
      queries.push(
        Promise.all([
          this.prisma.student.count({ where: { schoolId, createdAt: { gte: dStart, lte: dEnd } } }),
          this.prisma.enrollment.count({ where: { schoolId, createdAt: { gte: dStart, lte: dEnd } } }),
          this.prisma.payment.count({ where: { student: { schoolId }, createdAt: { gte: dStart, lte: dEnd } } }),
        ]).then(([students, enrollments, payments]) => ({
          day: dayStr,
          students,
          enrollments,
          payments,
        }))
      );
      cursor.setDate(cursor.getDate() + 1);
    }
    return Promise.all(queries);
  }

  private async getActiveSessions(schoolId: string) {
    return this.prisma.session.findMany({
      where: { schoolId, endDate: { gte: new Date() } },
      orderBy: { startDate: 'asc' },
      include: {
        _count: { select: { enrollments: true } },
      },
      take: 5,
    });
  }

  private async getTeacherDistribution(schoolId: string) {
    const grouped = await this.prisma.student.groupBy({
      by: ['teacher'],
      where: { schoolId, teacher: { not: null } },
      _count: { teacher: true },
      orderBy: { _count: { teacher: 'desc' } },
    });
    return grouped
      .filter((g) => g.teacher)
      .map((g) => ({ name: g.teacher as string, value: g._count.teacher }));
  }

  private resolvePeriodRange(period: string) {
    const now = new Date();
    const key = ['7d', '30d', '90d', '12m'].includes(period) ? period : '30d';
    const start = new Date(now);

    if (key === '7d') {
      start.setDate(start.getDate() - 7);
    } else if (key === '30d') {
      start.setDate(start.getDate() - 30);
    } else if (key === '90d') {
      start.setDate(start.getDate() - 90);
    } else {
      start.setMonth(start.getMonth() - 12);
    }

    return { key, start, end: now };
  }

  private async getExpiringSchools(now: Date, warningThresholdDays = 5) {
    if (warningThresholdDays <= 0) {
      return [];
    }

    const fiveDaysFromNow = new Date();
    fiveDaysFromNow.setDate(now.getDate() + warningThresholdDays);
    return this.prisma.school.findMany({
      where: {
        subscriptionStatus: { in: ['ACTIVE', 'TRIAL'] as any },
        subscriptionEnd: { lte: fiveDaysFromNow, gte: now },
      },
      include: { plan: true },
      take: 5,
    });
  }

  private async getUrgentPendingRequests(warningThresholdHours = 24) {
    if (warningThresholdHours <= 0) {
      return [];
    }

    const twentyFourHoursAgo = new Date();
    twentyFourHoursAgo.setHours(
      twentyFourHoursAgo.getHours() - warningThresholdHours,
    );
    return this.prisma.renewalRequest.findMany({
      where: { status: 'PENDING', requestedAt: { lte: twentyFourHoursAgo } },
      include: { school: true, plan: true },
      take: 5,
    });
  }

  private getVariation(current: number, previous: number): number {
    if (previous === 0) return current > 0 ? 100 : 0;
    return Math.round(((current - previous) / previous) * 100);
  }

  private async calculateMRR(start?: Date, end?: Date) {
    const activeSchools = await this.prisma.school.findMany({
      where: {
        subscriptionStatus: SubscriptionStatus.ACTIVE,
        ...(start && end ? { createdAt: { lte: end } } : {}),
      },
      include: { plan: true },
    });

    return activeSchools.reduce((sum, school) => {
      return sum + (school.plan?.priceMonth || 0);
    }, 0);
  }

  private async getMonthlyRevenue(): Promise<{ month: string, revenue: number }[]> {
    const successStatuses = [...LEGACY_SUCCESS_TRANSACTION_STATUSES];
    const now = new Date();
    const queries: Promise<{ month: string, revenue: number }>[] = [];
    for (let i = 11; i >= 0; i--) {
      const start = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const end = new Date(now.getFullYear(), now.getMonth() - i + 1, 0, 23, 59, 59, 999);
      queries.push(
        this.prisma.paymentTransaction.aggregate({
          _sum: { amount: true },
          where: { status: { in: successStatuses }, createdAt: { gte: start, lte: end } },
        }).then(agg => ({
          month: start.toLocaleString('fr-FR', { month: 'short', year: '2-digit' }),
          revenue: agg._sum?.amount || 0,
        }))
      );
    }
    return Promise.all(queries);
  }

  private async getPlanDistribution() {
    const plans = await this.prisma.plan.findMany({
      include: { _count: { select: { schools: true } } },
    });
    return plans.map((p) => ({
      name: p.name,
      value: p._count.schools,
    }));
  }

  private async getMonthlySignups(): Promise<{ month: string, schools: number }[]> {
    const now = new Date();
    const queries: Promise<{ month: string, schools: number }>[] = [];
    for (let i = 11; i >= 0; i--) {
      const start = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const end = new Date(now.getFullYear(), now.getMonth() - i + 1, 0, 23, 59, 59, 999);
      queries.push(
        this.prisma.school.count({
          where: { isDeleted: false, createdAt: { gte: start, lte: end } },
        }).then(count => ({
          month: start.toLocaleString('fr-FR', { month: 'short', year: '2-digit' }),
          schools: count,
        }))
      );
    }
    return Promise.all(queries);
  }

  private async getTopSchoolsByStudents(limit = 10) {
    const grouped = await this.prisma.student.groupBy({
      by: ['schoolId'],
      _count: { schoolId: true },
      orderBy: { _count: { schoolId: 'desc' } },
      take: limit,
    });

    const schools = await this.prisma.school.findMany({
      where: { id: { in: grouped.map((g) => g.schoolId) } },
      select: {
        id: true,
        name: true,
        code: true,
        plan: { select: { name: true } },
      },
    });

    const schoolsById = new Map(schools.map((s) => [s.id, s]));
    return grouped.map((item) => {
      const school = schoolsById.get(item.schoolId);
      return {
        schoolId: item.schoolId,
        name: school?.name || 'Unknown',
        code: school?.code || 'N/A',
        plan: school?.plan?.name || 'N/A',
        students: item._count.schoolId,
      };
    });
  }

  private async getDailyActivity(start: Date, end: Date) {
    const cursor = new Date(start);
    const dayQueries: Promise<{ day: string, students: number, payments: number, logins: number }>[] = [];

    while (cursor <= end) {
      const dayStart = new Date(cursor);
      dayStart.setHours(0, 0, 0, 0);
      const dayEnd = new Date(cursor);
      dayEnd.setHours(23, 59, 59, 999);
      const dayStr = dayStart.toISOString().slice(0, 10);
      
      dayQueries.push(
        Promise.all([
          this.prisma.student.count({ where: { createdAt: { gte: dayStart, lte: dayEnd } } }),
          this.prisma.paymentTransaction.count({ where: { createdAt: { gte: dayStart, lte: dayEnd } } }),
          this.prisma.loginLog.count({ where: { createdAt: { gte: dayStart, lte: dayEnd }, success: true } }),
        ]).then(([students, payments, logins]) => ({
          day: dayStr,
          students,
          payments,
          logins,
        }))
      );
      cursor.setDate(cursor.getDate() + 1);
    }
    return Promise.all(dayQueries);
  }

  private async getCityDistribution(limit = 8) {
    const rows = await this.prisma.school.groupBy({
      by: ['city'],
      where: {
        isDeleted: false,
        city: { not: null },
      },
      _count: { _all: true },
      orderBy: { _count: { city: 'desc' } },
      take: limit,
    });

    return rows.map((row) => ({
      name: row.city || 'Non renseignee',
      value: row._count._all,
    }));
  }

  private async getSchoolPerformance(start: Date, end: Date, limit = 15) {
    const successStatuses = [...LEGACY_SUCCESS_TRANSACTION_STATUSES];

    const [schools, activeStudents, activeUsers, newStudents, revenueRows] =
      await Promise.all([
        this.prisma.school.findMany({
          where: { isDeleted: false },
          include: {
            plan: {
              select: {
                name: true,
                priceMonth: true,
              },
            },
            users: {
              select: {
                id: true,
                isActive: true,
                lastLoginAt: true,
              },
            },
            _count: {
              select: {
                students: true,
                users: true,
                enrollments: true,
              },
            },
          },
        }),
        this.prisma.student.groupBy({
          by: ['schoolId'],
          where: { status: 'ACTIVE' },
          _count: { schoolId: true },
        }),
        this.prisma.user.groupBy({
          by: ['schoolId'],
          where: {
            schoolId: { not: null },
            isActive: true,
          },
          _count: { schoolId: true },
        }),
        this.prisma.student.groupBy({
          by: ['schoolId'],
          where: {
            createdAt: { gte: start, lte: end },
          },
          _count: { schoolId: true },
        }),
        this.prisma.paymentTransaction.groupBy({
          by: ['schoolId'],
          where: {
            status: { in: successStatuses },
            createdAt: { gte: start, lte: end },
          },
          _sum: { amount: true },
        }),
      ]);

    const activeStudentsMap = new Map(
      activeStudents.map((row) => [row.schoolId, row._count.schoolId]),
    );
    const activeUsersMap = new Map(
      activeUsers
        .filter((row) => row.schoolId)
        .map((row) => [row.schoolId as string, row._count.schoolId]),
    );
    const newStudentsMap = new Map(
      newStudents.map((row) => [row.schoolId, row._count.schoolId]),
    );
    const revenueMap = new Map(
      revenueRows.map((row) => [row.schoolId, row._sum.amount || 0]),
    );

    return schools
      .map((school) => {
        const totalStudents = school._count.students || 0;
        const totalUsers = school._count.users || 0;
        const activeStudentCount = activeStudentsMap.get(school.id) || 0;
        const activeUserCount =
          activeUsersMap.get(school.id) ||
          school.users.filter((user) => user.isActive).length;
        const newStudentsPeriod = newStudentsMap.get(school.id) || 0;
        const revenuePeriod = revenueMap.get(school.id) || 0;
        const lastLoginAt = school.users
          .map((user) => user.lastLoginAt)
          .filter(Boolean)
          .sort((left, right) => {
            return (
              new Date(right as Date).getTime() - new Date(left as Date).getTime()
            );
          })[0];
        const engagementScore = this.calculateSchoolEngagementScore({
          totalStudents,
          activeStudentCount,
          totalUsers,
          activeUserCount,
          newStudentsPeriod,
          revenuePeriod,
          lastActivityAt: school.lastActivityAt,
        });

        return {
          id: school.id,
          name: school.name,
          city: school.city || 'N/A',
          plan: school.plan?.name || 'Sans plan',
          subscriptionStatus: school.subscriptionStatus,
          subscriptionEnd: school.subscriptionEnd,
          totalStudents,
          activeStudents: activeStudentCount,
          totalUsers,
          activeUsers: activeUserCount,
          enrollments: school._count.enrollments || 0,
          revenuePeriod,
          mrr:
            school.subscriptionStatus === SubscriptionStatus.ACTIVE
              ? school.plan?.priceMonth || 0
              : 0,
          newStudentsPeriod,
          lastActivityAt: school.lastActivityAt,
          lastLoginAt: lastLoginAt || null,
          engagementScore,
          engagementLevel:
            engagementScore >= 75
              ? 'high'
              : engagementScore >= 45
                ? 'medium'
                : 'low',
        };
      })
      .sort((left, right) => {
        if (right.revenuePeriod !== left.revenuePeriod) {
          return right.revenuePeriod - left.revenuePeriod;
        }
        if (right.engagementScore !== left.engagementScore) {
          return right.engagementScore - left.engagementScore;
        }
        return right.activeStudents - left.activeStudents;
      })
      .slice(0, limit);
  }

  private calculateSchoolEngagementScore(input: {
    totalStudents: number;
    activeStudentCount: number;
    totalUsers: number;
    activeUserCount: number;
    newStudentsPeriod: number;
    revenuePeriod: number;
    lastActivityAt?: Date | null;
  }) {
    const studentHealth =
      input.totalStudents > 0
        ? (input.activeStudentCount / input.totalStudents) * 35
        : 0;
    const userHealth =
      input.totalUsers > 0
        ? (input.activeUserCount / input.totalUsers) * 25
        : input.activeUserCount > 0
          ? 25
          : 0;
    const growthSignal = Math.min(input.newStudentsPeriod * 3, 20);
    const revenueSignal = input.revenuePeriod > 0 ? 10 : 0;
    const lastActivityAgeDays = input.lastActivityAt
      ? Math.max(
          0,
          Math.round(
            (Date.now() - new Date(input.lastActivityAt).getTime()) /
              (1000 * 60 * 60 * 24),
          ),
        )
      : 30;
    const recencySignal = Math.max(0, 10 - Math.min(lastActivityAgeDays, 10));

    return Math.round(
      Math.min(
        100,
        studentHealth + userHealth + growthSignal + revenueSignal + recencySignal,
      ),
    );
  }

  private async getAcquisitionChannels() {
    const channels = await this.prisma.school.groupBy({
      by: ['acquisitionChannel'],
      _count: { _all: true },
      where: { isDeleted: false },
    });
    return channels.map((c) => ({
      name: c.acquisitionChannel || 'AUTRE',
      value: c._count._all,
    }));
  }

  private async getSubscriptionStatusOverTime() {
    const now = new Date();
    const queries: Promise<{ month: string, active: number, trial: number, expired: number }>[] = [];
    for (let i = 5; i >= 0; i--) {
      const start = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const end = new Date(now.getFullYear(), now.getMonth() - i + 1, 0, 23, 59, 59, 999);

      queries.push(
        Promise.all([
          this.prisma.school.count({ where: { subscriptionStatus: SubscriptionStatus.ACTIVE, createdAt: { lte: end } } }),
          this.prisma.school.count({ where: { subscriptionStatus: SubscriptionStatus.TRIAL, createdAt: { lte: end } } }),
          this.prisma.school.count({ where: { subscriptionStatus: SubscriptionStatus.EXPIRED, createdAt: { lte: end } } }),
        ]).then(([active, trial, expired]) => ({
          month: start.toLocaleString('fr-FR', { month: 'short' }),
          active,
          trial,
          expired,
        }))
      );
    }
    return Promise.all(queries);
  }

  private async getPaymentSuccessRate() {
    const successStatuses = [...LEGACY_SUCCESS_TRANSACTION_STATUSES];
    const [success, failed] = await Promise.all([
      this.prisma.paymentTransaction.count({
        where: { status: { in: successStatuses } },
      }),
      this.prisma.paymentTransaction.count({ where: { status: 'FAILED' } }),
    ]);
    const total = success + failed;
    return {
      rate: total > 0 ? Math.round((success / total) * 100) : 100,
      success,
      failed,
    };
  }

  async getSuperAdminAlerts(userId?: string) {
    const now = new Date();
    const alertRules = await this.alertRulesService.getAlertRuleMap();
    const supportLookbackHours = alertRules.support_priority?.enabled
      ? alertRules.support_priority.warningThreshold
      : 0;
    const recentSuspensionLookbackHours = alertRules.recent_suspensions?.enabled
      ? alertRules.recent_suspensions.warningThreshold
      : 0;
    const supportCutoff = new Date(
      now.getTime() - supportLookbackHours * 60 * 60 * 1000,
    );
    const suspensionCutoff = new Date(
      now.getTime() - recentSuspensionLookbackHours * 60 * 60 * 1000,
    );

    const unreadNotificationWhere = userId
      ? {
          userId,
          isRead: false,
          type: { in: ['SYSTEM', 'CRITICAL', 'WARNING', 'DANGER', 'ERROR'] },
        }
      : undefined;

    const [
      health,
      settingsMap,
      expiringSchools,
      urgentPendingRequests,
      supportTickets,
      recentSuspensions,
      unreadNotifications,
      unreadNotificationCount,
    ] = await Promise.all([
      this.monitoringService.getHealth(),
      this.prisma.findPlatformSettingsMap([
        'system:backups:last-run',
        'system:reminders:last-run',
        'system:subscriptions:last-run',
        'system:health:last-alert',
      ]),
      this.getExpiringSchools(
        now,
        alertRules.subscriptions_expiring?.enabled
          ? alertRules.subscriptions_expiring.warningThreshold
          : 0,
      ),
      this.getUrgentPendingRequests(
        alertRules.renewal_requests?.enabled
          ? alertRules.renewal_requests.warningThreshold
          : 0,
      ),
      supportLookbackHours > 0 && (this.prisma as any).supportTicket?.findMany
        ? (this.prisma as any).supportTicket.findMany({
            where: {
              status: { in: ['NEW', 'IN_PROGRESS'] },
              priority: { in: ['CRITICAL', 'HIGH'] },
              createdAt: { lte: supportCutoff },
            },
            include: {
              school: { select: { id: true, name: true } },
            },
            orderBy: [{ priority: 'desc' }, { createdAt: 'asc' }],
            take: 5,
          })
        : Promise.resolve([]),
      recentSuspensionLookbackHours > 0
        ? this.prisma.auditLog.findMany({
        where: {
          action: { in: ['SUBSCRIPTION_SUSPENDED', 'school.suspended'] },
          createdAt: { gte: suspensionCutoff },
        },
        include: {
          school: { select: { id: true, name: true } },
        },
        orderBy: { createdAt: 'desc' },
        take: 5,
          })
        : Promise.resolve([]),
      unreadNotificationWhere
        ? this.prisma.notification.findMany({
            where: unreadNotificationWhere,
            orderBy: { createdAt: 'desc' },
            take: 5,
          })
        : Promise.resolve([]),
      unreadNotificationWhere
        ? this.prisma.notification.count({ where: unreadNotificationWhere })
        : Promise.resolve(0),
    ]);

    const systemAlerts: DashboardAlertItem[] = [];
    const taskAlerts: DashboardAlertItem[] = [];
    const subscriptionAlerts: DashboardAlertItem[] = [];
    const supportAlerts: DashboardAlertItem[] = [];
    const notificationAlerts: DashboardAlertItem[] = [];

    const systemHealthRule = alertRules.system_health;
    const memoryPercent =
      typeof health.memoryPercent === 'number' ? health.memoryPercent : 0;
    const systemWarningThreshold = systemHealthRule?.warningThreshold ?? 85;
    const systemCriticalThreshold =
      systemHealthRule?.criticalThreshold ?? systemWarningThreshold;

    if (
      systemHealthRule?.enabled &&
      (health.status === 'CRITICAL' ||
        health.status === 'DEGRADED' ||
        memoryPercent >= systemWarningThreshold)
    ) {
      const failingComponents = [
        ['database', health.database],
        ['redis', health.redis],
        ['storage', health.storage],
        ['email', health.email],
        ['queues', health.queues],
      ]
        .filter(([, status]) => status && !['UP', 'DISABLED', 'UNCONFIGURED'].includes(String(status)))
        .map(([label, status]) => `${label}=${status}`);

      const severity: DashboardAlertSeverity =
        health.status === 'CRITICAL' || memoryPercent >= systemCriticalThreshold
          ? 'critical'
          : 'warning';

      systemAlerts.push({
        id: `health-${health.timestamp}`,
        severity,
        category: 'system',
        title:
          health.status === 'CRITICAL'
            ? 'Sante systeme critique'
            : 'Sante systeme degradee',
        message:
          failingComponents.length > 0
            ? `Composants impactes: ${failingComponents.join(', ')}.`
            : `Utilisation memoire elevee (${memoryPercent}%).`,
        timestamp: health.timestamp || now.toISOString(),
        href: '/dashboard/monitoring',
        source: 'monitoring',
        metadata: {
          status: health.status,
          memoryPercent,
          loadAverage1m: health.loadAverage1m,
        },
      });
    }

    for (const school of expiringSchools) {
      const daysLeft = school.subscriptionEnd
        ? Math.max(
            0,
            Math.ceil(
              (new Date(school.subscriptionEnd).getTime() - now.getTime()) /
                (1000 * 3600 * 24),
            ),
          )
        : 0;

      subscriptionAlerts.push({
        id: `expiry-${school.id}`,
        severity:
          daysLeft <=
          (alertRules.subscriptions_expiring?.criticalThreshold ??
            alertRules.subscriptions_expiring?.warningThreshold ??
            1)
            ? 'critical'
            : 'warning',
        category: 'subscription',
        title: 'Abonnement proche de l expiration',
        message: `${school.name} expire le ${new Date(
          school.subscriptionEnd || now,
        ).toLocaleDateString('fr-FR')} (${daysLeft} jour(s)).`,
        timestamp: (school.subscriptionEnd || now).toISOString(),
        href: `/dashboard/subscriptions/${school.id}`,
        source: 'subscriptions',
        metadata: {
          schoolId: school.id,
          schoolName: school.name,
          daysLeft,
          planName: school.plan?.name || null,
          subscriptionStatus: school.subscriptionStatus,
        },
      });
    }

    for (const request of urgentPendingRequests) {
      const requestedAt = new Date(request.requestedAt);
      const hoursOpen = Math.max(
        1,
        Math.round((now.getTime() - requestedAt.getTime()) / (1000 * 3600)),
      );

      subscriptionAlerts.push({
        id: `renewal-${request.id}`,
        severity:
          hoursOpen >=
          (alertRules.renewal_requests?.criticalThreshold ??
            alertRules.renewal_requests?.warningThreshold ??
            48)
            ? 'critical'
            : 'warning',
        category: 'subscription',
        title: 'Demande de renouvellement non traitee',
        message: `${request.school?.name || 'Ecole inconnue'} attend depuis ${hoursOpen}h pour le plan ${
          request.plan?.name || 'inconnu'
        }.`,
        timestamp: request.requestedAt.toISOString(),
        href: '/dashboard/renewal-requests',
        source: 'renewal_requests',
        metadata: {
          requestId: request.id,
          schoolId: request.schoolId,
          schoolName: request.school?.name || null,
          hoursOpen,
        },
      });
    }

    for (const ticket of supportTickets) {
      const hoursOpen = Math.max(
        1,
        Math.round((now.getTime() - new Date(ticket.createdAt).getTime()) / (1000 * 3600)),
      );

      supportAlerts.push({
        id: `support-${ticket.id}`,
        severity:
          ticket.priority === 'CRITICAL' ||
          hoursOpen >=
            (alertRules.support_priority?.criticalThreshold ??
              alertRules.support_priority?.warningThreshold ??
              12)
            ? 'critical'
            : 'warning',
        category: 'support',
        title: 'Ticket support prioritaire ouvert',
        message: `${ticket.school?.name || 'Ecole inconnue'}: ${ticket.subject} (${hoursOpen}h).`,
        timestamp: ticket.createdAt.toISOString(),
        href: '/dashboard/support',
        source: 'support',
        metadata: {
          ticketId: ticket.id,
          schoolId: ticket.schoolId,
          priority: ticket.priority,
          status: ticket.status,
          hoursOpen,
        },
      });
    }

    for (const log of recentSuspensions) {
      subscriptionAlerts.push({
        id: `suspension-${log.id}`,
        severity: 'critical',
        category: 'subscription',
        title: 'Suspension recente detectee',
        message: `${log.school?.name || 'Ecole inconnue'} a ete suspendue recemment.`,
        timestamp: log.createdAt.toISOString(),
        href: log.schoolId ? `/dashboard/schools/${log.schoolId}` : '/dashboard/schools',
        source: 'audit',
        metadata: {
          action: log.action,
          schoolId: log.schoolId,
          schoolName: log.school?.name || null,
        },
      });
    }

    const backupSummary = this.parseTaskSummary(settingsMap['system:backups:last-run']);
    const reminderSummary = this.parseTaskSummary(settingsMap['system:reminders:last-run']);
    const subscriptionSummary = this.parseTaskSummary(
      settingsMap['system:subscriptions:last-run'],
    );

    const taskCandidates = [
      alertRules.scheduled_tasks?.enabled
        ? this.buildTaskAlert(
            'backups',
            'Sauvegardes automatiques',
            backupSummary,
            alertRules.scheduled_tasks.warningThreshold,
            alertRules.scheduled_tasks.criticalThreshold ??
              alertRules.scheduled_tasks.warningThreshold,
            '/dashboard/monitoring',
          )
        : null,
      alertRules.scheduled_tasks?.enabled
        ? this.buildTaskAlert(
            'reminders',
            'Relances automatiques',
            reminderSummary,
            alertRules.scheduled_tasks.warningThreshold,
            alertRules.scheduled_tasks.criticalThreshold ??
              alertRules.scheduled_tasks.warningThreshold,
            '/dashboard/monitoring',
          )
        : null,
      alertRules.scheduled_tasks?.enabled
        ? this.buildTaskAlert(
            'subscriptions',
            'Cycle abonnements',
            subscriptionSummary,
            alertRules.scheduled_tasks.warningThreshold,
            alertRules.scheduled_tasks.criticalThreshold ??
              alertRules.scheduled_tasks.warningThreshold,
            '/dashboard/monitoring',
          )
        : null,
    ].filter(Boolean) as DashboardAlertItem[];
    taskAlerts.push(...taskCandidates);

    for (const notification of unreadNotifications) {
      notificationAlerts.push({
        id: `notification-${notification.id}`,
        severity: this.mapNotificationTypeToSeverity(notification.type),
        category: 'notification',
        title: notification.title,
        message: notification.message,
        timestamp: notification.createdAt.toISOString(),
        href: '/dashboard/notifications',
        source: 'notifications',
        metadata: {
          notificationId: notification.id,
          type: notification.type,
          isRead: notification.isRead,
        },
      });
    }

    if (
      alertRules.unread_notifications?.enabled &&
      unreadNotificationCount >= alertRules.unread_notifications.warningThreshold
    ) {
      notificationAlerts.unshift({
        id: 'notifications-unread-summary',
        severity:
          unreadNotificationCount >=
          (alertRules.unread_notifications.criticalThreshold ??
            alertRules.unread_notifications.warningThreshold)
            ? 'critical'
            : 'warning',
        category: 'notification',
        title: 'Accumulation de notifications non lues',
        message: `${unreadNotificationCount} notification(s) systeme non lue(s) attendent encore une lecture.`,
        timestamp: now.toISOString(),
        href: '/dashboard/notifications',
        source: 'notifications',
        metadata: {
          unreadNotificationCount,
        },
      });
    }

    const items = [
      ...systemAlerts,
      ...taskAlerts,
      ...subscriptionAlerts,
      ...supportAlerts,
      ...notificationAlerts,
    ].sort((left, right) => {
      const severityOrder: Record<DashboardAlertSeverity, number> = {
        critical: 0,
        warning: 1,
        info: 2,
        success: 3,
      };
      const severityDiff =
        severityOrder[left.severity] - severityOrder[right.severity];
      if (severityDiff !== 0) {
        return severityDiff;
      }
      return (
        new Date(right.timestamp).getTime() - new Date(left.timestamp).getTime()
      );
    });

    const summary = {
      total: items.length,
      critical: items.filter((item) => item.severity === 'critical').length,
      warning: items.filter((item) => item.severity === 'warning').length,
      info: items.filter((item) => item.severity === 'info').length,
      success: items.filter((item) => item.severity === 'success').length,
      unresolved: items.filter((item) =>
        ['critical', 'warning'].includes(item.severity),
      ).length,
      unreadNotificationCount,
      expiringSchoolsCount: expiringSchools.length,
      urgentRenewalCount: urgentPendingRequests.length,
      criticalSupportCount: supportAlerts.length,
      failedTaskCount: taskAlerts.length,
      healthStatus: health.status || 'UP',
    };

    return {
      updatedAt: now.toISOString(),
      autoRefreshSeconds: 60,
      summary,
      sections: {
        systemHealth: systemAlerts,
        tasks: taskAlerts,
        subscriptions: subscriptionAlerts,
        support: supportAlerts,
        notifications: notificationAlerts,
      },
      items,
    };
  }

  private parseTaskSummary(raw?: string) {
    if (!raw) {
      return null;
    }

    try {
      return JSON.parse(raw) as TaskRunSummary;
    } catch {
      return null;
    }
  }

  private buildTaskAlert(
    id: string,
    label: string,
    summary: TaskRunSummary | null,
    warningThresholdHours: number,
    criticalThresholdHours: number,
    href: string,
  ): DashboardAlertItem | null {
    if (!summary?.completedAt && !summary?.startedAt) {
      return {
        id: `task-${id}-missing`,
        severity: 'warning',
        category: 'task',
        title: `${label} jamais execute`,
        message: `Aucune execution recente n a ete enregistree pour ${label.toLowerCase()}.`,
        timestamp: new Date(0).toISOString(),
        href,
        source: 'tasks',
      };
    }

    const referenceDate = summary.completedAt || summary.startedAt;
    const ageHours = referenceDate
      ? Math.round(
          (Date.now() - new Date(referenceDate).getTime()) / (1000 * 3600),
        )
      : null;

    if ((summary.failed || 0) > 0) {
      const total = summary.total || summary.success || summary.failed || 0;
      return {
        id: `task-${id}-failed`,
        severity:
          total > 0 && (summary.failed || 0) >= total ? 'critical' : 'warning',
        category: 'task',
        title: `${label}: echec detecte`,
        message: `${summary.failed || 0} echec(s) sur ${total} traitement(s) lors de la derniere execution.`,
        timestamp: referenceDate || new Date().toISOString(),
        href,
        source: 'tasks',
        metadata: {
          failed: summary.failed || 0,
          total,
          success: summary.success || 0,
        },
      };
    }

    if (typeof ageHours === 'number' && ageHours > warningThresholdHours) {
      return {
        id: `task-${id}-stale`,
        severity:
          ageHours >= criticalThresholdHours ? 'critical' : 'warning',
        category: 'task',
        title: `${label} non execute recemment`,
        message: `Derniere execution il y a ${ageHours} heure(s). Seuil attendu: ${warningThresholdHours}h.`,
        timestamp: referenceDate || new Date().toISOString(),
        href,
        source: 'tasks',
        metadata: {
          ageHours,
          staleAfterHours: warningThresholdHours,
        },
      };
    }

    return null;
  }

  private mapNotificationTypeToSeverity(type?: string): DashboardAlertSeverity {
    const normalized = String(type || '').toUpperCase();
    if (['CRITICAL', 'DANGER', 'ERROR'].includes(normalized)) {
      return 'critical';
    }
    if (['WARNING', 'SYSTEM', 'MAINTENANCE'].includes(normalized)) {
      return 'warning';
    }
    if (['SUCCESS'].includes(normalized)) {
      return 'success';
    }
    return 'info';
  }

  async getDashboardAlerts() {
    const alertCenter = await this.getSuperAdminAlerts();
    return {
      expiringSchools: alertCenter.sections.subscriptions.filter(
        (item) =>
          item.metadata?.schoolId &&
          item.title === 'Abonnement proche de l expiration',
      ),
      pendingRenewals: alertCenter.sections.subscriptions.filter(
        (item) => item.title === 'Demande de renouvellement non traitee',
      ),
      urgentTasks: alertCenter.sections.tasks,
    };
  }
}
