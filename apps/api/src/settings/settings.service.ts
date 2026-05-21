import {
  BadRequestException,
  Injectable,
  Logger,
  OnModuleInit,
  Optional,
  UnauthorizedException,
} from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import * as bcrypt from 'bcrypt';
import { Role } from '@prisma/client';
import { Queue } from 'bullmq';
import { Socket } from 'node:net';
import {
  normalizeSuperAdminPermissions,
  SUPER_ADMIN_FULL_ACCESS,
  SUPER_ADMIN_PERMISSION_CATALOG,
  SuperAdminPermissionEntry,
} from '../auth/super-admin-permissions';
import { MailService } from '../common/mail/mail.service';

type EnvironmentVariableDefinition = {
  key: string;
  label: string;
  category: string;
  description: string;
  envName?: string;
  settingKey?: string;
  editable: boolean;
  sensitive?: boolean;
  liveUpdate?: boolean;
  defaultValue?: string;
};

type EnvironmentVariableSnapshot = {
  key: string;
  label: string;
  category: string;
  description: string;
  editable: boolean;
  sensitive: boolean;
  liveUpdate: boolean;
  defaultValue: string | null;
  value: string | null;
  previewValue: string;
  envName: string | null;
  settingKey: string | null;
  source: 'process_env' | 'platform_setting' | 'default' | 'unset';
  lockedByProcessEnv: boolean;
};

const ENVIRONMENT_RESTART_KEYS = [
  'environment_restart_requested_at',
  'environment_restart_requested_by',
  'environment_restart_reason',
] as const;

@Injectable()
export class SettingsService implements OnModuleInit {
  private readonly logger = new Logger(SettingsService.name);
  private readonly superAdminPermissionsRegistryKey =
    'super_admin_permissions_registry';
  private readonly environmentVariableCatalog: EnvironmentVariableDefinition[] = [
    {
      key: 'DATABASE_URL',
      label: 'DATABASE_URL',
      category: 'Database',
      description: 'Connexion primaire PostgreSQL.',
      envName: 'DATABASE_URL',
      editable: false,
      sensitive: true,
    },
    {
      key: 'CONNECTION_POOL_SIZE',
      label: 'CONNECTION_POOL_SIZE',
      category: 'Database',
      description: 'Taille du pool de connexions DB.',
      envName: 'CONNECTION_POOL_SIZE',
      editable: false,
    },
    {
      key: 'SMTP_HOST',
      label: 'SMTP_HOST',
      category: 'Email',
      description: 'Serveur SMTP transactionnel.',
      settingKey: 'smtp_host',
      editable: true,
      defaultValue: 'localhost',
      liveUpdate: true,
    },
    {
      key: 'SMTP_PORT',
      label: 'SMTP_PORT',
      category: 'Email',
      description: 'Port SMTP.',
      settingKey: 'smtp_port',
      editable: true,
      defaultValue: '587',
      liveUpdate: true,
    },
    {
      key: 'SMTP_USER',
      label: 'SMTP_USER',
      category: 'Email',
      description: 'Utilisateur SMTP.',
      settingKey: 'smtp_user',
      editable: true,
      liveUpdate: true,
    },
    {
      key: 'SMTP_PASSWORD',
      label: 'SMTP_PASSWORD',
      category: 'Email',
      description: 'Mot de passe SMTP.',
      settingKey: 'smtp_pass',
      editable: true,
      sensitive: true,
      liveUpdate: true,
    },
    {
      key: 'PAYMENT_PROVIDER',
      label: 'PAYMENT_PROVIDER',
      category: 'Paiements',
      description: 'Fournisseur de paiement principal.',
      settingKey: 'payment_provider',
      editable: true,
      defaultValue: 'manual',
      liveUpdate: true,
    },
    {
      key: 'PAYMENT_WEBHOOK_URL',
      label: 'PAYMENT_WEBHOOK_URL',
      category: 'Paiements',
      description: 'URL de webhook paiement.',
      settingKey: 'payment_webhook_url',
      editable: true,
      liveUpdate: true,
    },
    {
      key: 'STORAGE_PROVIDER',
      label: 'STORAGE_PROVIDER',
      category: 'Stockage',
      description: 'Provider de stockage des backups et exports.',
      envName: 'STORAGE_PROVIDER',
      settingKey: 'storage_provider',
      editable: true,
      defaultValue: 'local',
      liveUpdate: true,
    },
    {
      key: 'STORAGE_PATH',
      label: 'STORAGE_PATH',
      category: 'Stockage',
      description: 'Chemin local de stockage.',
      envName: 'STORAGE_PATH',
      settingKey: 'storage_path',
      editable: true,
      liveUpdate: true,
    },
    {
      key: 'STORAGE_ENDPOINT',
      label: 'STORAGE_ENDPOINT',
      category: 'Stockage',
      description: 'Endpoint S3/R2.',
      envName: 'STORAGE_ENDPOINT',
      settingKey: 'storage_endpoint',
      editable: true,
      liveUpdate: true,
    },
    {
      key: 'STORAGE_REGION',
      label: 'STORAGE_REGION',
      category: 'Stockage',
      description: 'Region de stockage.',
      envName: 'STORAGE_REGION',
      settingKey: 'storage_region',
      editable: true,
      defaultValue: 'us-east-1',
      liveUpdate: true,
    },
    {
      key: 'STORAGE_BUCKET',
      label: 'STORAGE_BUCKET',
      category: 'Stockage',
      description: 'Bucket S3/R2.',
      envName: 'STORAGE_BUCKET',
      settingKey: 's3_bucket',
      editable: true,
      liveUpdate: true,
    },
    {
      key: 'STORAGE_ACCESS_KEY_ID',
      label: 'STORAGE_ACCESS_KEY_ID',
      category: 'Stockage',
      description: 'Cle publique du stockage distant.',
      envName: 'STORAGE_ACCESS_KEY_ID',
      settingKey: 'storage_access_key',
      editable: true,
      sensitive: true,
      liveUpdate: true,
    },
    {
      key: 'STORAGE_SECRET_ACCESS_KEY',
      label: 'STORAGE_SECRET_ACCESS_KEY',
      category: 'Stockage',
      description: 'Cle secrete du stockage distant.',
      envName: 'STORAGE_SECRET_ACCESS_KEY',
      settingKey: 'storage_secret_key',
      editable: true,
      sensitive: true,
      liveUpdate: true,
    },
    {
      key: 'REDIS_HOST',
      label: 'REDIS_HOST',
      category: 'Queue',
      description: 'Hote Redis BullMQ.',
      envName: 'REDIS_HOST',
      editable: false,
    },
    {
      key: 'REDIS_PORT',
      label: 'REDIS_PORT',
      category: 'Queue',
      description: 'Port Redis BullMQ.',
      envName: 'REDIS_PORT',
      editable: false,
    },
    {
      key: 'REDIS_PASSWORD',
      label: 'REDIS_PASSWORD',
      category: 'Queue',
      description: 'Mot de passe Redis BullMQ.',
      envName: 'REDIS_PASSWORD',
      editable: false,
      sensitive: true,
    },
    {
      key: 'JWT_SECRET',
      label: 'JWT_SECRET',
      category: 'Securite',
      description: 'Secret de signature JWT.',
      envName: 'JWT_SECRET',
      editable: false,
      sensitive: true,
    },
    {
      key: 'SESSION_SECRET',
      label: 'SESSION_SECRET',
      category: 'Securite',
      description: 'Secret de session applicative.',
      envName: 'SESSION_SECRET',
      editable: false,
      sensitive: true,
    },
    {
      key: 'ENCRYPTION_KEY',
      label: 'ENCRYPTION_KEY',
      category: 'Securite',
      description: 'Cle de chiffrement applicative.',
      envName: 'ENCRYPTION_KEY',
      editable: false,
      sensitive: true,
    },
  ];

