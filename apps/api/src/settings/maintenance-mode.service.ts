import {
  BadRequestException,
  Injectable,
  Optional,
} from '@nestjs/common';
import { Role } from '@prisma/client';
import { AuditService } from '../audit/audit.service';
import { NotificationsService } from '../notifications/notifications.service';
import { PrismaService } from '../prisma/prisma.service';

const MAINTENANCE_KEYS = [
  'maintenance_mode_enabled',
  'maintenance_mode_message',
  'maintenance_mode_starts_at',
  'maintenance_mode_estimated_hours',
  'maintenance_mode_allow_super_admins',
  'maintenance_mode_allowed_admin_emails',
  'maintenance_mode_updated_at',
  'maintenance_mode_updated_by',
] as const;

const DEFAULT_MESSAGE =
  'Maintenance planifiee en cours. Nous revenons tres bientot.';

type MaintenanceSettingsInput = {
  enabled: boolean;
  message?: string | null;
  startsAt?: string | null;
  estimatedDurationHours?: number | null;
  allowSuperAdmins?: boolean;
  allowedAdminEmails?: string[];
  notifySchools?: boolean;
};

export type MaintenanceSnapshot = {
  enabled: boolean;
  isActive: boolean;
  isScheduled: boolean;
  message: string;
  startsAt: string | null;
  estimatedDurationHours: number | null;
  allowSuperAdmins: boolean;
  allowedAdminEmails: string[];
  updatedAt: string | null;
  updatedBy: string | null;
  status: 'inactive' | 'scheduled' | 'active';
};

