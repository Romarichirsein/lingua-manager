import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Role } from '@prisma/client';
import { AuthService } from '../auth/auth.service';
import { PrismaService } from '../prisma/prisma.service';
import { SchoolsService } from '../schools/schools.service';
import { SettingsService } from '../settings/settings.service';

type Actor = {
  sub?: string;
  id?: string;
  email?: string;
  role?: Role | string;
  schoolId?: string | null;
};

@Injectable()
export class UsersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly authService: AuthService,
    private readonly schoolsService: SchoolsService,
    private readonly settingsService: SettingsService,
  ) {}

  async getCurrentUser(actor: Actor) {
    return this.authService.getCurrentUser(String(actor.sub || actor.id || ''));
  }

  async findAll(
    actor: Actor,
    filters: {
      search?: string;
      role?: string;
      status?: string;
      page?: number;
      limit?: number;
    },
  ) {
    if (actor.role === Role.SUPER_ADMIN) {
      return this.settingsService.findAllUsers(filters);
    }

    const schoolId = this.requireSchoolId(actor);
    const team = await this.schoolsService.getSchoolTeam(schoolId);
    const search = String(filters.search || '').trim().toLowerCase();
    const page = Math.max(filters.page || 1, 1);
    const limit = Math.min(Math.max(filters.limit || 20, 1), 100);

    const filtered = (team.users || []).filter((entry: any) => {
      const roleMatch = !filters.role || entry.role === filters.role;
      const statusMatch =
        !filters.status ||
        (filters.status === 'active' ? entry.isActive : !entry.isActive);
      const searchMatch =
        !search ||
        [
          entry.email,
          entry.name,
          entry.firstName,
          entry.lastName,
          entry.role,
          entry.roleLabel,
        ]
          .filter(Boolean)
          .some((value: string) => value.toLowerCase().includes(search));

      return roleMatch && statusMatch && searchMatch;
    });

    const start = (page - 1) * limit;
    const users = filtered.slice(start, start + limit);

    return {
      users,
      pagination: {
        page,
        limit,
        total: filtered.length,
        totalPages: Math.max(Math.ceil(filtered.length / limit), 1),
      },
      stats: {
        total: filtered.length,
        active: filtered.filter((entry: any) => entry.isActive).length,
        inactive: filtered.filter((entry: any) => !entry.isActive).length,
        superAdmins: 0,
      },
    };
  }

  async findOne(id: string, actor: Actor) {
    if (actor.role === Role.SUPER_ADMIN) {
      return this.settingsService.findUserById(id);
    }

    const schoolId = this.requireSchoolId(actor);
    const team = await this.schoolsService.getSchoolTeam(schoolId);
    const user = (team.users || []).find((entry: any) => entry.id === id);

    if (!user) {
      throw new NotFoundException('Utilisateur introuvable.');
    }

    const loginLogs = await this.prisma.loginLog.findMany({
      where: { userId: id },
      orderBy: { createdAt: 'desc' },
      take: 20,
      select: {
        id: true,
        ip: true,
        userAgent: true,
        success: true,
        createdAt: true,
      },
    });

    const notificationsCount = await this.prisma.notification.count({
      where: { userId: id },
    });

    return {
      ...user,
      school: {
        id: schoolId,
      },
      loginLogs,
      _count: {
        loginLogs: loginLogs.length,
        notifications: notificationsCount,
      },
    };
  }

  async findLoginLogs(id: string, actor: Actor, limit = 50) {
    if (actor.role === Role.SUPER_ADMIN) {
      return this.settingsService.findUserLoginLogs(id, limit);
    }

    const schoolId = this.requireSchoolId(actor);
    const user = await this.prisma.user.findFirst({
      where: { id, schoolId },
      select: { id: true },
    });

    if (!user) {
      throw new NotFoundException('Utilisateur introuvable.');
    }

    return this.prisma.loginLog.findMany({
      where: { userId: id },
      orderBy: { createdAt: 'desc' },
      take: Math.min(Math.max(limit, 1), 200),
    });
  }

  async invite(
    actor: Actor,
    payload: {
      email: string;
      role: string;
      firstName: string;
      lastName: string;
      permissions?: string[];
    },
  ) {
    const schoolId = this.requireSchoolId(actor);
    this.assertSchoolAdmin(actor);
    return this.schoolsService.inviteUser(
      schoolId,
      payload.email,
      payload.role,
      payload.firstName,
      payload.lastName,
      payload.permissions,
      this.toAuditActor(actor),
    );
  }

  async update(id: string, actor: Actor, payload: any) {
    const schoolId = this.requireSchoolId(actor);
    this.assertSchoolAdmin(actor);
    return this.schoolsService.updateUser(
      schoolId,
      id,
      payload,
      this.toAuditActor(actor),
    );
  }

  async updateStatus(id: string, actor: Actor, isActive: boolean) {
    if (actor.role === Role.SUPER_ADMIN) {
      return this.settingsService.updateUserStatus(id, isActive, actor);
    }

    const schoolId = this.requireSchoolId(actor);
    this.assertSchoolAdmin(actor);
    return this.schoolsService.updateUser(
      schoolId,
      id,
      { isActive },
      this.toAuditActor(actor),
    );
  }

  async resendInvitation(id: string, actor: Actor) {
    const schoolId = this.requireSchoolId(actor);
    this.assertSchoolAdmin(actor);
    return this.schoolsService.resendInvitation(
      schoolId,
      id,
      this.toAuditActor(actor),
    );
  }

  async resetPassword(id: string, actor: Actor) {
    const schoolId = this.requireSchoolId(actor);
    this.assertSchoolAdmin(actor);
    return this.schoolsService.resetPassword(
      schoolId,
      id,
      this.toAuditActor(actor),
    );
  }

  private requireSchoolId(actor: Actor) {
    const schoolId = String(actor.schoolId || '').trim();
    if (!schoolId) {
      throw new BadRequestException('Contexte ecole manquant.');
    }
    return schoolId;
  }

  private assertSchoolAdmin(actor: Actor) {
    if (actor.role !== Role.SCHOOL_ADMIN) {
      throw new ForbiddenException('Action reservee aux administrateurs ecole.');
    }
  }

  private toAuditActor(actor: Actor) {
    return {
      userId: String(actor.sub || actor.id || 'SYSTEM'),
      userEmail: actor.email || 'system@linguamanager.local',
      userRole: String(actor.role || ''),
    };
  }
}
