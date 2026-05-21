export const SUPER_ADMIN_FULL_ACCESS = 'superadmin.full_access';

export type SuperAdminPermissionDefinition = {
  key: string;
  label: string;
  description: string;
  section: string;
};

export type SuperAdminPermissionEntry = {
  permissions: string[];
  notes?: string | null;
  updatedAt: string;
  updatedBy?: string | null;
  updatedByEmail?: string | null;
};

export const SUPER_ADMIN_PERMISSION_CATALOG: SuperAdminPermissionDefinition[] = [
  {
    key: SUPER_ADMIN_FULL_ACCESS,
    label: 'Acces complet',
    description: 'Contourne tous les controles de permissions super admin.',
    section: 'Administration',
  },
  {
    key: 'dashboard.view',
    label: 'Dashboard global',
    description: 'Consulter le dashboard et les indicateurs plateforme.',
    section: 'Plateforme',
  },
  {
    key: 'alerts.manage',
    label: 'Configurer alertes',
    description: 'Modifier les regles et seuils du centre d alertes.',
    section: 'Plateforme',
  },
  {
    key: 'schools.view',
    label: 'Voir ecoles',
    description: 'Lister et consulter les ecoles.',
    section: 'Ecoles',
  },
  {
    key: 'schools.manage',
    label: 'Gerer ecoles',
    description: 'Creer, modifier, suspendre et supprimer des ecoles.',
    section: 'Ecoles',
  },
  {
    key: 'schools.impersonate',
    label: 'Impersonation ecoles',
    description: 'Se connecter en tant qu utilisateur d une ecole.',
    section: 'Ecoles',
  },
  {
    key: 'subscriptions.view',
    label: 'Voir abonnements',
    description: 'Consulter abonnements, demandes et details de facturation.',
    section: 'Abonnements',
  },
  {
    key: 'subscriptions.manage',
    label: 'Gerer abonnements',
    description: 'Modifier plan, paiement, prolongation et statut.',
    section: 'Abonnements',
  },
  {
    key: 'plans.view',
    label: 'Voir plans',
    description: 'Consulter les plans tarifaires et leur impact.',
    section: 'Abonnements',
  },
  {
    key: 'plans.manage',
    label: 'Gerer plans',
    description: 'Creer, modifier, dupliquer et activer des plans.',
    section: 'Abonnements',
  },
  {
    key: 'transactions.view',
    label: 'Voir transactions',
    description: 'Consulter les transactions plateforme.',
    section: 'Finance',
  },
  {
    key: 'transactions.manage',
    label: 'Gerer transactions',
    description: 'Creer ou confirmer des transactions manuelles.',
    section: 'Finance',
  },
  {
    key: 'reports.view',
    label: 'Exporter rapports',
    description: 'Generer les rapports et exports plateforme.',
    section: 'Finance',
  },
  {
    key: 'exports.view',
    label: 'Exports plateforme',
    description: 'Telecharger les exports globaux.',
    section: 'Finance',
  },
  {
    key: 'audit.view',
    label: 'Voir audit',
    description: 'Consulter les journaux d audit globaux.',
    section: 'Securite',
  },
  {
    key: 'monitoring.view',
    label: 'Voir monitoring',
    description: 'Consulter l etat de sante et les logs systeme.',
    section: 'Securite',
  },
  {
    key: 'support.view',
    label: 'Voir support',
    description: 'Consulter les tickets support.',
    section: 'Support',
  },
  {
    key: 'support.manage',
    label: 'Gerer support',
    description: 'Creer, assigner et traiter les tickets support.',
    section: 'Support',
  },
  {
    key: 'notifications.manage',
    label: 'Gerer notifications',
    description: 'Envoyer et administrer les notifications globales.',
    section: 'Communication',
  },
  {
    key: 'settings.manage',
    label: 'Configurer plateforme',
    description: 'Modifier les parametres, templates et branding plateforme.',
    section: 'Configuration',
  },
  {
    key: 'users.view',
    label: 'Voir utilisateurs',
    description: 'Consulter tous les utilisateurs et leurs connexions.',
    section: 'Utilisateurs',
  },
  {
    key: 'users.manage',
    label: 'Gerer utilisateurs',
    description: 'Activer ou desactiver des utilisateurs globaux.',
    section: 'Utilisateurs',
  },
  {
    key: 'super_admins.manage',
    label: 'Gerer super admins',
    description: 'Creer, supprimer et modifier les droits des super admins.',
    section: 'Administration',
  },
];

export const SUPER_ADMIN_PERMISSION_KEYS = new Set(
  SUPER_ADMIN_PERMISSION_CATALOG.map((permission) => permission.key),
);

export function normalizeSuperAdminPermissions(permissions?: string[]) {
  const normalized = [...new Set((permissions || []).filter(Boolean))].filter(
    (permission) => SUPER_ADMIN_PERMISSION_KEYS.has(permission),
  );

  if (normalized.includes(SUPER_ADMIN_FULL_ACCESS)) {
    return [SUPER_ADMIN_FULL_ACCESS];
  }

  return normalized;
}
