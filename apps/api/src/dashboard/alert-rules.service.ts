import { BadRequestException, Injectable } from '@nestjs/common';
import { AuditService } from '../audit/audit.service';
import { PrismaService } from '../prisma/prisma.service';

type AlertRuleCategory =
  | 'system'
  | 'subscription'
  | 'support'
  | 'task'
  | 'notification';

type AlertRuleUnit = 'percent' | 'days' | 'hours' | 'count';
type AlertRuleComparison = 'gte' | 'lte';

type AlertRuleRegistryEntry = {
  enabled?: boolean;
  warningThreshold?: number | null;
  criticalThreshold?: number | null;
  updatedAt?: string;
  updatedBy?: string | null;
  updatedByEmail?: string | null;
};

export type AlertRuleDefinition = {
  key: string;
  label: string;
  description: string;
  category: AlertRuleCategory;
  unit: AlertRuleUnit;
  comparison: AlertRuleComparison;
  defaultEnabled: boolean;
  defaultWarningThreshold: number;
  defaultCriticalThreshold?: number | null;
  min: number;
  max: number;
};

export type AlertRuleSnapshot = {
  key: string;
  label: string;
  description: string;
  category: AlertRuleCategory;
  unit: AlertRuleUnit;
  comparison: AlertRuleComparison;
  enabled: boolean;
  warningThreshold: number;
  criticalThreshold: number | null;
  defaultEnabled: boolean;
  defaultWarningThreshold: number;
  defaultCriticalThreshold: number | null;
  min: number;
  max: number;
  isCustom: boolean;
  updatedAt: string | null;
  updatedBy: string | null;
  updatedByEmail: string | null;
};

const ALERT_RULES_REGISTRY_KEY = 'super_admin_alert_rules_v1';

export const ALERT_RULE_CATALOG: AlertRuleDefinition[] = [
  {
    key: 'system_health',
    label: 'Sante systeme',
    description:
      'Declenche une alerte quand la sante globale se degrade ou que la memoire depasse le seuil.',
    category: 'system',
    unit: 'percent',
    comparison: 'gte',
    defaultEnabled: true,
    defaultWarningThreshold: 85,
    defaultCriticalThreshold: 95,
    min: 50,
    max: 99,
  },
  {
    key: 'subscriptions_expiring',
    label: 'Abonnements expirant bientot',
    description:
      'Remonte les ecoles dont l abonnement approche de l expiration.',
    category: 'subscription',
    unit: 'days',
    comparison: 'lte',
    defaultEnabled: true,
    defaultWarningThreshold: 3,
    defaultCriticalThreshold: 1,
    min: 1,
    max: 30,
  },
  {
    key: 'renewal_requests',
    label: 'Demandes de renouvellement',
    description:
      'Signale les demandes de renouvellement qui restent sans traitement.',
    category: 'subscription',
    unit: 'hours',
    comparison: 'gte',
    defaultEnabled: true,
    defaultWarningThreshold: 24,
    defaultCriticalThreshold: 48,
    min: 1,
    max: 240,
  },
  {
    key: 'support_priority',
    label: 'Tickets support prioritaires',
    description:
      'Declenche des alertes SLA sur les tickets HIGH et CRITICAL encore ouverts.',
    category: 'support',
    unit: 'hours',
    comparison: 'gte',
    defaultEnabled: true,
    defaultWarningThreshold: 3,
    defaultCriticalThreshold: 12,
    min: 1,
    max: 240,
  },
  {
    key: 'scheduled_tasks',
    label: 'Taches planifiees',
    description:
      'Surveille les taches recurrentes qui n ont pas tourne depuis trop longtemps.',
    category: 'task',
    unit: 'hours',
    comparison: 'gte',
    defaultEnabled: true,
    defaultWarningThreshold: 36,
    defaultCriticalThreshold: 72,
    min: 1,
    max: 240,
  },
  {
    key: 'recent_suspensions',
    label: 'Suspensions recentes',
    description:
      'Remonte les ecoles suspendues dans la fenetre de surveillance definie.',
    category: 'subscription',
    unit: 'hours',
    comparison: 'gte',
    defaultEnabled: true,
    defaultWarningThreshold: 24,
    defaultCriticalThreshold: null,
    min: 1,
    max: 168,
  },
  {
    key: 'unread_notifications',
    label: 'Notifications non lues',
    description:
      'Alerte quand les notifications systeme non lues s accumulent dans la boite super admin.',
    category: 'notification',
    unit: 'count',
    comparison: 'gte',
    defaultEnabled: true,
    defaultWarningThreshold: 5,
    defaultCriticalThreshold: 15,
    min: 1,
    max: 200,
  },
];