  constructor(
    private prisma: PrismaService,
    private auditService: AuditService,
    private readonly mailService: MailService,
    @Optional()
    @InjectQueue('backups')
    private backupsQueue?: Queue,
  ) {}

  private getActorId(user?: any): string | null {
    return user?.sub ?? user?.id ?? null;
  }

  private getActorEmail(user?: any): string {
    return user?.email ?? 'unknown@system.local';
  }

  private getDefaultSuperAdminPermissions() {
    return [SUPER_ADMIN_FULL_ACCESS];
  }

  private async getSuperAdminPermissionRegistry() {
    const record = await this.prisma.findPlatformSetting(
      this.superAdminPermissionsRegistryKey,
    );

    if (!record?.value) {
      return {} as Record<string, SuperAdminPermissionEntry>;
    }

    try {
      return JSON.parse(record.value) as Record<string, SuperAdminPermissionEntry>;
    } catch {
      return {} as Record<string, SuperAdminPermissionEntry>;
    }
  }

  private async saveSuperAdminPermissionRegistry(
    registry: Record<string, SuperAdminPermissionEntry>,
  ) {
    await this.prisma.upsertPlatformSetting(
      this.superAdminPermissionsRegistryKey,
      JSON.stringify(registry),
      'Registre des permissions super admin',
    );
  }

  private resolveSuperAdminPermissions(
    registry: Record<string, SuperAdminPermissionEntry>,
    userId: string,
  ) {
    const permissions = registry[userId]?.permissions?.length
      ? registry[userId].permissions
      : this.getDefaultSuperAdminPermissions();

    return [...new Set(permissions)];
  }

  private async setSuperAdminPermissions(
    userId: string,
    permissions: string[],
    user?: any,
    notes?: string | null,
  ) {
    const normalized = normalizeSuperAdminPermissions(permissions);

    if (!normalized.length) {
      throw new BadRequestException(
        'Au moins une permission super admin est requise.',
      );
    }

    const registry = await this.getSuperAdminPermissionRegistry();
    registry[userId] = {
      permissions: normalized,
      notes: notes ?? registry[userId]?.notes ?? null,
      updatedAt: new Date().toISOString(),
      updatedBy: this.getActorId(user),
      updatedByEmail: this.getActorEmail(user),
    };

    await this.saveSuperAdminPermissionRegistry(registry);
    return registry[userId];
  }

  private async removeSuperAdminPermissions(userId: string) {
    const registry = await this.getSuperAdminPermissionRegistry();
    if (!registry[userId]) {
      return;
    }
    delete registry[userId];
    await this.saveSuperAdminPermissionRegistry(registry);
  }

