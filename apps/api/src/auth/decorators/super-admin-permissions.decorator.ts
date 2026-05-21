import { SetMetadata } from '@nestjs/common';

export const SUPER_ADMIN_PERMISSIONS_KEY = 'super_admin_permissions';

export const SuperAdminPermissions = (...permissions: string[]) =>
  SetMetadata(SUPER_ADMIN_PERMISSIONS_KEY, permissions);