@Injectable()
export class MaintenanceModeService {
  private cachedSnapshot: MaintenanceSnapshot | null = null;
  private cacheExpiresAt = 0;

  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
    @Optional()
    private readonly notificationsService?: NotificationsService,
  ) {}

  async getSnapshot(forceRefresh = false): Promise<MaintenanceSnapshot> {
    if (
      !forceRefresh &&
      this.cachedSnapshot &&
      this.cacheExpiresAt > Date.now()
    ) {
      return this.cachedSnapshot;
    }

    const settings = await this.prisma.findPlatformSettingsMap([
      ...MAINTENANCE_KEYS,
    ]);

    const enabled = settings.maintenance_mode_enabled === 'true';
    const startsAt = this.normalizeStoredDate(
      settings.maintenance_mode_starts_at,
    );
    const startDate = startsAt ? new Date(startsAt) : null;
    const now = Date.now();
    const isScheduled = !!(
      enabled &&
      startDate &&
      startDate.getTime() > now
    );
    const isActive = !!(
      enabled &&
      (!startDate || startDate.getTime() <= now)
    );
    const estimatedDurationHours = this.normalizeEstimatedDuration(
      settings.maintenance_mode_estimated_hours,
    );
    const allowSuperAdmins =
      settings.maintenance_mode_allow_super_admins !== 'false';
    const allowedAdminEmails = this.parseAllowedAdminEmails(
      settings.maintenance_mode_allowed_admin_emails,
    );

    const snapshot: MaintenanceSnapshot = {
      enabled,
      isActive,
      isScheduled,
      message:
        (settings.maintenance_mode_message || '').trim() || DEFAULT_MESSAGE,
      startsAt,
      estimatedDurationHours,
      allowSuperAdmins,
      allowedAdminEmails,
      updatedAt: this.normalizeStoredDate(settings.maintenance_mode_updated_at),
      updatedBy: settings.maintenance_mode_updated_by || null,
      status: isActive ? 'active' : isScheduled ? 'scheduled' : 'inactive',
    };

    this.cachedSnapshot = snapshot;
    this.cacheExpiresAt = Date.now() + 5000;
    return snapshot;
  }

  async getPublicStatus(forceRefresh = false) {
    const snapshot = await this.getSnapshot(forceRefresh);
    return {
      enabled: snapshot.enabled,
      isActive: snapshot.isActive,
      isScheduled: snapshot.isScheduled,
      status: snapshot.status,
      message: snapshot.message,
      startsAt: snapshot.startsAt,
      estimatedDurationHours: snapshot.estimatedDurationHours,
      updatedAt: snapshot.updatedAt,
    };
  }

  async updateSettings(input: MaintenanceSettingsInput, user?: any) {
    const enabled = input.enabled === true;
    const message = (input.message || '').trim() || DEFAULT_MESSAGE;
    const allowSuperAdmins = input.allowSuperAdmins !== false;
    const estimatedDurationHours = this.validateEstimatedDuration(
      input.estimatedDurationHours,
    );
    const startsAt = this.validateStartsAt(input.startsAt, enabled);
    const allowedAdminEmails = this.normalizeAllowedAdminEmails(
      input.allowedAdminEmails,
    );

    const before = await this.getSnapshot(true);
    const updatedAt = new Date().toISOString();

    await Promise.all([
      this.prisma.upsertPlatformSetting(
        'maintenance_mode_enabled',
        enabled ? 'true' : 'false',
        'Maintenance mode enabled flag',
      ),
      this.prisma.upsertPlatformSetting(
        'maintenance_mode_message',
        message,
        'Maintenance mode user-facing message',
      ),
      this.prisma.upsertPlatformSetting(
        'maintenance_mode_starts_at',
        startsAt || '',
        'Maintenance mode scheduled start date',
      ),
      this.prisma.upsertPlatformSetting(
        'maintenance_mode_estimated_hours',
        estimatedDurationHours ? String(estimatedDurationHours) : '',
        'Estimated maintenance duration in hours',
      ),
      this.prisma.upsertPlatformSetting(
        'maintenance_mode_allow_super_admins',
        allowSuperAdmins ? 'true' : 'false',
        'Whether super admins are allowed during maintenance',
      ),
      this.prisma.upsertPlatformSetting(
        'maintenance_mode_allowed_admin_emails',
        JSON.stringify(allowedAdminEmails),
        'School admin emails allowed during maintenance',
      ),
      this.prisma.upsertPlatformSetting(
        'maintenance_mode_updated_at',
        updatedAt,
        'Last maintenance mode update',
      ),
      this.prisma.upsertPlatformSetting(
        'maintenance_mode_updated_by',
        user?.email || 'system',
        'Actor who updated maintenance mode',
      ),
    ]);

    await this.auditService.createLog({
      userId: user?.sub || user?.id || 'SYSTEM',
      userEmail: user?.email || 'system@local',
      action: enabled ? 'MAINTENANCE_MODE_UPDATED' : 'MAINTENANCE_MODE_DISABLED',
      entityType: 'SETTINGS',
      entityId: 'maintenance_mode',
      details: JSON.stringify({
        enabled,
        startsAt,
        estimatedDurationHours,
        allowedAdminEmails,
        allowSuperAdmins,
      }),
    });

    const after = await this.getSnapshot(true);
    const shouldNotify = input.notifySchools !== false;
    if (shouldNotify) {
      await this.notifySchools(before, after, user);
    }

    return after;
  }

  canBypassMaintenance(
    snapshot: MaintenanceSnapshot,
    user?: { role?: Role | string; email?: string | null } | null,
  ) {
    if (!snapshot.isActive || !user) {
      return false;
    }

    if (
      snapshot.allowSuperAdmins &&
      user.role === Role.SUPER_ADMIN
    ) {
      return true;
    }

    if (user.role !== Role.SCHOOL_ADMIN) {
      return false;
    }

    const email = String(user.email || '').trim().toLowerCase();
    return snapshot.allowedAdminEmails.includes(email);
  }

  private async notifySchools(
    before: MaintenanceSnapshot,
    after: MaintenanceSnapshot,
    user?: any,
  ) {
    if (!this.notificationsService) {
      return;
    }

    const hasChanged =
      before.status !== after.status ||
      before.message !== after.message ||
      before.startsAt !== after.startsAt ||
      before.estimatedDurationHours !== after.estimatedDurationHours;

    if (!hasChanged) {
      return;
    }

    if (!after.enabled) {
      await this.notificationsService.createGlobal({
        title: 'Plateforme de nouveau disponible',
        message:
          'La maintenance plateforme est terminee. Vous pouvez reprendre vos operations.',
        type: 'SUCCESS',
        priority: 'NORMAL',
        target: { roles: [Role.SCHOOL_ADMIN, Role.SECRETARY, Role.READER] },
        createdBy: user?.sub || user?.id || 'SYSTEM',
        sendAt: new Date(),
      });
      return;
    }

    const timing = after.isScheduled
      ? `Debut prevu le ${new Date(after.startsAt || '').toLocaleString('fr-FR')}.`
      : 'La maintenance est active immediatement.';
    const eta =
      after.estimatedDurationHours && after.estimatedDurationHours > 0
        ? ` Duree estimee: ${after.estimatedDurationHours} heure(s).`
        : '';

    await this.notificationsService.createGlobal({
      title: after.isScheduled
        ? 'Maintenance plateforme programmee'
        : 'Maintenance plateforme active',
      message: `${after.message} ${timing}${eta}`.trim(),
      type: after.isScheduled ? 'WARNING' : 'ERROR',
      priority: after.isScheduled ? 'HIGH' : 'URGENT',
      target: { roles: [Role.SCHOOL_ADMIN, Role.SECRETARY, Role.READER] },
      createdBy: user?.sub || user?.id || 'SYSTEM',
      sendAt: new Date(),
    });
  }

  private normalizeStoredDate(value?: string) {
    const trimmed = (value || '').trim();
    if (!trimmed) {
      return null;
    }

    const date = new Date(trimmed);
    if (Number.isNaN(date.getTime())) {
      return null;
    }
    return date.toISOString();
  }

  private normalizeEstimatedDuration(value?: string | null) {
    if (!value) {
      return null;
    }
    const parsed = Number(value);
    if (!Number.isFinite(parsed) || parsed <= 0) {
      return null;
    }
    return Math.min(72, Math.round(parsed));
  }

  private validateEstimatedDuration(value?: number | null) {
    if (value === null || value === undefined || value === 0) {
      return null;
    }

    if (!Number.isFinite(value) || value < 0) {
      throw new BadRequestException(
        'La duree estimee de maintenance est invalide.',
      );
    }

    return Math.min(72, Math.round(value));
  }

  private validateStartsAt(value?: string | null, enabled = false) {
    const trimmed = (value || '').trim();
    if (!trimmed) {
      return null;
    }

    const date = new Date(trimmed);
    if (Number.isNaN(date.getTime())) {
      throw new BadRequestException(
        'La date de programmation de maintenance est invalide.',
      );
    }

    if (enabled && date.getTime() < Date.now() - 60 * 1000) {
      return null;
    }

    return date.toISOString();
  }

  private parseAllowedAdminEmails(value?: string) {
    if (!value?.trim()) {
      return [] as string[];
    }

    try {
      const parsed = JSON.parse(value);
      if (Array.isArray(parsed)) {
        return this.normalizeAllowedAdminEmails(parsed);
      }
    } catch {
      return this.normalizeAllowedAdminEmails(value.split(/[,\n;]/g));
    }

    return [] as string[];
  }

  private normalizeAllowedAdminEmails(emails?: string[]) {
    return [...new Set((emails || [])
      .map((email) => String(email || '').trim().toLowerCase())
      .filter(Boolean))];
  }
}
