import { Injectable, CanActivate, ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Role } from '@prisma/client';
import { ROLES_KEY } from '../decorators/roles.decorator';
import { PrismaService } from '../../prisma/prisma.service';
import { SUPER_ADMIN_PERMISSIONS_KEY } from '../decorators/super-admin-permissions.decorator';
import { SUPER_ADMIN_FULL_ACCESS } from '../super-admin-permissions';

@Injectable()
export class RolesGuard implements CanActivate {
  constructor(
    private reflector: Reflector,
    private prisma: PrismaService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const requiredRoles = this.reflector.getAllAndOverride<Role[]>(ROLES_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    const requiredPermissions = this.reflector.getAllAndOverride<string[]>(
      SUPER_ADMIN_PERMISSIONS_KEY,
      [context.getHandler(), context.getClass()],
    );
    const { user } = context.switchToHttp().getRequest();

    if (!requiredRoles && !requiredPermissions?.length) {
      return true;
    }

    if (!user) {
      return false;
    }

    if (requiredRoles?.length && !requiredRoles.some((role) => user.role === role)) {
      return false;
    }

    if (!requiredPermissions?.length || user.role !== Role.SUPER_ADMIN) {
      return true;
    }

    const registry = await this.getSuperAdminPermissionRegistry();
    const permissionEntry = registry[user.sub || user.id];

    // Legacy super admins keep full access until explicit permissions are assigned.
    if (!permissionEntry?.permissions?.length) {
      return true;
    }

    const grantedPermissions = new Set(permissionEntry.permissions);
    if (grantedPermissions.has(SUPER_ADMIN_FULL_ACCESS)) {
      return true;
    }

    return requiredPermissions.some((permission) =>
      grantedPermissions.has(permission),
    );
  }

  private async getSuperAdminPermissionRegistry() {
    const record = await this.prisma.findPlatformSetting(
      'super_admin_permissions_registry',
    );

    if (!record?.value) {
      return {} as Record<string, { permissions: string[] }>;
    }

    try {
      return JSON.parse(record.value) as Record<string, { permissions: string[] }>;
    } catch {
      return {} as Record<string, { permissions: string[] }>;
    }
  }
}
