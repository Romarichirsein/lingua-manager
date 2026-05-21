import { DashboardService } from './dashboard.service';

describe('DashboardService', () => {
  const buildService = () => {
    const prismaMock: any = {
      findPlatformSettingsMap: jest.fn().mockResolvedValue({
        'system:backups:last-run': JSON.stringify({
          completedAt: '2026-03-16T08:00:00.000Z',
          total: 10,
          success: 8,
          failed: 2,
        }),
        'system:reminders:last-run': JSON.stringify({
          completedAt: new Date().toISOString(),
          total: 4,
          success: 4,
          failed: 0,
        }),
        'system:subscriptions:last-run': JSON.stringify({
          completedAt: new Date().toISOString(),
          total: 3,
          success: 3,
          failed: 0,
        }),
        'system:health:last-alert': JSON.stringify({
          signature: 'degraded',
          sentAt: new Date().toISOString(),
        }),
      }),
      school: {
        findMany: jest.fn().mockResolvedValue([
          {
            id: 'school-1',
            name: 'Alpha School',
            subscriptionEnd: new Date(Date.now() + 24 * 60 * 60 * 1000),
            subscriptionStatus: 'ACTIVE',
            plan: { name: 'Premium' },
          },
        ]),
      },
      renewalRequest: {
        findMany: jest.fn().mockResolvedValue([
          {
            id: 'renewal-1',
            schoolId: 'school-2',
            requestedAt: new Date(Date.now() - 30 * 60 * 60 * 1000),
            school: { name: 'Beta School' },
            plan: { name: 'Premium Plus' },
          },
        ]),
      },
      supportTicket: {
        findMany: jest.fn().mockResolvedValue([
          {
            id: 'ticket-1',
            schoolId: 'school-3',
            createdAt: new Date(Date.now() - 5 * 60 * 60 * 1000),
            subject: 'Paiements bloques',
            priority: 'CRITICAL',
            status: 'NEW',
            school: { id: 'school-3', name: 'Gamma School' },
          },
        ]),
      },
      auditLog: {
        findMany: jest.fn().mockResolvedValue([
          {
            id: 'audit-1',
            action: 'SUBSCRIPTION_SUSPENDED',
            schoolId: 'school-4',
            createdAt: new Date(),
            school: { id: 'school-4', name: 'Delta School' },
          },
        ]),
      },
      notification: {
        findMany: jest.fn().mockResolvedValue([
          {
            id: 'notification-1',
            title: 'Alerte systeme',
            message: 'Redis indisponible',
            type: 'SYSTEM',
            isRead: false,
            createdAt: new Date(),
          },
        ]),
        count: jest.fn().mockResolvedValue(1),
      },
    };

    const monitoringServiceMock: any = {
      getHealth: jest.fn().mockResolvedValue({
        timestamp: new Date().toISOString(),
        status: 'DEGRADED',
        database: 'UP',
        redis: 'DOWN',
        storage: 'UP',
        email: 'UP',
        queues: 'UP',
        memoryPercent: 62,
        loadAverage1m: 0.8,
      }),
    };

    const alertRulesServiceMock: any = {
      getAlertRuleMap: jest.fn().mockResolvedValue({
        system_health: {
          enabled: true,
          warningThreshold: 85,
          criticalThreshold: 95,
        },
        subscriptions_expiring: {
          enabled: true,
          warningThreshold: 3,
          criticalThreshold: 1,
        },
        renewal_requests: {
          enabled: true,
          warningThreshold: 24,
          criticalThreshold: 48,
        },
        support_priority: {
          enabled: true,
          warningThreshold: 3,
          criticalThreshold: 12,
        },
        scheduled_tasks: {
          enabled: true,
          warningThreshold: 36,
          criticalThreshold: 72,
        },
        recent_suspensions: {
          enabled: true,
          warningThreshold: 24,
          criticalThreshold: null,
        },
        unread_notifications: {
          enabled: true,
          warningThreshold: 1,
          criticalThreshold: 10,
        },
      }),
    };

    return {
      service: new DashboardService(
        prismaMock,
        monitoringServiceMock,
        alertRulesServiceMock,
      ),
      prismaMock,
      monitoringServiceMock,
      alertRulesServiceMock,
    };
  };

  it('aggregates system, subscription, support, task and notification alerts', async () => {
    const { service, prismaMock, monitoringServiceMock, alertRulesServiceMock } =
      buildService();

    const result = await service.getSuperAdminAlerts('super-admin-1');

    expect(monitoringServiceMock.getHealth).toHaveBeenCalled();
    expect(alertRulesServiceMock.getAlertRuleMap).toHaveBeenCalled();
    expect(prismaMock.findPlatformSettingsMap).toHaveBeenCalled();
    expect(result.summary.critical).toBeGreaterThan(0);
    expect(result.summary.warning).toBeGreaterThan(0);
    expect(result.summary.unreadNotificationCount).toBe(1);
    expect(result.summary.expiringSchoolsCount).toBe(1);
    expect(result.summary.criticalSupportCount).toBe(1);
    expect(result.sections.systemHealth[0]).toEqual(
      expect.objectContaining({
        category: 'system',
        severity: 'warning',
      }),
    );
    expect(result.sections.tasks[0]).toEqual(
      expect.objectContaining({
        category: 'task',
      }),
    );
    expect(result.items[0].severity).toBe('critical');
  });

  it('builds a platform analytics snapshot', async () => {
    const { service, prismaMock, monitoringServiceMock } = buildService();

    prismaMock.user = {
      count: jest
        .fn()
        .mockResolvedValueOnce(42)
        .mockResolvedValueOnce(30)
        .mockResolvedValueOnce(18),
    };
    prismaMock.loginLog = {
      count: jest
        .fn()
        .mockResolvedValueOnce(90)
        .mockResolvedValueOnce(20),
    };
    prismaMock.supportTicket = {
      ...prismaMock.supportTicket,
      count: jest
        .fn()
        .mockResolvedValueOnce(6)
        .mockResolvedValueOnce(2)
        .mockResolvedValueOnce(1),
    };

    jest.spyOn(service, 'getSuperAdminStats').mockResolvedValue({
      updatedAt: new Date().toISOString(),
      autoRefreshSeconds: 60,
      period: '30d',
      periodStart: new Date('2026-02-15T00:00:00.000Z'),
      periodEnd: new Date('2026-03-16T00:00:00.000Z'),
      totalSchools: 12,
      activeSchools: 9,
      trialSchools: 2,
      expiredSuspendedSchools: 1,
      newSchoolsThisMonth: 3,
      newSchoolsLastMonth: 2,
      occupancyRate: 75,
      totalStudents: 340,
      activeStudents: 280,
      validatedRevenue: 1450000,
      pendingRevenue: 180000,
      failedTransactions: 2,
      revenueThisMonth: 420000,
      periodRevenue: 580000,
      pendingRequests: 4,
      mrr: 225000,
      mrrVariation: 18,
      arr: 2700000,
      churnRate: 3.5,
      churnVariation: 1,
      churnThisMonth: 1,
      conversionTrialToPaid: 66.7,
      trialsEndedInPeriod: 6,
      convertedFromTrialsInPeriod: 4,
      topSchoolsByStudents: [],
      charts: {
        monthlyRevenue: [{ month: 'mars', revenue: 420000 }],
        planDistribution: [{ name: 'PREMIUM', value: 5 }],
        monthlySignups: [{ month: 'mars', schools: 3 }],
        dailyActivity: [{ day: '2026-03-16', students: 2, payments: 3, logins: 8 }],
      },
      alerts: {
        expiringSchools: [{ id: 'school-1' }],
        urgentPendingRequests: [{ id: 'renewal-1' }],
      },
      recentActivity: [{ id: 'audit-1' }],
    } as any);

    (service as any).getAcquisitionChannels = jest.fn().mockResolvedValue([
      { name: 'FACEBOOK', value: 3 },
    ]);
    (service as any).getSubscriptionStatusOverTime = jest.fn().mockResolvedValue([
      { month: 'mars', active: 9, trial: 2, expired: 1 },
    ]);
    (service as any).getPaymentSuccessRate = jest.fn().mockResolvedValue({
      rate: 92,
      success: 12,
      failed: 1,
    });
    (service as any).getCityDistribution = jest.fn().mockResolvedValue([
      { name: 'Yaounde', value: 5 },
    ]);
    (service as any).getSchoolPerformance = jest.fn().mockResolvedValue([
      { id: 'school-1', name: 'Alpha School', engagementScore: 82 },
    ]);

    const result = await service.getSuperAdminAnalytics('30d');

    expect(monitoringServiceMock.getHealth).toHaveBeenCalled();
    expect(result.summary.users.total).toBe(42);
    expect(result.summary.subscriptions.expiringSoon).toBe(1);
    expect(result.finance.paymentSuccessRate.rate).toBe(92);
    expect(result.support.criticalOrHigh).toBe(1);
    expect(result.health.status).toBe('DEGRADED');
    expect(result.charts.acquisitionChannels[0].name).toBe('FACEBOOK');
    expect(result.schools[0]).toEqual(
      expect.objectContaining({
        id: 'school-1',
        engagementScore: 82,
      }),
    );
  });
});
