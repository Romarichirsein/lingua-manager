import { Role } from '@prisma/client';
import {
  MaintenanceModeService,
  MaintenanceSnapshot,
} from './maintenance-mode.service';

describe('MaintenanceModeService', () => {
  const prismaMock = {
    findPlatformSettingsMap: jest.fn(),
    upsertPlatformSetting: jest.fn(),
  } as any;

  const auditServiceMock = {
    createLog: jest.fn(),
  } as any;

  const notificationsServiceMock = {
    createGlobal: jest.fn(),
  } as any;

  let service: MaintenanceModeService;

  beforeEach(() => {
    jest.clearAllMocks();
    service = new MaintenanceModeService(
      prismaMock,
      auditServiceMock,
      notificationsServiceMock,
    );
  });

  it('builds an active maintenance snapshot', async () => {
    prismaMock.findPlatformSettingsMap.mockResolvedValue({
      maintenance_mode_enabled: 'true',
      maintenance_mode_message: 'Maintenance active',
      maintenance_mode_starts_at: '',
      maintenance_mode_estimated_hours: '2',
      maintenance_mode_allow_super_admins: 'true',
      maintenance_mode_allowed_admin_emails: '["admin@adsinstitut.cm"]',
      maintenance_mode_updated_at: '2026-03-16T21:00:00.000Z',
      maintenance_mode_updated_by: 'admin@lingua.com',
    });

    const result = await service.getSnapshot(true);

    expect(result.isActive).toBe(true);
    expect(result.status).toBe('active');
    expect(result.allowedAdminEmails).toEqual(['admin@adsinstitut.cm']);
  });

  it('updates maintenance settings and notifies schools on activation', async () => {
    const before: MaintenanceSnapshot = {
      enabled: false,
      isActive: false,
      isScheduled: false,
      message: 'Off',
      startsAt: null,
      estimatedDurationHours: null,
      allowSuperAdmins: true,
      allowedAdminEmails: [],
      updatedAt: null,
      updatedBy: null,
      status: 'inactive',
    };

    const after: MaintenanceSnapshot = {
      ...before,
      enabled: true,
      isActive: true,
      message: 'Maintenance active',
      estimatedDurationHours: 1,
      updatedAt: '2026-03-16T22:00:00.000Z',
      updatedBy: 'admin@lingua.com',
      status: 'active',
    };

    const snapshotSpy = jest
      .spyOn(service, 'getSnapshot')
      .mockResolvedValueOnce(before)
      .mockResolvedValueOnce(after);

    prismaMock.upsertPlatformSetting.mockImplementation(
      async (key: string, value: string) => ({ key, value }),
    );

    const result = await service.updateSettings(
      {
        enabled: true,
        message: 'Maintenance active',
        estimatedDurationHours: 1,
        notifySchools: true,
      },
      {
        sub: 'sa-1',
        email: 'admin@lingua.com',
        role: Role.SUPER_ADMIN,
      },
    );

    expect(result.status).toBe('active');
    expect(prismaMock.upsertPlatformSetting).toHaveBeenCalled();
    expect(auditServiceMock.createLog).toHaveBeenCalled();
    expect(notificationsServiceMock.createGlobal).toHaveBeenCalled();
    snapshotSpy.mockRestore();
  });
});