@Injectable()
export class AlertRulesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  async findAlertRules() {
    const registry = await this.getRegistry();
    const items = ALERT_RULE_CATALOG.map((definition) =>
      this.buildSnapshot(definition, registry[definition.key]),
    );

    const sections = Object.entries(
      items.reduce<Record<string, AlertRuleSnapshot[]>>((accumulator, item) => {
        accumulator[item.category] = accumulator[item.category] || [];
        accumulator[item.category].push(item);
        return accumulator;
      }, {}),
    ).map(([category, rules]) => ({
      category,
      count: rules.length,
      enabled: rules.filter((rule) => rule.enabled).length,
    }));

    return {
      updatedAt: new Date().toISOString(),
      sections,
      stats: {
        total: items.length,
        enabled: items.filter((item) => item.enabled).length,
        customized: items.filter((item) => item.isCustom).length,
      },
      items,
    };
  }

  async getAlertRuleMap() {
    const payload = await this.findAlertRules();
    return payload.items.reduce<Record<string, AlertRuleSnapshot>>(
      (accumulator, item) => {
        accumulator[item.key] = item;
        return accumulator;
      },
      {},
    );
  }

  async updateAlertRules(
    patches: Array<{
      key: string;
      enabled?: boolean;
      warningThreshold?: number | null;
      criticalThreshold?: number | null;
    }>,
    user?: any,
  ) {
    if (!Array.isArray(patches) || patches.length === 0) {
      throw new BadRequestException('Aucune regle a mettre a jour.');
    }

    const registry = await this.getRegistry();

    for (const patch of patches) {
      const definition = ALERT_RULE_CATALOG.find((entry) => entry.key === patch.key);
      if (!definition) {
        throw new BadRequestException(`Regle inconnue: ${patch.key}`);
      }

      const current = this.buildSnapshot(definition, registry[definition.key]);
      const warningThreshold =
        patch.warningThreshold === undefined || patch.warningThreshold === null
          ? current.warningThreshold
          : this.normalizeThreshold(
              definition,
              patch.warningThreshold,
              'warning',
            );
      const criticalThreshold =
        patch.criticalThreshold === undefined
          ? current.criticalThreshold
          : patch.criticalThreshold === null
            ? null
            : this.normalizeThreshold(
                definition,
                patch.criticalThreshold,
                'critical',
              );

      const normalized = this.normalizeThresholdPair(
        definition,
        warningThreshold,
        criticalThreshold,
      );

      registry[definition.key] = {
        enabled:
          typeof patch.enabled === 'boolean' ? patch.enabled : current.enabled,
        warningThreshold: normalized.warningThreshold,
        criticalThreshold: normalized.criticalThreshold,
        updatedAt: new Date().toISOString(),
        updatedBy: user?.sub ?? user?.id ?? null,
        updatedByEmail: user?.email ?? null,
      };
    }

    await this.prisma.upsertPlatformSetting(
      ALERT_RULES_REGISTRY_KEY,
      JSON.stringify(registry),
      'Configuration des regles d alertes super admin',
    );

    await this.auditService.createLog({
      action: 'dashboard.alert_rules.updated',
      entityType: 'dashboard_alert_rules',
      userId: user?.sub ?? user?.id ?? 'system',
      userEmail: user?.email ?? 'system@linguamanager.local',
      userRole: user?.role,
      details: {
        patches,
      },
    });

    return {
      success: true,
      snapshot: await this.findAlertRules(),
    };
  }

  private async getRegistry() {
    const record = await this.prisma.findPlatformSetting(ALERT_RULES_REGISTRY_KEY);
    if (!record?.value) {
      return {} as Record<string, AlertRuleRegistryEntry>;
    }

    try {
      return JSON.parse(record.value) as Record<string, AlertRuleRegistryEntry>;
    } catch {
      return {} as Record<string, AlertRuleRegistryEntry>;
    }
  }

  private buildSnapshot(
    definition: AlertRuleDefinition,
    entry?: AlertRuleRegistryEntry,
  ): AlertRuleSnapshot {
    const normalized = this.normalizeThresholdPair(
      definition,
      this.coerceNumeric(
        entry?.warningThreshold,
        definition.defaultWarningThreshold,
      ),
      definition.defaultCriticalThreshold === null ||
        definition.defaultCriticalThreshold === undefined
        ? this.coerceNullableNumeric(entry?.criticalThreshold, null)
        : this.coerceNullableNumeric(
            entry?.criticalThreshold,
            definition.defaultCriticalThreshold,
          ),
    );

    return {
      key: definition.key,
      label: definition.label,
      description: definition.description,
      category: definition.category,
      unit: definition.unit,
      comparison: definition.comparison,
      enabled:
        typeof entry?.enabled === 'boolean'
          ? entry.enabled
          : definition.defaultEnabled,
      warningThreshold: normalized.warningThreshold,
      criticalThreshold: normalized.criticalThreshold,
      defaultEnabled: definition.defaultEnabled,
      defaultWarningThreshold: definition.defaultWarningThreshold,
      defaultCriticalThreshold: definition.defaultCriticalThreshold ?? null,
      min: definition.min,
      max: definition.max,
      isCustom:
        typeof entry?.enabled === 'boolean' ||
        typeof entry?.warningThreshold === 'number' ||
        typeof entry?.criticalThreshold === 'number' ||
        entry?.criticalThreshold === null,
      updatedAt: entry?.updatedAt || null,
      updatedBy: entry?.updatedBy || null,
      updatedByEmail: entry?.updatedByEmail || null,
    };
  }

  private normalizeThreshold(
    definition: AlertRuleDefinition,
    value: number,
    label: 'warning' | 'critical',
  ) {
    const numeric = Number(value);
    if (!Number.isFinite(numeric)) {
      throw new BadRequestException(`Seuil ${label} invalide pour ${definition.label}.`);
    }

    if (numeric < definition.min || numeric > definition.max) {
      throw new BadRequestException(
        `Seuil ${label} hors plage pour ${definition.label} (${definition.min}-${definition.max}).`,
      );
    }

    return Math.round(numeric);
  }

  private normalizeThresholdPair(
    definition: AlertRuleDefinition,
    warningThreshold: number,
    criticalThreshold: number | null,
  ) {
    if (criticalThreshold === null) {
      return { warningThreshold, criticalThreshold };
    }

    if (definition.comparison === 'gte' && criticalThreshold < warningThreshold) {
      return {
        warningThreshold,
        criticalThreshold: warningThreshold,
      };
    }

    if (definition.comparison === 'lte' && criticalThreshold > warningThreshold) {
      return {
        warningThreshold,
        criticalThreshold: warningThreshold,
      };
    }

    return {
      warningThreshold,
      criticalThreshold,
    };
  }

  private coerceNumeric(value: unknown, fallback: number) {
    return typeof value === 'number' && Number.isFinite(value)
      ? Math.round(value)
      : fallback;
  }

  private coerceNullableNumeric(value: unknown, fallback: number | null) {
    if (value === null) {
      return null;
    }

    return typeof value === 'number' && Number.isFinite(value)
      ? Math.round(value)
      : fallback;
  }
}
