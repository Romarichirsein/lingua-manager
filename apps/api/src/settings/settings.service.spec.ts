import { SettingsService } from './settings.service';

describe('SettingsService environment catalog', () => {
  const prismaMock = {
    findPlatformSetting: jest.fn(),
    findPlatformSettingsMap: jest.fn(),
    upsertPlatformSetting: jest.fn(),
    hasPlatformSettingsTable: jest.fn(),
  } as any;

  const auditServiceMock = {
    createLog: jest.fn(),
  } as any;

  let service: SettingsService;

  beforeEach(() => {
    jest.clearAllMocks();
    service = new SettingsService(prismaMock, auditServiceMock);
  });

  it('returns grouped environment variables with restart metadata', async () => {
    prismaMock.findPlatformSettingsMap.mockResolvedValue({
      smtp_host: 'smtp.example.com',
      storage_provider: 'local',
      environment_restart_requested_at: '2026-03-17T00:00:00.000Z',
      environment_restart_requested_by: 'admin@lingua.com',
      environment_restart_reason: 'Rotation SMTP',
    });

    const result = await service.findEnvironmentVariables();

    expect(Array.isArray(result.items)).toBe(true);
    expect(Array.isArray(result.sections)).toBe(true);
    expect(result.restart.requestedBy).toBe('admin@lingua.com');
    expect(result.stats.total).toBeGreaterThan(0);
    expect(result.items.some((item: any) => item.key === 'SMTP_HOST')).toBe(true);
  });

  it('updates editable environment variables only', async () => {
    prismaMock.upsertPlatformSetting.mockImplementation(
      async (key: string, value: string) => ({ key, value }),
    );
    prismaMock.findPlatformSettingsMap.mockResolvedValue({});

    const result = await service.updateEnvironmentVariables(
      [
        { key: 'SMTP_HOST', value: 'smtp.linguamanager.cm' },
        { key: 'STORAGE_PROVIDER', value: 's3' },
      ],
      {
        sub: 'sa-1',
        email: 'admin@lingua.com',
      },
    );

    expect(result.success).toBe(true);
    expect(prismaMock.upsertPlatformSetting).toHaveBeenCalledTimes(2);
    expect(auditServiceMock.createLog).toHaveBeenCalled();
  });
});
