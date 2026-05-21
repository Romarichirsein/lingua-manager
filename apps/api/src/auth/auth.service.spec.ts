import * as bcrypt from 'bcrypt';
import { AuthService } from './auth.service';

describe('AuthService', () => {
  const buildService = () => {
    const prismaMock: any = {
      user: {
        findUnique: jest.fn(),
        update: jest.fn(),
      },
      loginLog: {
        findFirst: jest.fn(),
        create: jest.fn(),
      },
      notification: {
        create: jest.fn(),
      },
      auditLog: {
        create: jest.fn(),
      },
    };

    const jwtMock = {
      sign: jest.fn().mockReturnValue('token'),
    } as any;

    const configMock = {
      get: jest.fn().mockImplementation((key: string) => {
        if (key === 'JWT_EXPIRATION') return '1d';
        if (key === 'FRONTEND_URL') return 'http://localhost:3000';
        return undefined;
      }),
    } as any;

    const service = new AuthService(prismaMock, jwtMock, configMock);

    return { service, prismaMock };
  };

  it('logs in successfully even when auth side effects fail', async () => {
    const { service, prismaMock } = buildService();
    const hashedPassword = await bcrypt.hash('Admin123!', 4);
    const user = {
      id: 'user-1',
      email: 'admin@lingua.com',
      name: 'Admin',
      password: hashedPassword,
      role: 'SUPER_ADMIN',
      schoolId: null,
      school: null,
      isActive: true,
      loginAttempts: 0,
      lockUntil: null,
      lastLoginAt: null,
    };

    prismaMock.user.findUnique.mockResolvedValue(user);
    prismaMock.user.update.mockResolvedValue(user);
    prismaMock.loginLog.findFirst.mockRejectedValue(new Error('loginLog table unavailable'));
    prismaMock.loginLog.create.mockRejectedValue(new Error('loginLog table unavailable'));
    prismaMock.notification.create.mockRejectedValue(new Error('notification table unavailable'));
    prismaMock.auditLog.create.mockRejectedValue(new Error('auditLog table unavailable'));

    const result = await service.validateUser('admin@lingua.com', 'Admin123!', {
      ip: '127.0.0.1',
      userAgent: 'jest',
    });

    expect(result).toEqual(
      expect.objectContaining({
        id: 'user-1',
        email: 'admin@lingua.com',
        role: 'SUPER_ADMIN',
      }),
    );
    expect(result.password).toBeUndefined();
    expect(prismaMock.user.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { email: 'admin@lingua.com' },
        data: expect.objectContaining({
          loginAttempts: 0,
          lockUntil: null,
        }),
      }),
    );
  });
});