  private mapSuperAdmin(
    admin: {
      id: string;
      email: string;
      name: string | null;
      firstName?: string | null;
      lastName?: string | null;
      role: Role;
      createdAt: Date;
      lastLoginAt: Date | null;
      isActive?: boolean;
    },
    registry: Record<string, SuperAdminPermissionEntry>,
  ) {
    return {
      id: admin.id,
      email: admin.email,
      name:
        admin.name ||
        [admin.firstName, admin.lastName].filter(Boolean).join(' ').trim() ||
        admin.email,
      role: admin.role,
      createdAt: admin.createdAt,
      lastLoginAt: admin.lastLoginAt,
      isActive: admin.isActive ?? true,
      permissions: this.resolveSuperAdminPermissions(registry, admin.id),
      notes: registry[admin.id]?.notes ?? null,
      updatedAt: registry[admin.id]?.updatedAt ?? null,
    };
  }

  private async enrichLoginLogs(userId: string, logs: any[]) {
    if (!Array.isArray(logs) || logs.length === 0) {
      return [];
    }

    const history = await this.prisma.loginLog.findMany({
      where: {
        userId,
        createdAt: {
          gte: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000),
        },
      },
      orderBy: { createdAt: 'desc' },
      take: 200,
      select: {
        id: true,
        ip: true,
        success: true,
        createdAt: true,
      },
    });

