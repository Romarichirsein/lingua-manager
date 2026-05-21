import {
  CanActivate,
  ExecutionContext,
  Injectable,
  ServiceUnavailableException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { PrismaService } from '../prisma/prisma.service';
import {
  MaintenanceModeService,
  MaintenanceSnapshot,
} from './maintenance-mode.service';

@Injectable()
export class MaintenanceModeGuard implements CanActivate {
  constructor(
    private readonly maintenanceModeService: MaintenanceModeService,
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    if (context.getType() !== 'http') {
      return true;
    }

    const request = context.switchToHttp().getRequest();
    const method = String(request?.method || 'GET').toUpperCase();
    if (method === 'OPTIONS') {
      return true;
    }

    const path = this.normalizePath(request?.originalUrl || request?.url || '');
    if (path === '/settings/maintenance/public-status') {
      return true;
    }

    const snapshot = await this.maintenanceModeService.getSnapshot();
    if (!snapshot.isActive) {
      return true;
    }

    if (path === '/auth/login') {
      const email = String(request?.body?.email || '').trim().toLowerCase();
      if (!email) {
        throw this.buildMaintenanceException(snapshot);
      }

      const user = await this.prisma.user.findUnique({
        where: { email },
        select: { role: true, email: true },
      });

      if (this.maintenanceModeService.canBypassMaintenance(snapshot, user)) {
        return true;
      }

      throw this.buildMaintenanceException(snapshot);
    }

    const tokenState = await this.resolveUserFromToken(request);
    if (
      tokenState.user &&
      this.maintenanceModeService.canBypassMaintenance(snapshot, tokenState.user)
    ) {
      return true;
    }

    if (tokenState.hasInvalidToken) {
      return true;
    }

    throw this.buildMaintenanceException(snapshot);
  }

  private normalizePath(value: string) {
    const [path] = String(value || '').split('?');
    return path.startsWith('/') ? path : `/${path}`;
  }

  private async resolveUserFromToken(request: any) {
    const authHeader = String(request?.headers?.authorization || '');
    if (!authHeader.startsWith('Bearer ')) {
      return { user: null, hasInvalidToken: false };
    }

    const token = authHeader.slice(7).trim();
    if (!token) {
      return { user: null, hasInvalidToken: false };
    }

    try {
      const payload = await this.jwtService.verifyAsync(token);
      const userId = payload?.sub || payload?.id || null;
      if (!userId) {
        return { user: null, hasInvalidToken: true };
      }

      const user = await this.prisma.user.findUnique({
        where: { id: userId },
        select: {
          id: true,
          email: true,
          role: true,
        },
      });

      return { user, hasInvalidToken: false };
    } catch {
      return { user: null, hasInvalidToken: true };
    }
  }

  private buildMaintenanceException(snapshot: MaintenanceSnapshot) {
    return new ServiceUnavailableException({
      code: 'MAINTENANCE_MODE',
      message: snapshot.message,
      maintenance: {
        status: snapshot.status,
        isActive: snapshot.isActive,
        isScheduled: snapshot.isScheduled,
        startsAt: snapshot.startsAt,
        estimatedDurationHours: snapshot.estimatedDurationHours,
        updatedAt: snapshot.updatedAt,
      },
    });
  }
}
