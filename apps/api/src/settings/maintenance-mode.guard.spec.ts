import { ExecutionContext } from '@nestjs/common';
import { Role } from '@prisma/client';
import { JwtService } from '@nestjs/jwt';
import { MaintenanceModeGuard } from './maintenance-mode.guard';

describe('MaintenanceModeGuard', () => {
  const maintenanceModeServiceMock = {
    getSnapshot: jest.fn(),
    canBypassMaintenance: jest.fn(),
  } as any;

  const prismaMock = {
    user: {
      findUnique: jest.fn(),
    },
  } as any;

  const jwtServiceMock = {
    verifyAsync: jest.fn(),
  } as unknown as JwtService;

  let guard: MaintenanceModeGuard;

  const createHttpContext = (request: any) =>
    ({
      getType: () => 'http',
      switchToHttp: () => ({
        getRequest: () => request,
      }),
    }) as ExecutionContext;

  beforeEach(() => {
    jest.clearAllMocks();
    guard = new MaintenanceModeGuard(
      maintenanceModeServiceMock,
      prismaMock,
      jwtServiceMock,
    );
  });

  it('allows public maintenance status endpoint', async () => {
    maintenanceModeServiceMock.getSnapshot.mockResolvedValue({
      isActive: true,
      status: 'active',
    });

    await expect(
      guard.canActivate(
        createHttpContext({
          method: 'GET',
          originalUrl: '/settings/maintenance/public-status',
          headers: {},
        }),
      ),
    ).resolves.toBe(true);
  });

  it('blocks school login during active maintenance', async () => {
    maintenanceModeServiceMock.getSnapshot.mockResolvedValue({
      isActive: true,
      status: 'active',
      message: 'Maintenance active',
      isScheduled: false,
      startsAt: null,
      estimatedDurationHours: 2,
      updatedAt: null,
    });
    prismaMock.user.findUnique.mockResolvedValue({
      email: 'admin@adsinstitut.cm',
      role: Role.SCHOOL_ADMIN,
    });
    maintenanceModeServiceMock.canBypassMaintenance.mockReturnValue(false);

    await expect(
      guard.canActivate(
        createHttpContext({
          method: 'POST',
          originalUrl: '/auth/login',
          body: {
            email: 'admin@adsinstitut.cm',
          },
          headers: {},
        }),
      ),
    ).rejects.toThrow('Maintenance active');
  });

  it('allows super admin requests with a valid token', async () => {
    maintenanceModeServiceMock.getSnapshot.mockResolvedValue({
      isActive: true,
      status: 'active',
    });
    (jwtServiceMock.verifyAsync as jest.Mock).mockResolvedValue({
      sub: 'sa-1',
    });
    prismaMock.user.findUnique.mockResolvedValue({
      id: 'sa-1',
      email: 'admin@lingua.com',
      role: Role.SUPER_ADMIN,
    });
    maintenanceModeServiceMock.canBypassMaintenance.mockReturnValue(true);

    await expect(
      guard.canActivate(
        createHttpContext({
          method: 'GET',
          originalUrl: '/dashboard/superadmin/stats',
          headers: {
            authorization: 'Bearer valid-token',
          },
        }),
      ),
    ).resolves.toBe(true);
  });
});
