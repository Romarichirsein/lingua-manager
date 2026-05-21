import { AlertRulesService } from './alert-rules.service';

describe('AlertRulesService', () => {
  const prismaMock = {
    findPlatformSetting: jest.fn(),
    upsertPlatformSetting: jest.fn(),
  } as any;

  const auditServiceMock = {
    createLog: jest.fn(),
  } as any;

  let service: AlertRulesService;

  beforeEach(() => {
    jest.clearAllMocks();
    service = new AlertRulesService(prismaMock, auditServiceMock);
  });

  it('returns the default catalog when no registry exists', async () => {
    prismaMock.findPlatformSetting.mockResolvedValue(null);

    const result = await service.findAlertRules();

    expect(Array.isArray(result.items)).toBe(true);
    expect(result.stats.total).toBeGreaterThan(0);
    expect(
      result.items.some((item: any) => item.key === 'system_health'),
    ).toBe(true);
    expect(result.items.every((item: any) => typeof item.enabled === 'boolean')).toBe(
      true,
    );
  });

  it('persists custom thresholds and audit logs the change', async () => {
    prismaMock.findPlatformSetting
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({
        value: JSON.stringify({
          support_priority: {
            enabled: true,
            warningThreshold: 4,
            criticalThreshold: 10,
            updatedAt: '2026-03-17T09:00:00.000Z',
            updatedBy: 'super-admin-1',
            updatedByEmail: 'admin@linguamanager.com',
          },
        }),
      });
    prismaMock.upsertPlatformSetting.mockResolvedValue({
      key: 'super_admin_alert_rules_v1',
      value: '{}',
    });

    const result = await service.updateAlertRules(
      [
        {
          key: 'support_priority',
          enabled: true,
          warningThreshold: 4,
          criticalThreshold: 10,
        },
      ],
      {
        sub: 'super-admin-1',
        email: 'admin@linguamanager.com',
        role: 'SUPER_ADMIN',
      },
    );

    const rule = result.snapshot.items.find(
      (item: any) => item.key === 'support_priority',
    );

    expect(prismaMock.upsertPlatformSetting).toHaveBeenCalled();
    expect(auditServiceMock.createLog).toHaveBeenCalled();
    expect(rule.warningThreshold).toBe(4);
    expect(rule.criticalThreshold).toBe(10);
    expect(rule.isCustom).toBe(true);
  });
});
