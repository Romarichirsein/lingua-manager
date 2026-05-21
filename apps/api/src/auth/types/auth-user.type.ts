import { Role } from '@prisma/client';

export interface AuthUser {
  sub: string;
  email: string;
  role: Role | string;
  schoolId?: string | null;
  isImpersonating?: boolean;
  impersonatorId?: string;
  impersonatorEmail?: string;
}