    return logs.map((log) => {
      const createdAt = new Date(log.createdAt);
      const hour = createdAt.getHours();
      const otherSuccessfulIps = new Set(
        history
          .filter((entry) => entry.id !== log.id && entry.success && entry.ip)
          .map((entry) => entry.ip),
      );
      const failuresLastHour = history.filter((entry) => {
        const delta = createdAt.getTime() - new Date(entry.createdAt).getTime();
        return !entry.success && delta >= 0 && delta <= 60 * 60 * 1000;
      }).length;

      const flags: string[] = [];

      if (log.success && log.ip && !otherSuccessfulIps.has(log.ip)) {
        flags.push('Nouvelle IP');
      }

      if (hour <= 5 || hour >= 23) {
        flags.push('Heure inhabituelle');
      }

      if (failuresLastHour >= 3) {
        flags.push('Echecs repetes');
      }

      return {
        ...log,
        suspicious: flags.length > 0,
        suspiciousFlags: flags,
      };
    });
  }

  private maskEnvironmentValue(key: string, value?: string | null) {
    const next = String(value || '');
    if (!next) {
      return '';
    }

    if (key === 'DATABASE_URL') {
      try {
        const url = new URL(next);
        return `${url.protocol}//***@${url.host}${url.pathname}`;
      } catch {
        return '***';
      }
    }

    if (next.length <= 6) {
      return '*'.repeat(next.length);
    }

    return `${next.slice(0, 2)}${'*'.repeat(Math.max(next.length - 4, 2))}${next.slice(-2)}`;
  }

  private mapEnvironmentPreview(
    definition: EnvironmentVariableDefinition,
    value?: string | null,
  ) {
    const next = String(value || '');
    if (!next) {
      return '';
    }

    return definition.sensitive
      ? this.maskEnvironmentValue(definition.key, next)
      : next;
  }

  private async buildEnvironmentSnapshot() {
    const settingKeys = this.environmentVariableCatalog
      .map((entry) => entry.settingKey)
      .filter(Boolean) as string[];
    const settings = await this.prisma.findPlatformSettingsMap([
      ...settingKeys,
      ...ENVIRONMENT_RESTART_KEYS,
    ]);

    const items: EnvironmentVariableSnapshot[] = this.environmentVariableCatalog.map(
      (definition) => {
        const processValue = definition.envName
          ? process.env[definition.envName]
          : undefined;
        const settingValue = definition.settingKey
          ? settings[definition.settingKey]
          : undefined;
        const defaultValue = definition.defaultValue;

        const effectiveValue =
          processValue ?? settingValue ?? defaultValue ?? '';

        const source: EnvironmentVariableSnapshot['source'] = processValue
          ? 'process_env'
          : settingValue
            ? 'platform_setting'
            : defaultValue
              ? 'default'
              : 'unset';

        const lockedByProcessEnv = Boolean(
          processValue && definition.settingKey,
        );

        return {
          key: definition.key,
          label: definition.label,
          category: definition.category,
          description: definition.description,
          editable: definition.editable,
          sensitive: definition.sensitive === true,
          liveUpdate: definition.liveUpdate === true,
          defaultValue: defaultValue ?? null,
          value:
            definition.editable || !definition.sensitive
              ? effectiveValue || null
              : null,
          previewValue: this.mapEnvironmentPreview(
            definition,
            effectiveValue || null,
          ),
          envName: definition.envName || null,
          settingKey: definition.settingKey || null,
          source,
          lockedByProcessEnv,
        };
      },
    );

    return {
      items,
      sections: Array.from(new Set(items.map((item) => item.category))).map(
        (category) => ({
          category,
          items: items.filter((item) => item.category === category),
        }),
      ),
      restart: {
        requestedAt: settings.environment_restart_requested_at || null,
        requestedBy: settings.environment_restart_requested_by || null,
        reason: settings.environment_restart_reason || null,
      },
    };
  }

  async onModuleInit() {
    const defaultSettings = [
      {
        key: 'brand_logo',
        value: 'https://lingua-manager.com/logo.png',
        description: 'URL du logo de la plateforme',
      },
      {
        key: 'brand_favicon',
        value: 'https://lingua-manager.com/favicon.ico',
        description: 'URL du favicon',
      },
      {
        key: 'brand_name',
        value: 'LinguaManager',
        description: 'Nom commercial de la plateforme',
      },
      {
        key: 'brand_primary_color',
        value: '#1e40af',
        description: 'Couleur primaire de la plateforme',
      },
      {
        key: 'platform_name',
        value: 'LinguaManager',
        description: 'Nom de la plateforme',
      },
      {
        key: 'support_email',
        value: 'support@linguamanager.cm',
        description: 'Email principal de support',
      },
      {
        key: 'smtp_host',
        value: 'localhost',
        description: 'Host SMTP pour les emails',
      },
      { key: 'smtp_port', value: '587', description: 'Port SMTP' },
      {
        key: 'whatsapp_api_key',
        value: '',
        description: 'Clé API Meta pour WhatsApp',
      },
      {
        key: 'whatsapp_instance_id',
        value: '',
        description: "ID de l'instance WhatsApp",
      },
      {
        key: 'security_2fa_enforced',
        value: 'false',
        description: '2FA forcee globalement',
      },
      {
        key: 'max_login_attempts',
        value: '5',
        description: 'Nombre maximum de tentatives de connexion',
      },
      {
        key: 'maintenance_mode_enabled',
        value: 'false',
        description: 'Mode maintenance active ou planifie',
      },
      {
        key: 'maintenance_mode_message',
        value: 'Maintenance planifiee en cours. Nous revenons tres bientot.',
        description: 'Message affiche pendant la maintenance',
      },
      {
        key: 'maintenance_mode_starts_at',
        value: '',
        description: 'Date de debut de maintenance planifiee',
      },
      {
        key: 'maintenance_mode_estimated_hours',
        value: '2',
        description: 'Duree estimee de maintenance en heures',
      },
      {
        key: 'maintenance_mode_allow_super_admins',
        value: 'true',
        description: 'Autoriser les super admins pendant la maintenance',
      },
      {
        key: 'maintenance_mode_allowed_admin_emails',
        value: '[]',
        description: 'Emails des admins d ecole autorises pendant la maintenance',
      },
      {
        key: 'maintenance_mode_updated_at',
        value: '',
        description: 'Derniere mise a jour du mode maintenance',
      },
      {
        key: 'maintenance_mode_updated_by',
        value: '',
        description: 'Dernier acteur ayant modifie le mode maintenance',
      },
      {
        key: 'payment_provider',
        value: 'manual',
        description: 'Fournisseur de paiement principal',
      },
      {
        key: 'payment_webhook_url',
        value: '',
        description: 'URL webhook fournisseur de paiement',
      },
      {
        key: 'storage_provider',
        value: 'local',
        description: 'Provider de stockage',
      },
      {
        key: 'storage_path',
        value: 'backups',
        description: 'Chemin local de stockage',
      },
      {
        key: 'storage_endpoint',
        value: '',
        description: 'Endpoint stockage distant',
      },
      {
        key: 'storage_region',
        value: 'us-east-1',
        description: 'Region stockage',
      },
      {
        key: 'storage_access_key',
        value: '',
        description: 'Cle acces stockage',
      },
      {
        key: 'storage_secret_key',
        value: '',
        description: 'Secret acces stockage',
      },
      {
        key: 'environment_restart_requested_at',
        value: '',
        description: 'Derniere demande de redemarrage des services',
      },
      {
        key: 'environment_restart_requested_by',
        value: '',
        description: 'Acteur de la derniere demande de redemarrage',
      },
      {
        key: 'environment_restart_reason',
        value: '',
        description: 'Motif de redemarrage des services',
      },
    ];

    const usingDatabaseTable = await this.prisma.hasPlatformSettingsTable();
    if (!usingDatabaseTable) {
      this.logger.warn(
        'Platform settings table inaccessible. Falling back to local runtime store.',
      );
    }

    for (const s of defaultSettings) {
      try {
        const existing = await this.prisma.findPlatformSetting(s.key);
        if (!existing) {
          await this.prisma.upsertPlatformSetting(
            s.key,
            s.value,
            s.description,
          );
        }
      } catch (error: any) {
        this.logger.warn(
          `Default setting "${s.key}" not seeded: ${error?.message || 'unknown error'}`,
        );
      }
    }
  }

  async findAll() {
    return this.prisma.listPlatformSettings();
  }

  async findByKey(key: string) {
    return this.prisma.findPlatformSetting(key);
  }

  async update(key: string, value: string, user?: any) {
    const result = await this.prisma.upsertPlatformSetting(
      key,
      value,
      `Parametre ${key}`,
    );

    if (user) {
      await this.auditService.createLog({
        userId: this.getActorId(user) || 'SYSTEM',
        userEmail: this.getActorEmail(user),
        action: 'UPDATE',
        entityType: 'SETTINGS',
        entityId: key,
        details: `Paramètre ${key} mis à jour : ${value}`,
      });
    }
    return result;
  }

  async updateMany(settings: { key: string; value: string }[], user?: any) {
    const updates = settings.map((s) =>
      this.prisma.upsertPlatformSetting(
        s.key,
        s.value,
        `Parametre ${s.key}`,
      ),
    );
    const results = await Promise.all(updates);

    if (user) {
      await this.auditService.createLog({
        userId: this.getActorId(user) || 'SYSTEM',
        userEmail: this.getActorEmail(user),
        action: 'UPDATE',
        entityType: 'SETTINGS',
        entityId: 'multiple',
        details: `Mise à jour groupée de ${settings.length} paramètres`,
      });
    }
    return results;
  }

  async findEnvironmentVariables() {
    const snapshot = await this.buildEnvironmentSnapshot();
    return {
      ...snapshot,
      stats: {
        total: snapshot.items.length,
        editable: snapshot.items.filter((item) => item.editable).length,
        lockedByProcessEnv: snapshot.items.filter((item) => item.lockedByProcessEnv).length,
        sensitive: snapshot.items.filter((item) => item.sensitive).length,
      },
    };
  }

  async updateEnvironmentVariables(
    data: { key: string; value: string }[],
    user?: any,
  ) {
    if (!Array.isArray(data) || data.length === 0) {
      throw new BadRequestException('Aucune variable a mettre a jour.');
    }

    const editableDefinitions = new Map(
      this.environmentVariableCatalog
        .filter((item) => item.editable && item.settingKey)
        .map((item) => [item.key, item]),
    );

    const uniqueUpdates = new Map<string, string>();
    for (const item of data) {
      const key = String(item?.key || '').trim();
      if (!editableDefinitions.has(key)) {
        throw new BadRequestException(
          `Variable non editable ou inconnue: ${key || 'N/A'}.`,
        );
      }
      uniqueUpdates.set(key, String(item?.value ?? ''));
    }

    const results = await Promise.all(
      Array.from(uniqueUpdates.entries()).map(([key, value]) => {
        const definition = editableDefinitions.get(key)!;
        return this.prisma.upsertPlatformSetting(
          definition.settingKey!,
          value,
          `Environment override ${key}`,
        );
      }),
    );

    await this.auditService.createLog({
      userId: this.getActorId(user) || 'SYSTEM',
      userEmail: this.getActorEmail(user),
      action: 'UPDATE',
      entityType: 'ENVIRONMENT',
      entityId: 'platform',
      details: `Variables environnement mises a jour: ${Array.from(uniqueUpdates.keys()).join(', ')}`,
    });

    return {
      success: true,
      updated: results.length,
      snapshot: await this.findEnvironmentVariables(),
    };
  }

  async requestEnvironmentRestart(
    data: { reason?: string | null },
    user?: any,
  ) {
    const requestedAt = new Date().toISOString();
    const requestedBy = this.getActorEmail(user);
    const reason = String(data?.reason || '').trim();

    await Promise.all([
      this.prisma.upsertPlatformSetting(
        'environment_restart_requested_at',
        requestedAt,
        'Derniere demande de redemarrage des services',
      ),
      this.prisma.upsertPlatformSetting(
        'environment_restart_requested_by',
        requestedBy,
        'Acteur de la derniere demande de redemarrage',
      ),
      this.prisma.upsertPlatformSetting(
        'environment_restart_reason',
        reason,
        'Motif de redemarrage des services',
      ),
    ]);

    await this.auditService.createLog({
      userId: this.getActorId(user) || 'SYSTEM',
      userEmail: requestedBy,
      action: 'RESTART_REQUESTED',
      entityType: 'ENVIRONMENT',
      entityId: 'platform',
      details: reason || 'Demande de redemarrage des services',
    });

    return {
      success: true,
      requestedAt,
      requestedBy,
      reason: reason || null,
      message:
        'Demande de redemarrage enregistree. Le redemarrage effectif reste a executer sur l infrastructure.',
    };
  }

  async testEmail() {
    const [hostSetting, portSetting] = await Promise.all([
      this.findByKey('smtp_host'),
      this.findByKey('smtp_port'),
    ]);

    const host = hostSetting?.value;
    const port = Number(portSetting?.value || '587');

    if (!host || Number.isNaN(port)) {
      throw new BadRequestException('Configuration SMTP invalide (host/port manquants).');
    }

    await new Promise<void>((resolve, reject) => {
      const socket = new Socket();
      const timeout = setTimeout(() => {
        socket.destroy();
        reject(new BadRequestException('Timeout connexion SMTP.'));
      }, 5000);

      socket.once('error', (err) => {
        clearTimeout(timeout);
        reject(
          new BadRequestException(
            `Connexion SMTP echouee (${host}:${port}) - ${err.message}`,
          ),
        );
      });

      socket.connect(port, host, () => {
        clearTimeout(timeout);
        socket.write('EHLO linguamanager.cm\r\nQUIT\r\n');
        socket.end();
        resolve();
      });
    });

    const delivery = await this.mailService.sendTestEmail();

    return {
      message: `Connexion SMTP reussie vers ${host}:${port}`,
      delivery,
    };
  }

  async testWhatsApp() {
    const [tokenSetting, phoneIdSetting] = await Promise.all([
      this.findByKey('whatsapp_api_key'),
      this.findByKey('whatsapp_instance_id'),
    ]);

    const token = tokenSetting?.value;
    const phoneNumberId = phoneIdSetting?.value;

    if (!token || !phoneNumberId) {
      throw new BadRequestException('Configuration WhatsApp incomplete (token ou phone_number_id).');
    }

    const response = await fetch(
      `https://graph.facebook.com/v20.0/${phoneNumberId}?fields=id,display_phone_number`,
      {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      },
    );

    if (!response.ok) {
      const body = await response.text();
      throw new BadRequestException(
        `Test WhatsApp echoue (${response.status}) : ${body}`,
      );
    }

    return { message: 'Connexion WhatsApp validee (Meta Cloud API).' };
  }

  async triggerBackup(user: any) {
    const timestamp = new Date().toISOString();

    await Promise.all([
      this.prisma.upsertPlatformSetting(
        'backup_last_triggered_at',
        timestamp,
        'Dernier declenchement manuel de sauvegarde',
      ),
      this.prisma.upsertPlatformSetting(
        'backup_last_status',
        'PENDING',
        'Statut du dernier backup manuel',
      ),
    ]);

    if (user) {
      await this.auditService.createLog({
        userId: this.getActorId(user) || 'SYSTEM',
        userEmail: this.getActorEmail(user),
        action: 'TRIGGER_BACKUP_REQUESTED',
        entityType: 'SYSTEM',
        entityId: 'database',
        details: 'Sauvegarde manuelle declenchee depuis le tableau de bord',
      });
    }

    if (!this.backupsQueue) {
      this.logger.warn('BullMQ disabled: backup request recorded without queue worker.');
      return {
        message: 'Sauvegarde demandee, mais la file BullMQ est desactivee dans cet environnement.',
        status: 'DISABLED',
        jobId: null,
        triggeredAt: timestamp,
      };
    }

    const job = await this.backupsQueue.add(
      'platform-backup',
      {
        triggeredByUserId: this.getActorId(user) || 'SYSTEM',
        triggeredByEmail: this.getActorEmail(user),
      },
      {
        removeOnComplete: 100,
        removeOnFail: 100,
      },
    );

    return {
      message: 'Sauvegarde declenchee et placee en file de traitement.',
      status: 'QUEUED',
      jobId: job.id,
      triggeredAt: timestamp,
    };
  }

  // --- EMAIL TEMPLATES ---

  async findAllEmailTemplates() {
    return this.prisma.emailTemplate.findMany();
  }

  async updateEmailTemplate(id: string, data: any) {
    return this.prisma.emailTemplate.update({
      where: { id },
      data,
    });
  }

  // --- WHATSAPP TEMPLATES ---

  async findAllWhatsAppTemplates() {
    return this.prisma.whatsAppTemplate.findMany();
  }

  async updateWhatsAppTemplate(id: string, data: any) {
    // Keep templates in PENDING until provider approval webhook marks them APPROVED.
    return this.prisma.whatsAppTemplate.update({
      where: { id },
      data: {
        ...data,
        status: 'PENDING',
        isActive: false, // Cannot be active until approved.
      },
    });
  }

  // --- BRANDING ---

  async updateBranding(
    data: { logoUrl?: string; primaryColor?: string },
    user: any,
  ) {
    const updates: any[] = [];
    if (data.logoUrl) {
      updates.push(this.update('brand_logo', data.logoUrl, user));
    }
    if (data.primaryColor) {
      updates.push(this.update('brand_primary_color', data.primaryColor, user));
    }
    return Promise.all(updates);
  }

  // --- SUPER ADMIN MANAGEMENT ---

  async findAllSuperAdmins() {
    const [admins, registry] = await Promise.all([
      this.prisma.user.findMany({
        where: { role: Role.SUPER_ADMIN },
        select: {
          id: true,
          email: true,
          name: true,
          firstName: true,
          lastName: true,
          role: true,
          isActive: true,
          createdAt: true,
          lastLoginAt: true,
        },
        orderBy: [{ isActive: 'desc' }, { createdAt: 'asc' }],
      }),
      this.getSuperAdminPermissionRegistry(),
    ]);

    return admins.map((admin) => this.mapSuperAdmin(admin, registry));
  }

  async findSuperAdminPermissionCatalog() {
    return SUPER_ADMIN_PERMISSION_CATALOG;
  }

  async findMyAccess(user: any) {
    const actorId = this.getActorId(user);
    if (!actorId) {
      throw new UnauthorizedException('Contexte utilisateur invalide.');
    }

    const registry = await this.getSuperAdminPermissionRegistry();
    return {
      role: user.role,
      permissions:
        user.role === Role.SUPER_ADMIN
          ? this.resolveSuperAdminPermissions(registry, actorId)
          : [],
      catalog: SUPER_ADMIN_PERMISSION_CATALOG,
    };
  }

  async createSuperAdmin(
    data: {
      email: string;
      name: string;
      password: string;
      permissions?: string[];
      notes?: string;
    },
    user: any,
  ) {
    const email = String(data.email || '').trim().toLowerCase();
    const name = String(data.name || '').trim();
    if (!email || !name || !data.password) {
      throw new BadRequestException('Nom, email et mot de passe sont requis.');
    }

    const existing = await this.prisma.user.findUnique({
      where: { email },
      select: { id: true },
    });

    if (existing) {
      throw new BadRequestException('Cet email est deja utilise.');
    }

    const hashedPassword = await bcrypt.hash(data.password, 10);
    const newAdmin = await this.prisma.user.create({
      data: {
        email,
        name,
        password: hashedPassword,
        role: Role.SUPER_ADMIN,
        isActive: true,
      },
    });

    await this.setSuperAdminPermissions(
      newAdmin.id,
      data.permissions?.length
        ? data.permissions
        : this.getDefaultSuperAdminPermissions(),
      user,
      data.notes,
    );

    await this.auditService.createLog({
      userId: this.getActorId(user) || 'SYSTEM',
      userEmail: this.getActorEmail(user),
      action: 'CREATE',
      entityType: 'USER',
      entityId: newAdmin.id,
      details: `Nouveau Super Admin cree : ${email}`,
    });

    const registry = await this.getSuperAdminPermissionRegistry();
    return this.mapSuperAdmin(newAdmin, registry);
  }

  async updateSuperAdminPermissions(
    id: string,
    data: { permissions: string[]; notes?: string | null },
    user: any,
  ) {
    const target = await this.prisma.user.findUnique({
      where: { id },
      select: {
        id: true,
        email: true,
        name: true,
        firstName: true,
        lastName: true,
        role: true,
        isActive: true,
        createdAt: true,
        lastLoginAt: true,
      },
    });

    if (!target || target.role !== Role.SUPER_ADMIN) {
      throw new BadRequestException('Super Admin introuvable.');
    }

    const updatedEntry = await this.setSuperAdminPermissions(
      id,
      data.permissions,
      user,
      data.notes,
    );

    await this.auditService.createLog({
      userId: this.getActorId(user) || 'SYSTEM',
      userEmail: this.getActorEmail(user),
      action: 'UPDATE',
      entityType: 'USER',
      entityId: target.id,
      details: `Permissions super admin mises a jour : ${updatedEntry.permissions.join(', ')}`,
    });

    const registry = await this.getSuperAdminPermissionRegistry();
    return this.mapSuperAdmin(target, registry);
  }

  async deleteSuperAdmin(id: string, adminPass: string, user: any) {
    const actorId = this.getActorId(user);
    if (!actorId) {
      throw new UnauthorizedException('Contexte utilisateur invalide pour cette action.');
    }

    const admin = await this.prisma.user.findUnique({ where: { id: actorId } });
    if (!admin || !admin.password) {
      throw new UnauthorizedException('Authentification administrative echouee.');
    }

    const isMatch = await bcrypt.compare(adminPass, admin.password);
    if (!isMatch) {
      throw new UnauthorizedException('Mot de passe administrateur incorrect.');
    }

    const count = await this.prisma.user.count({
      where: { role: Role.SUPER_ADMIN },
    });
    if (count <= 1 && id === actorId) {
      throw new UnauthorizedException('Impossible de supprimer le dernier Super Admin.');
    }

    const relations = await this.prisma.user.findUnique({
      where: { id },
      select: {
        _count: {
          select: {
            createdSupportTickets: true,
          },
        },
      },
    });

    if ((relations?._count.createdSupportTickets || 0) > 0) {
      throw new BadRequestException(
        'Impossible de supprimer un super admin ayant cree des tickets support. Desactivez ce compte a la place.',
      );
    }

    const deletedOperation = this.prisma.user.delete({ where: { id } });
    const [, , , , , , , deleted] = await this.prisma.$transaction([
      this.prisma.loginLog.deleteMany({ where: { userId: id } }),
      this.prisma.notification.deleteMany({ where: { userId: id } }),
      this.prisma.refreshToken.deleteMany({ where: { userId: id } }),
      this.prisma.supportTicketReply.deleteMany({ where: { authorId: id } }),
      this.prisma.supportTicket.updateMany({
        where: { assignedToId: id },
        data: { assignedToId: null },
      }),
      this.prisma.paymentTransaction.updateMany({
        where: { adminId: id },
        data: { adminId: null },
      }),
      this.prisma.impersonationSession.deleteMany({
        where: {
          OR: [{ superAdminId: id }, { targetUserId: id }],
        },
      }),
      deletedOperation,
    ]);
    await this.removeSuperAdminPermissions(id);

    await this.auditService.createLog({
      userId: this.getActorId(user) || 'SYSTEM',
      userEmail: this.getActorEmail(user),
      action: 'DELETE',
      entityType: 'USER',
      entityId: id,
      details: `Super Admin supprime : ${deleted.email}`,
    });

    return { message: 'Super Admin supprime avec succes.' };
  }

  // --- GLOBAL USERS ---

  async findAllUsers(filters: {
    search?: string;
    role?: string;
    status?: string;
    page?: number;
    limit?: number;
  }) {
    const page = Math.max(filters.page || 1, 1);
    const limit = Math.min(Math.max(filters.limit || 20, 1), 100);
    const skip = (page - 1) * limit;
    const search = String(filters.search || '').trim();

    const where: any = {
      ...(filters.role ? { role: filters.role } : {}),
      ...(filters.status === 'active' ? { isActive: true } : {}),
      ...(filters.status === 'inactive' ? { isActive: false } : {}),
      ...(search
        ? {
            OR: [
              { email: { contains: search, mode: 'insensitive' } },
              { name: { contains: search, mode: 'insensitive' } },
              { firstName: { contains: search, mode: 'insensitive' } },
              { lastName: { contains: search, mode: 'insensitive' } },
              {
                school: {
                  is: { name: { contains: search, mode: 'insensitive' } },
                },
              },
            ],
          }
        : {}),
    };

    const [users, total, activeCount, superAdminCount] = await Promise.all([
      this.prisma.user.findMany({
        where,
        select: {
          id: true,
          email: true,
          name: true,
          firstName: true,
          lastName: true,
          role: true,
          isActive: true,
          createdAt: true,
          lastLoginAt: true,
          school: {
            select: {
              id: true,
              name: true,
              city: true,
              subscriptionStatus: true,
            },
          },
          _count: {
            select: {
              loginLogs: true,
              createdSupportTickets: true,
              assignedSupportTickets: true,
            },
          },
        },
        orderBy: [{ lastLoginAt: 'desc' }, { createdAt: 'desc' }],
        skip,
        take: limit,
      }),
      this.prisma.user.count({ where }),
      this.prisma.user.count({ where: { ...where, isActive: true } }),
      this.prisma.user.count({ where: { ...where, role: Role.SUPER_ADMIN } }),
    ]);

    return {
      users: users.map((entry) => ({
        id: entry.id,
        email: entry.email,
        name:
          entry.name ||
          [entry.firstName, entry.lastName].filter(Boolean).join(' ').trim() ||
          entry.email,
        firstName: entry.firstName,
        lastName: entry.lastName,
        role: entry.role,
        isActive: entry.isActive,
        createdAt: entry.createdAt,
        lastLoginAt: entry.lastLoginAt,
        school: entry.school,
        loginCount: entry._count.loginLogs,
        supportTicketsCreated: entry._count.createdSupportTickets,
        supportTicketsAssigned: entry._count.assignedSupportTickets,
      })),
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.max(Math.ceil(total / limit), 1),
      },
      stats: {
        total,
        active: activeCount,
        inactive: total - activeCount,
        superAdmins: superAdminCount,
      },
    };
  }

  async findUserById(id: string) {
    const user = await this.prisma.user.findUnique({
      where: { id },
      select: {
        id: true,
        email: true,
        name: true,
        firstName: true,
        lastName: true,
        role: true,
        isActive: true,
        invitedAt: true,
        createdAt: true,
        updatedAt: true,
        lastLoginAt: true,
        school: {
          select: {
            id: true,
            name: true,
            city: true,
            subscriptionStatus: true,
            subscriptionEnd: true,
          },
        },
        loginLogs: {
          orderBy: { createdAt: 'desc' },
          take: 10,
          select: {
            id: true,
            ip: true,
            userAgent: true,
            success: true,
            createdAt: true,
          },
        },
        _count: {
          select: {
            loginLogs: true,
            notifications: true,
            createdSupportTickets: true,
            assignedSupportTickets: true,
          },
        },
      },
    });

    if (!user) {
      throw new BadRequestException('Utilisateur introuvable.');
    }

    const loginLogs = await this.enrichLoginLogs(id, user.loginLogs);

    return {
      ...user,
      loginLogs,
      name:
        user.name ||
        [user.firstName, user.lastName].filter(Boolean).join(' ').trim() ||
        user.email,
    };
  }

  async findUserLoginLogs(id: string, limit = 50) {
    const logs = await this.prisma.loginLog.findMany({
      where: { userId: id },
      orderBy: { createdAt: 'desc' },
      take: Math.min(Math.max(limit, 1), 200),
    });
    return this.enrichLoginLogs(id, logs);
  }

  async updateUserStatus(id: string, isActive: boolean, user: any) {
    const target = await this.prisma.user.findUnique({
      where: { id },
      select: {
        id: true,
        email: true,
        role: true,
      },
    });

    if (!target) {
      throw new BadRequestException('Utilisateur introuvable.');
    }

    const actorId = this.getActorId(user);
    if (target.role === Role.SUPER_ADMIN && actorId === id && !isActive) {
      throw new BadRequestException(
        'Vous ne pouvez pas desactiver votre propre compte super admin.',
      );
    }

    const updated = await this.prisma.user.update({
      where: { id },
      data: {
        isActive,
        ...(isActive
          ? { lockUntil: null }
          : {
              loginAttempts: 0,
              lockUntil: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000),
            }),
      },
      select: {
        id: true,
        email: true,
        name: true,
        firstName: true,
        lastName: true,
        role: true,
        isActive: true,
        createdAt: true,
        lastLoginAt: true,
      },
    });

    await this.auditService.createLog({
      userId: this.getActorId(user) || 'SYSTEM',
      userEmail: this.getActorEmail(user),
      action: isActive ? 'ACTIVATE' : 'DEACTIVATE',
      entityType: 'USER',
      entityId: updated.id,
      details: `Compte utilisateur ${isActive ? 'active' : 'desactive'} : ${updated.email}`,
    });

    return updated;
  }
}
