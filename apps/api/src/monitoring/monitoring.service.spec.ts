import { MonitoringService } from './monitoring.service';

describe('MonitoringService', () => {
  const baseLogs = [
    {
      id: '1',
      actorType: 'SYSTEM',
      action: 'BACKUP_COMPLETED',
      userEmail: 'system@local',
      details: 'ok',
      createdAt: new Date('2026-03-01T10:00:00.000Z'),
      school: { name: 'Alpha School' },
    },
    {
      id: '2',
      actorType: 'SYSTEM',
      action: 'PAYMENT_FAILED',
      userEmail: 'system@local',
      details: 'provider timeout',
      createdAt: new Date('2026-03-01T11:00:00.000Z'),
      school: { name: 'Beta School' },
    },
  ];

  const buildService = () => {
    const prismaMock: any = {
      auditLog: {
        findMany: jest.fn().mockResolvedValue(baseLogs),
      },
      apiRequestMetric: {
        findMany: jest.fn().mockResolvedValue([
          {
            id: 'metric-1',
            routeKey: 'GET /students',
            path: '/students',
            method: 'GET',
            statusCode: 404,
            durationMs: 250,
            createdAt: new Date('2026-03-01T11:30:00.000Z'),
          },
          {
            id: 'metric-2',
            routeKey: 'POST /reports',
            path: '/reports',
            method: 'POST',
            statusCode: 500,
            durationMs: 1800,
            createdAt: new Date('2026-03-01T11:35:00.000Z'),
          },
        ]),
      },
      school: { count: jest.fn().mockResolvedValue(0) },
      user: { count: jest.fn().mockResolvedValue(0) },
      student: { count: jest.fn().mockResolvedValue(0) },
      platformSettings: {
        findUnique: jest.fn().mockResolvedValue(null),
      },
      $queryRaw: jest.fn().mockResolvedValue([{ ok: 1 }]),
    };
    const storageMock: any = {
      healthCheck: jest.fn().mockResolvedValue({ status: 'UP', provider: 'local' }),
    };

    const service = new MonitoringService(prismaMock, storageMock);
    return { service, prismaMock, storageMock };
  };

  it('classifies logs with level/type and returns enriched payload', async () => {
    const { service } = buildService();
    const logs = await service.getSystemLogs({ limit: 10 });

    expect(logs).toHaveLength(2);
    expect(logs[0]).toEqual(
      expect.objectContaining({
        level: 'INFO',
        type: 'BACKUP',
      }),
    );
    expect(logs[1]).toEqual(
      expect.objectContaining({
        level: 'ERROR',
        type: 'PAYMENT',
      }),
    );
  });

  it('filters enriched logs by requested level', async () => {
    const { service } = buildService();
    const logs = await service.getSystemLogs({ level: 'ERROR', limit: 10 });

    expect(logs).toHaveLength(1);
    expect(logs[0].action).toBe('PAYMENT_FAILED');
  });

  it('exports monitoring logs as CSV', async () => {
    const { service } = buildService();
    const csv = await service.exportSystemLogs({ limit: 10 }, 'csv');

    expect(typeof csv).toBe('string');
    expect(csv).toContain('timestamp,level,type,actor,action');
    expect(csv).toContain('PAYMENT_FAILED');
  });

  it('aggregates http performance metrics', async () => {
    const { service } = buildService();
    const payload = await service.getHttpPerformance(24);

    expect(payload.totals).toEqual(
      expect.objectContaining({
        sampled: 2,
        clientErrors: 1,
        serverErrors: 1,
        slow: 1,
      }),
    );
    expect(payload.topSlowEndpoints[0]).toEqual(
      expect.objectContaining({
        routeKey: 'POST /reports',
      }),
    );
  });
});
