"use client";

import { useEffect, useMemo, useState } from "react";
import {
  BadgeCheck,
  KeyRound,
  MapPin,
  Palette,
  Plus,
  RefreshCcw,
  Save,
  Settings,
  ShieldCheck,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import api from "@/lib/api";
import { useAuthStore } from "@/hooks/use-auth-store";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

type Role = "SCHOOL_ADMIN" | "SECRETARY" | "READER";
type UserItem = {
  id: string;
  email: string;
  firstName?: string | null;
  lastName?: string | null;
  name?: string | null;
  role: Role;
  isActive: boolean;
  lastLoginAt?: string | null;
  permissions?: string[];
  isOwner?: boolean;
  roleAlias?: "OWNER" | "ADMIN" | "MANAGER" | "VIEWER";
  roleLabel?: string;
};
type SchoolData = {
  id: string;
  name: string;
  contactEmail?: string | null;
  phone?: string | null;
  website?: string | null;
  address?: string | null;
  city?: string | null;
  country?: string | null;
  domain?: string | null;
  timezone?: string | null;
  currency?: string | null;
  logoUrl?: string | null;
  primaryColor?: string | null;
  secondaryColor?: string | null;
  subscriptionStatus?: string | null;
  subscriptionEnd?: string | null;
  plan?: { name?: string | null } | null;
  _count?: { students?: number; users?: number };
  auditLogs?: Array<{ id: string; action: string; userEmail?: string | null; createdAt: string }>;
};
type TeamData = {
  users: UserItem[];
  templates: { schoolAdmin: string[]; secretary: string[] };
  ownerUserId?: string | null;
};
type SchoolLanguageSetting = {
  id: string;
  name: string;
  levels: string[];
  active: boolean;
};
type SchoolTariffSetting = {
  language: string;
  level: string;
  price: number;
  durationMonths: number;
  active: boolean;
};
type SchoolConfiguration = {
  onboardingCompleted: boolean;
  languages: SchoolLanguageSetting[];
  tariffs: SchoolTariffSetting[];
  payment: {
    paymentPlans: string[];
    acceptedMethods: string[];
    graceDays: number;
    penalties: {
      enabled: boolean;
      amountPerDay: number;
      maxAmount: number;
    };
  };
  documents: {
    signatoryName: string;
    signatoryTitle: string;
    signatureUrl: string;
    sealUrl: string;
    issuePlace: string;
    templateStyle: "modern" | "classic" | "minimal";
    includeLogo: boolean;
    includeSignature: boolean;
    includeSeal: boolean;
    footerText: string;
  };
  integrations: {
    whatsappEnabled: boolean;
    smsEnabled: boolean;
    customEmailSender: string;
    onlinePaymentEnabled: boolean;
    publicApiEnabled: boolean;
    webhooksEnabled: boolean;
  };
};
type NotificationConfig = {
  automaticEnabled: boolean;
  skipIfSentWithinHours: number;
  triggers: Record<string, { enabled: boolean; channels: string[] }>;
  webPush: {
    enabled: boolean;
    installed: boolean;
    permission: "default" | "granted" | "denied" | "unsupported";
    categories: Record<string, boolean>;
  };
};
type SchoolForm = {
  name: string;
  contactEmail: string;
  phone: string;
  website: string;
  address: string;
  city: string;
  country: string;
  domain: string;
  timezone: string;
  currency: string;
  logoUrl: string;
  primaryColor: string;
  secondaryColor: string;
};
type UserForm = {
  firstName: string;
  lastName: string;
  email: string;
  role: Role;
  isActive: boolean;
  permissions: string[];
  makeOwner: boolean;
};

const READER_PERMISSIONS = [
  "dashboard.view",
  "students.view",
  "courses.view",
  "enrollments.view",
  "payments.view",
  "teachers.view",
  "documents.view",
  "reports.view",
];

const PERMISSION_GROUPS = [
  ["Dashboard", ["dashboard.view"]],
  ["Eleves", ["students.view", "students.create", "students.update", "students.delete"]],
  ["Cours", ["courses.view", "courses.create", "courses.update", "courses.delete"]],
  ["Inscriptions", ["enrollments.view", "enrollments.create", "enrollments.update", "enrollments.delete"]],
  ["Paiements", ["payments.view", "payments.create", "payments.update", "payments.delete"]],
  ["Enseignants", ["teachers.view", "teachers.create", "teachers.update", "teachers.delete"]],
  ["Documents", ["documents.view", "documents.generate", "documents.send"]],
  ["Rapports", ["reports.view", "reports.export"]],
  ["Parametres", ["settings.view", "settings.manage_users"]],
] as const;

const ROLE_LABELS: Record<Role, string> = {
  SCHOOL_ADMIN: "Admin",
  SECRETARY: "Manager",
  READER: "Viewer",
};

const COMMON_LANGUAGES = [
  "Allemand",
  "Anglais",
  "Espagnol",
  "Francais",
  "Italien",
  "Arabe",
];

const LEVELS = ["A1", "A2", "B1", "B2", "C1", "C2"];
const PAYMENT_PLAN_OPTIONS = ["FULL", "INSTALLMENT_2", "INSTALLMENT_3", "INSTALLMENT_4"];
const PAYMENT_METHOD_OPTIONS = ["CASH", "TRANSFER", "ORANGE_MONEY", "MTN_MOMO", "CARD"];
const TRIGGER_LABELS: Record<string, string> = {
  J_7: "Relance J-7",
  J_3: "Relance J-3",
  D_DAY: "Jour J",
  LATE_7: "Retard +7",
  LATE_30: "Retard +30",
};

const STATUS_LABELS: Record<string, { label: string; variant: "success" | "warning" | "destructive" | "secondary" }> = {
  ACTIVE: { label: "Actif", variant: "success" },
  TRIAL: { label: "Essai", variant: "warning" },
  EXPIRED: { label: "Expire", variant: "destructive" },
  SUSPENDED: { label: "Suspendu", variant: "secondary" },
  GRACE_PERIOD: { label: "Grace", variant: "warning" },
};

function toSchoolForm(school?: SchoolData | null): SchoolForm {
  return {
    name: school?.name || "",
    contactEmail: school?.contactEmail || "",
    phone: school?.phone || "",
    website: school?.website || "",
    address: school?.address || "",
    city: school?.city || "",
    country: school?.country || "Cameroun",
    domain: school?.domain || "",
    timezone: school?.timezone || "Africa/Douala",
    currency: school?.currency || "FCFA",
    logoUrl: school?.logoUrl || "",
    primaryColor: school?.primaryColor || "#4f46e5",
    secondaryColor: school?.secondaryColor || "#10b981",
  };
}

function toUserForm(user?: UserItem | null): UserForm {
  return {
    firstName: user?.firstName || "",
    lastName: user?.lastName || "",
    email: user?.email || "",
    role: user?.role || "SECRETARY",
    isActive: user?.isActive ?? true,
    permissions: [...(user?.permissions || [])],
    makeOwner: Boolean(user?.isOwner),
  };
}

function getDisplayRole(user: UserItem) {
  if (user.roleLabel) {
    return user.roleLabel;
  }

  if (user.isOwner) {
    return "Owner";
  }

  return ROLE_LABELS[user.role];
}

function formatDateTime(value?: string | null) {
  return value ? new Date(value).toLocaleString("fr-FR") : "Jamais";
}

function PermissionEditor({
  allowed,
  value,
  onToggle,
}: {
  allowed: string[];
  value: string[];
  onToggle: (permission: string, checked: boolean) => void;
}) {
  return (
    <div className="grid gap-4 md:grid-cols-2">
      {PERMISSION_GROUPS.map(([label, permissions]) => (
        <div key={label} className="rounded-xl border border-slate-200 p-4">
          <p className="text-sm font-semibold text-slate-900">{label}</p>
          <div className="mt-3 space-y-3">
            {permissions.filter((permission) => allowed.includes(permission)).map((permission) => (
              <div key={permission} className="flex items-center justify-between gap-3">
                <p className="text-sm text-slate-700">{permission}</p>
                <Switch
                  checked={value.includes(permission)}
                  onCheckedChange={(checked) => onToggle(permission, checked)}
                />
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

export default function SchoolSettingsPage() {
  const { user } = useAuthStore();
  const canManageUsers = user?.role === "SCHOOL_ADMIN";
  const [loading, setLoading] = useState(true);
  const [savingSchool, setSavingSchool] = useState(false);
  const [savingConfig, setSavingConfig] = useState(false);
  const [savingNotifications, setSavingNotifications] = useState(false);
  const [savingUser, setSavingUser] = useState(false);
  const [newLanguage, setNewLanguage] = useState("");
  const [actingUserId, setActingUserId] = useState<string | null>(null);
  const [school, setSchool] = useState<SchoolData | null>(null);
  const [team, setTeam] = useState<TeamData | null>(null);
  const [configuration, setConfiguration] = useState<SchoolConfiguration | null>(null);
  const [notificationConfig, setNotificationConfig] = useState<NotificationConfig | null>(null);
  const [schoolForm, setSchoolForm] = useState<SchoolForm>(toSchoolForm());
  const [selectedUser, setSelectedUser] = useState<UserItem | null>(null);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [inviteForm, setInviteForm] = useState<UserForm>(toUserForm());
  const [editForm, setEditForm] = useState<UserForm>(toUserForm());

  const templates = useMemo(
    () => ({
      SCHOOL_ADMIN: team?.templates?.schoolAdmin || [],
      SECRETARY: team?.templates?.secretary || [],
      READER: READER_PERMISSIONS,
    }),
    [team],
  );
  const allowedPermissions = useMemo(
    () => Array.from(new Set([...templates.SCHOOL_ADMIN, ...templates.SECRETARY, ...templates.READER])),
    [templates],
  );

  const refreshData = async () => {
    try {
      setLoading(true);
      const [schoolRes, teamRes, configRes, notifRes] = await Promise.all([
        api.get("/schools/my-school"),
        api.get("/schools/my-school/team"),
        api.get("/schools/my-school/configuration"),
        api.get("/notifications/school-center").catch(() => ({ data: null })),
      ]);
      setSchool(schoolRes.data);
      setTeam(teamRes.data);
      setSchoolForm(toSchoolForm(schoolRes.data));
      setConfiguration(configRes.data || null);
      setNotificationConfig(notifRes.data?.config || null);
    } catch (error) {
      console.error("Erreur chargement ecole", error);
      toast.error("Impossible de charger les parametres ecole");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    refreshData();
  }, []);

  useEffect(() => {
    if (inviteOpen) {
      setInviteForm({
        firstName: "",
        lastName: "",
        email: "",
        role: "SECRETARY",
        isActive: true,
        permissions: [...templates.SECRETARY],
        makeOwner: false,
      });
    }
  }, [inviteOpen, templates]);

  const applyTemplate = (target: "invite" | "edit", role: Role) => {
    const permissions = [...templates[role]];
    const setter = target === "invite" ? setInviteForm : setEditForm;
    setter((prev) => ({ ...prev, role, permissions, makeOwner: role === "SCHOOL_ADMIN" ? prev.makeOwner : false }));
  };

  const togglePermission = (target: "invite" | "edit", permission: string, checked: boolean) => {
    const setter = target === "invite" ? setInviteForm : setEditForm;
    setter((prev) => ({
      ...prev,
      permissions: checked
        ? Array.from(new Set([...prev.permissions, permission]))
        : prev.permissions.filter((entry) => entry !== permission),
    }));
  };

  const saveSchool = async (event: React.FormEvent) => {
    event.preventDefault();
    try {
      setSavingSchool(true);
      const response = await api.patch("/schools/my-school", schoolForm);
      setSchool(response.data);
      setSchoolForm(toSchoolForm(response.data));
      toast.success("Parametres ecole mis a jour");
    } catch (error) {
      console.error("Erreur update school", error);
      toast.error("La mise a jour des parametres a echoue");
    } finally {
      setSavingSchool(false);
    }
  };

  const saveConfiguration = async () => {
    if (!configuration) return;
    try {
      setSavingConfig(true);
      const response = await api.patch("/schools/my-school/configuration", configuration);
      setConfiguration(response.data);
      toast.success("Configuration ecole mise a jour");
    } catch (error) {
      console.error("Erreur update configuration", error);
      toast.error("La mise a jour de la configuration a echoue");
    } finally {
      setSavingConfig(false);
    }
  };

  const saveNotificationSettings = async () => {
    if (!notificationConfig) return;
    try {
      setSavingNotifications(true);
      const response = await api.patch("/notifications/school-center/config", notificationConfig);
      setNotificationConfig(response.data);
      toast.success("Parametres notifications mis a jour");
    } catch (error) {
      console.error("Erreur update notifications", error);
      toast.error("La mise a jour des notifications a echoue");
    } finally {
      setSavingNotifications(false);
    }
  };

  const toggleLanguage = (language: string) => {
    setConfiguration((prev) => {
      if (!prev) return prev;
      const existing = prev.languages.find((entry) => entry.name === language);
      const languages = existing
        ? prev.languages.map((entry) =>
            entry.name === language ? { ...entry, active: !entry.active } : entry,
          )
        : [
            ...prev.languages,
            {
              id: language.toUpperCase().replace(/[^A-Z0-9]+/g, "_"),
              name: language,
              levels: [...LEVELS],
              active: true,
            },
          ];
      return { ...prev, languages };
    });
  };

  const addCustomLanguage = () => {
    if (!newLanguage.trim()) return;
    toggleLanguage(newLanguage.trim());
    setNewLanguage("");
    toast.success("Langue ajoutee");
  };

  const removeLanguage = (id: string) => {
    setConfiguration((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        languages: prev.languages.filter((l) => l.id !== id),
        tariffs: prev.tariffs.filter((t) => t.language !== prev.languages.find(l => l.id === id)?.name)
      };
    });
  };

  const toggleLevel = (langId: string, level: string) => {
    setConfiguration((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        languages: prev.languages.map((l) => 
          l.id === langId 
            ? { ...l, levels: l.levels.includes(level) ? l.levels.filter(lv => lv !== level) : [...l.levels, level] }
            : l
        )
      };
    });
  };

  const updateTariff = (index: number, field: keyof SchoolTariffSetting, value: string | number | boolean) => {
    setConfiguration((prev) => {
      if (!prev) return prev;
      const tariffs = [...prev.tariffs];
      tariffs[index] = { ...tariffs[index], [field]: value } as SchoolTariffSetting;
      return { ...prev, tariffs };
    });
  };

  const toggleArrayValue = (
    section: "paymentPlans" | "acceptedMethods",
    value: string,
  ) => {
    setConfiguration((prev) => {
      if (!prev) return prev;
      const current = prev.payment[section];
      const next = current.includes(value)
        ? current.filter((entry) => entry !== value)
        : [...current, value];
      return {
        ...prev,
        payment: {
          ...prev.payment,
          [section]: next,
        },
      };
    });
  };

  const inviteUser = async () => {
    if (!inviteForm.firstName || !inviteForm.lastName || !inviteForm.email) {
      toast.error("Prenom, nom et email sont obligatoires");
      return;
    }
    try {
      setSavingUser(true);
      await api.post("/schools/my-school/users/invite", inviteForm);
      toast.success("Invitation envoyee");
      setInviteOpen(false);
      await refreshData();
    } catch (error) {
      console.error("Erreur invitation", error);
      toast.error("Impossible d'envoyer l'invitation");
    } finally {
      setSavingUser(false);
    }
  };

  const updateUser = async () => {
    if (!selectedUser) return;
    try {
      setSavingUser(true);
      await api.patch(`/schools/my-school/users/${selectedUser.id}`, editForm);
      toast.success("Utilisateur mis a jour");
      setEditOpen(false);
      await refreshData();
    } catch (error) {
      console.error("Erreur update user", error);
      toast.error("Impossible de mettre a jour l'utilisateur");
    } finally {
      setSavingUser(false);
    }
  };

  const runUserAction = async (item: UserItem, action: "toggle" | "resend" | "reset") => {
    try {
      setActingUserId(item.id);
      if (action === "toggle") {
        await api.patch(`/schools/my-school/users/${item.id}`, { isActive: !item.isActive });
      }
      if (action === "resend") {
        await api.post(`/schools/my-school/users/${item.id}/resend-invitation`);
      }
      if (action === "reset") {
        await api.post(`/schools/my-school/users/${item.id}/reset-password`);
      }
      toast.success("Action utilisateur executee");
      await refreshData();
    } catch (error) {
      console.error("Erreur action utilisateur", error);
      toast.error("Action utilisateur impossible");
    } finally {
      setActingUserId(null);
    }
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-7xl space-y-6 p-6">
        <Skeleton className="h-8 w-64" />
        <div className="grid gap-6 lg:grid-cols-3">
          <Skeleton className="h-80 lg:col-span-2" />
          <Skeleton className="h-80" />
        </div>
        <Skeleton className="h-96" />
      </div>
    );
  }

  const status = STATUS_LABELS[school?.subscriptionStatus || "ACTIVE"] || STATUS_LABELS.ACTIVE;
  const planEnd = school?.subscriptionEnd ? new Date(school.subscriptionEnd) : null;
  const daysLeft = planEnd ? Math.max(0, Math.ceil((planEnd.getTime() - Date.now()) / 86400000)) : null;

  return (
    <div className="mx-auto max-w-7xl space-y-6 p-6">
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Parametres de l'ecole</h1>
          <p className="text-sm text-slate-500">Profil, branding, equipe et droits d'acces.</p>
        </div>
        <Button variant="outline" className="gap-2" onClick={refreshData}>
          <RefreshCcw className="h-4 w-4" />
          Actualiser
        </Button>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Settings className="h-5 w-5 text-indigo-600" />
              Profil et branding
            </CardTitle>
            <CardDescription>Informations utilisees dans les recus, documents et emails.</CardDescription>
          </CardHeader>
          <CardContent>
            <form className="space-y-6" onSubmit={saveSchool}>
              <div className="grid gap-4 md:grid-cols-2">
                {[
                  ["name", "Nom officiel"],
                  ["contactEmail", "Email de contact"],
                  ["phone", "Telephone"],
                  ["website", "Site web"],
                  ["city", "Ville"],
                  ["country", "Pays"],
                  ["domain", "Domaine"],
                  ["timezone", "Timezone"],
                  ["currency", "Devise"],
                  ["logoUrl", "URL logo"],
                ].map(([field, label]) => (
                  <div key={field} className="space-y-2">
                    <Label htmlFor={field}>{label}</Label>
                    <Input
                      id={field}
                      value={schoolForm[field as keyof SchoolForm]}
                      onChange={(event) =>
                        setSchoolForm((prev) => ({ ...prev, [field]: event.target.value }))
                      }
                    />
                  </div>
                ))}
              </div>

              <div className="space-y-2">
                <Label htmlFor="address">Adresse</Label>
                <div className="relative">
                  <MapPin className="absolute left-3 top-3 h-4 w-4 text-slate-400" />
                  <Textarea
                    id="address"
                    className="min-h-[90px] pl-10"
                    value={schoolForm.address}
                    onChange={(event) => setSchoolForm((prev) => ({ ...prev, address: event.target.value }))}
                  />
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                <div className="mb-4 flex items-center gap-2">
                  <Palette className="h-4 w-4 text-indigo-600" />
                  <p className="text-sm font-semibold text-slate-900">Couleurs</p>
                </div>
                <div className="grid gap-4 md:grid-cols-2">
                  {[
                    ["primaryColor", "Couleur principale"],
                    ["secondaryColor", "Couleur secondaire"],
                  ].map(([field, label]) => (
                    <div key={field} className="space-y-2">
                      <Label htmlFor={field}>{label}</Label>
                      <div className="flex items-center gap-3">
                        <Input
                          id={field}
                          type="color"
                          value={schoolForm[field as keyof SchoolForm]}
                          onChange={(event) =>
                            setSchoolForm((prev) => ({ ...prev, [field]: event.target.value }))
                          }
                          className="h-11 w-20 p-1"
                        />
                        <Input
                          value={schoolForm[field as keyof SchoolForm]}
                          onChange={(event) =>
                            setSchoolForm((prev) => ({ ...prev, [field]: event.target.value }))
                          }
                        />
                      </div>
                    </div>
                  ))}
                </div>
                <div className="mt-4 rounded-xl border bg-white p-4">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <div
                        className="flex h-12 w-12 items-center justify-center rounded-xl text-sm font-bold text-white"
                        style={{ backgroundColor: schoolForm.primaryColor }}
                      >
                        {schoolForm.logoUrl ? (
                          <img src={schoolForm.logoUrl} alt="Logo ecole" className="h-10 w-10 rounded-lg object-cover" />
                        ) : (
                          schoolForm.name.slice(0, 1).toUpperCase()
                        )}
                      </div>
                      <div>
                        <p className="font-semibold text-slate-900">{schoolForm.name || "Votre ecole"}</p>
                        <p className="text-xs text-slate-500">Apercu document</p>
                      </div>
                    </div>
                    <Badge className="border-0 text-white" style={{ backgroundColor: schoolForm.secondaryColor }}>
                      {schoolForm.currency || "FCFA"}
                    </Badge>
                  </div>
                </div>
              </div>

              <div className="flex justify-end gap-3">
                <Button variant="ghost" type="button" onClick={() => setSchoolForm(toSchoolForm(school))}>
                  Reinitialiser
                </Button>
                <Button type="submit" className="gap-2 bg-indigo-600 hover:bg-indigo-700" disabled={savingSchool}>
                  <Save className="h-4 w-4" />
                  {savingSchool ? "Enregistrement..." : "Enregistrer"}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>

        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <BadgeCheck className="h-5 w-5 text-indigo-600" />
                Abonnement
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex items-center justify-between"><span className="text-sm text-slate-500">Plan</span><strong>{school?.plan?.name || "Standard"}</strong></div>
              <div className="flex items-center justify-between"><span className="text-sm text-slate-500">Statut</span><Badge variant={status.variant}>{status.label}</Badge></div>
              <div className="flex items-center justify-between"><span className="text-sm text-slate-500">Fin de plan</span><strong>{planEnd ? planEnd.toLocaleDateString("fr-FR") : "Non definie"}</strong></div>
              <div className="flex items-center justify-between"><span className="text-sm text-slate-500">Jours restants</span><strong>{daysLeft === null ? "-" : daysLeft}</strong></div>
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm">
                <div className="flex items-center justify-between"><span>Utilisateurs</span><strong>{team?.users?.length || 0}</strong></div>
                <div className="mt-2 flex items-center justify-between"><span>Eleves</span><strong>{school?._count?.students || 0}</strong></div>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <ShieldCheck className="h-5 w-5 text-indigo-600" />
                Audit recent
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {school?.auditLogs?.length ? school.auditLogs.slice(0, 6).map((log) => (
                <div key={log.id} className="rounded-xl border border-slate-200 p-3">
                  <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{log.action}</p>
                  <p className="mt-1 text-sm text-slate-800">{log.userEmail || "Systeme"}</p>
                  <p className="mt-1 text-xs text-slate-500">{formatDateTime(log.createdAt)}</p>
                </div>
              )) : <p className="text-sm text-slate-500">Aucun evenement disponible.</p>}
            </CardContent>
          </Card>
        </div>
      </div>

      <Card>
        <CardHeader className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <div>
            <CardTitle className="flex items-center gap-2">
              <Users className="h-5 w-5 text-indigo-600" />
              Equipe et permissions
            </CardTitle>
            <CardDescription>Gestion du owner, des admins, managers et viewers.</CardDescription>
          </div>
          <Button className="gap-2 bg-indigo-600 hover:bg-indigo-700" onClick={() => setInviteOpen(true)} disabled={!canManageUsers}>
            <Plus className="h-4 w-4" />
            Inviter un utilisateur
          </Button>
        </CardHeader>
        <CardContent className="space-y-4">
          {!canManageUsers && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
              Seul un admin ecole peut modifier les utilisateurs et permissions.
            </div>
          )}

          <div className="rounded-xl border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Utilisateur</TableHead>
                  <TableHead>Role</TableHead>
                  <TableHead>Statut</TableHead>
                  <TableHead>Permissions</TableHead>
                  <TableHead>Derniere connexion</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {team?.users?.length ? team.users.map((item) => (
                  <TableRow key={item.id}>
                    <TableCell>
                      <div className="flex flex-col">
                        <span className="font-semibold text-slate-900">{item.firstName || item.name || "-"} {item.lastName || ""}</span>
                        <span className="text-xs text-slate-500">{item.email}</span>
                      </div>
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge variant={item.isOwner ? "success" : "outline"}>{getDisplayRole(item)}</Badge>
                        {item.isOwner && <span className="text-xs text-emerald-700">Proprietaire unique</span>}
                      </div>
                    </TableCell>
                    <TableCell><Badge variant={item.isActive ? "success" : "secondary"}>{item.isActive ? "Actif" : "Suspendu"}</Badge></TableCell>
                    <TableCell className="text-sm text-slate-600">{item.permissions?.length || 0} droits</TableCell>
                    <TableCell className="text-sm text-slate-500">{formatDateTime(item.lastLoginAt)}</TableCell>
                    <TableCell className="text-right">
                      <div className="flex justify-end gap-2">
                        <Button variant="outline" size="sm" onClick={() => { setSelectedUser(item); setEditForm(toUserForm(item)); setEditOpen(true); }} disabled={!canManageUsers}>Editer</Button>
                        <Button variant="outline" size="sm" onClick={() => runUserAction(item, "resend")} disabled={!canManageUsers || actingUserId === item.id}>Renvoyer</Button>
                        <Button variant="outline" size="sm" onClick={() => runUserAction(item, "reset")} disabled={!canManageUsers || actingUserId === item.id}><KeyRound className="mr-1 h-3.5 w-3.5" />Reset</Button>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => runUserAction(item, "toggle")}
                          disabled={!canManageUsers || actingUserId === item.id || item.isOwner}
                        >
                          {item.isOwner ? "Owner protege" : item.isActive ? "Suspendre" : "Reactiver"}
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                )) : (
                  <TableRow>
                    <TableCell colSpan={6} className="py-10 text-center text-slate-500">Aucun utilisateur rattache a cette ecole.</TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      {configuration && (
        <Card>
          <CardHeader className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
            <div>
              <CardTitle>Langues, tarification et documents</CardTitle>
              <CardDescription>
                Parametres metier utilises dans l&apos;onboarding, les inscriptions et les documents officiels.
              </CardDescription>
            </div>
            <Button
              className="gap-2 bg-indigo-600 hover:bg-indigo-700"
              onClick={saveConfiguration}
              disabled={savingConfig}
            >
              <Save className="h-4 w-4" />
              {savingConfig ? "Enregistrement..." : "Enregistrer la configuration"}
            </Button>
          </CardHeader>
          <CardContent className="space-y-8">
            <div className="space-y-4">
              <div>
                <p className="text-sm font-semibold text-slate-900">Langues enseignees</p>
                <p className="text-sm text-slate-500">
                  Activez les langues disponibles ou ajoutez vos propres matieres.
                </p>
              </div>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {COMMON_LANGUAGES.map((language) => {
                  const active = configuration.languages.some(
                    (entry) => entry.name === language && entry.active,
                  );
                  return (
                    <Button
                      key={language}
                      type="button"
                      variant={active ? "default" : "outline"}
                      className={active ? "bg-indigo-600 hover:bg-indigo-700" : ""}
                      onClick={() => toggleLanguage(language)}
                    >
                      {language}
                    </Button>
                  );
                })}
              </div>

              <div className="mt-4 flex max-w-md items-center gap-2">
                <Input 
                  placeholder="Autre langue (ex: Chinois, Japonais...)" 
                  value={newLanguage}
                  onChange={(e) => setNewLanguage(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), addCustomLanguage())}
                />
                <Button type="button" onClick={addCustomLanguage} variant="secondary">Ajouter</Button>
              </div>

              {configuration.languages.length > 0 && (
                <div className="mt-6 space-y-4">
                  <p className="text-sm font-semibold text-slate-700">Gestion des niveaux par langue</p>
                  <div className="grid gap-4 md:grid-cols-2">
                    {configuration.languages.map((lang) => (
                      <div key={lang.id} className="rounded-xl border border-slate-200 p-4 bg-white shadow-xs">
                        <div className="flex items-center justify-between mb-3">
                          <p className="font-bold text-slate-900">{lang.name}</p>
                          <div className="flex gap-2">
                            <Switch checked={lang.active} onCheckedChange={() => toggleLanguage(lang.name)} />
                            <Button variant="ghost" size="sm" className="h-6 w-6 p-0 text-destructive" onClick={() => removeLanguage(lang.id)}>×</Button>
                          </div>
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {LEVELS.map(lvl => (
                            <Badge 
                              key={lvl} 
                              variant={lang.levels.includes(lvl) ? "default" : "outline"}
                              className={`cursor-pointer transition-all ${lang.levels.includes(lvl) ? 'bg-indigo-500' : 'hover:bg-slate-100'}`}
                              onClick={() => toggleLevel(lang.id, lvl)}
                            >
                              {lvl}
                            </Badge>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div className="space-y-4">
              <div>
                <p className="text-sm font-semibold text-slate-900">Options de paiement</p>
                <p className="text-sm text-slate-500">
                  Plans acceptes, methodes disponibles et politique de retard.
                </p>
              </div>
              <div className="grid gap-4 md:grid-cols-2">
                <div className="rounded-xl border border-slate-200 p-4">
                  <p className="text-sm font-semibold text-slate-900">Plans disponibles</p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    {PAYMENT_PLAN_OPTIONS.map((option) => (
                      <Button
                        key={option}
                        type="button"
                        size="sm"
                        variant={configuration.payment.paymentPlans.includes(option) ? "default" : "outline"}
                        className={configuration.payment.paymentPlans.includes(option) ? "bg-indigo-600 hover:bg-indigo-700" : ""}
                        onClick={() => toggleArrayValue("paymentPlans", option)}
                      >
                        {option}
                      </Button>
                    ))}
                  </div>
                </div>
                <div className="rounded-xl border border-slate-200 p-4">
                  <p className="text-sm font-semibold text-slate-900">Methodes acceptees</p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    {PAYMENT_METHOD_OPTIONS.map((option) => (
                      <Button
                        key={option}
                        type="button"
                        size="sm"
                        variant={configuration.payment.acceptedMethods.includes(option) ? "default" : "outline"}
                        className={configuration.payment.acceptedMethods.includes(option) ? "bg-indigo-600 hover:bg-indigo-700" : ""}
                        onClick={() => toggleArrayValue("acceptedMethods", option)}
                      >
                        {option}
                      </Button>
                    ))}
                  </div>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="graceDays">Delai de grace (jours)</Label>
                  <Input
                    id="graceDays"
                    type="number"
                    value={configuration.payment.graceDays}
                    onChange={(event) =>
                      setConfiguration((prev) =>
                        prev
                          ? {
                              ...prev,
                              payment: {
                                ...prev.payment,
                                graceDays: Number(event.target.value || 0),
                              },
                            }
                          : prev,
                      )
                    }
                  />
                </div>
                <div className="rounded-xl border border-slate-200 p-4">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <p className="text-sm font-semibold text-slate-900">Penalites de retard</p>
                      <p className="text-xs text-slate-500">Active un calcul supplementaire en cas de retard.</p>
                    </div>
                    <Switch
                      checked={configuration.payment.penalties.enabled}
                      onCheckedChange={(checked) =>
                        setConfiguration((prev) =>
                          prev
                            ? {
                                ...prev,
                                payment: {
                                  ...prev.payment,
                                  penalties: {
                                    ...prev.payment.penalties,
                                    enabled: checked,
                                  },
                                },
                              }
                            : prev,
                        )
                      }
                    />
                  </div>
                  <div className="mt-4 grid gap-4 md:grid-cols-2">
                    <div className="space-y-2">
                      <Label htmlFor="penaltyAmount">Montant / jour</Label>
                      <Input
                        id="penaltyAmount"
                        type="number"
                        value={configuration.payment.penalties.amountPerDay}
                        onChange={(event) =>
                          setConfiguration((prev) =>
                            prev
                              ? {
                                  ...prev,
                                  payment: {
                                    ...prev.payment,
                                    penalties: {
                                      ...prev.payment.penalties,
                                      amountPerDay: Number(event.target.value || 0),
                                    },
                                  },
                                }
                              : prev,
                          )
                        }
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="penaltyMax">Maximum</Label>
                      <Input
                        id="penaltyMax"
                        type="number"
                        value={configuration.payment.penalties.maxAmount}
                        onChange={(event) =>
                          setConfiguration((prev) =>
                            prev
                              ? {
                                  ...prev,
                                  payment: {
                                    ...prev.payment,
                                    penalties: {
                                      ...prev.payment.penalties,
                                      maxAmount: Number(event.target.value || 0),
                                    },
                                  },
                                }
                              : prev,
                          )
                        }
                      />
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <div className="space-y-4">
              <div>
                <p className="text-sm font-semibold text-slate-900">Tarifs par langue et niveau</p>
                <p className="text-sm text-slate-500">Ces montants servent de reference a l&apos;inscription.</p>
              </div>
              <div className="grid gap-3 md:grid-cols-2">
                {configuration.tariffs
                  .map((tariff, index) => ({ tariff, index }))
                  .filter(({ tariff }) =>
                    configuration.languages.some(
                      (language) => language.name === tariff.language && language.active,
                    ),
                  )
                  .map(({ tariff, index }) => (
                    <div key={`${tariff.language}-${tariff.level}`} className="rounded-xl border border-slate-200 p-4">
                      <div className="flex items-center justify-between gap-3">
                        <div>
                          <p className="font-semibold text-slate-900">
                            {tariff.language} {tariff.level}
                          </p>
                          <p className="text-xs text-slate-500">Session standard {tariff.durationMonths} mois</p>
                        </div>
                        <Switch
                          checked={tariff.active}
                          onCheckedChange={(checked) => updateTariff(index, "active", checked)}
                        />
                      </div>
                      <div className="mt-4 grid gap-4 md:grid-cols-2">
                        <div className="space-y-2">
                          <Label>Prix</Label>
                          <Input
                            type="number"
                            value={tariff.price}
                            onChange={(event) => updateTariff(index, "price", Number(event.target.value || 0))}
                          />
                        </div>
                        <div className="space-y-2">
                          <Label>Duree (mois)</Label>
                          <Input
                            type="number"
                            value={tariff.durationMonths}
                            onChange={(event) =>
                              updateTariff(index, "durationMonths", Number(event.target.value || 0))
                            }
                          />
                        </div>
                      </div>
                    </div>
                  ))}
              </div>
            </div>

            <div className="grid gap-6 lg:grid-cols-2">
              <div className="space-y-4 rounded-xl border border-slate-200 p-5">
                <div>
                  <p className="text-sm font-semibold text-slate-900">Documents et signatures</p>
                  <p className="text-sm text-slate-500">Reglage du signataire et du rendu PDF.</p>
                </div>
                <div className="grid gap-4">
                  <div className="space-y-2">
                    <Label>Signataire</Label>
                    <Input
                      value={configuration.documents.signatoryName}
                      onChange={(event) =>
                        setConfiguration((prev) =>
                          prev
                            ? {
                                ...prev,
                                documents: {
                                  ...prev.documents,
                                  signatoryName: event.target.value,
                                },
                              }
                            : prev,
                        )
                      }
                    />
                  </div>
                  <div className="space-y-2">
                    <Label>Fonction</Label>
                    <Input
                      value={configuration.documents.signatoryTitle}
                      onChange={(event) =>
                        setConfiguration((prev) =>
                          prev
                            ? {
                                ...prev,
                                documents: {
                                  ...prev.documents,
                                  signatoryTitle: event.target.value,
                                },
                              }
                            : prev,
                        )
                      }
                    />
                  </div>
                  <div className="space-y-2">
                    <Label>Lieu d&apos;emission</Label>
                    <Input
                      value={configuration.documents.issuePlace}
                      onChange={(event) =>
                        setConfiguration((prev) =>
                          prev
                            ? {
                                ...prev,
                                documents: {
                                  ...prev.documents,
                                  issuePlace: event.target.value,
                                },
                              }
                            : prev,
                        )
                      }
                    />
                  </div>
                  <div className="space-y-2">
                    <Label>URL signature</Label>
                    <Input
                      value={configuration.documents.signatureUrl}
                      onChange={(event) =>
                        setConfiguration((prev) =>
                          prev
                            ? {
                                ...prev,
                                documents: {
                                  ...prev.documents,
                                  signatureUrl: event.target.value,
                                },
                              }
                            : prev,
                        )
                      }
                    />
                  </div>
                  <div className="space-y-2">
                    <Label>URL cachet</Label>
                    <Input
                      value={configuration.documents.sealUrl}
                      onChange={(event) =>
                        setConfiguration((prev) =>
                          prev
                            ? {
                                ...prev,
                                documents: {
                                  ...prev.documents,
                                  sealUrl: event.target.value,
                                },
                              }
                            : prev,
                        )
                      }
                    />
                  </div>
                  <div className="space-y-2">
                    <Label>Pied de page</Label>
                    <Textarea
                      value={configuration.documents.footerText}
                      onChange={(event) =>
                        setConfiguration((prev) =>
                          prev
                            ? {
                                ...prev,
                                documents: {
                                  ...prev.documents,
                                  footerText: event.target.value,
                                },
                              }
                            : prev,
                        )
                      }
                    />
                  </div>
                </div>
                <div className="grid gap-3 md:grid-cols-3">
                  <div className="flex items-center justify-between rounded-xl border border-slate-200 p-3">
                    <span className="text-sm">Logo auto</span>
                    <Switch
                      checked={configuration.documents.includeLogo}
                      onCheckedChange={(checked) =>
                        setConfiguration((prev) =>
                          prev
                            ? { ...prev, documents: { ...prev.documents, includeLogo: checked } }
                            : prev,
                        )
                      }
                    />
                  </div>
                  <div className="flex items-center justify-between rounded-xl border border-slate-200 p-3">
                    <span className="text-sm">Signature auto</span>
                    <Switch
                      checked={configuration.documents.includeSignature}
                      onCheckedChange={(checked) =>
                        setConfiguration((prev) =>
                          prev
                            ? { ...prev, documents: { ...prev.documents, includeSignature: checked } }
                            : prev,
                        )
                      }
                    />
                  </div>
                  <div className="flex items-center justify-between rounded-xl border border-slate-200 p-3">
                    <span className="text-sm">Cachet auto</span>
                    <Switch
                      checked={configuration.documents.includeSeal}
                      onCheckedChange={(checked) =>
                        setConfiguration((prev) =>
                          prev
                            ? { ...prev, documents: { ...prev.documents, includeSeal: checked } }
                            : prev,
                        )
                      }
                    />
                  </div>
                </div>
              </div>

              <div className="space-y-4 rounded-xl border border-slate-200 p-5">
                <div>
                  <p className="text-sm font-semibold text-slate-900">Integrations</p>
                  <p className="text-sm text-slate-500">Activation des canaux et options premium cote ecole.</p>
                </div>
                <div className="space-y-3">
                  {[
                    ["whatsappEnabled", "WhatsApp Business"],
                    ["smsEnabled", "SMS provider"],
                    ["onlinePaymentEnabled", "Paiement en ligne"],
                    ["publicApiEnabled", "API publique"],
                    ["webhooksEnabled", "Webhooks"],
                  ].map(([field, label]) => (
                    <div key={field} className="flex items-center justify-between rounded-xl border border-slate-200 p-3">
                      <span className="text-sm text-slate-700">{label}</span>
                      <Switch
                        checked={Boolean(configuration.integrations[field as keyof SchoolConfiguration["integrations"]])}
                        onCheckedChange={(checked) =>
                          setConfiguration((prev) =>
                            prev
                              ? {
                                  ...prev,
                                  integrations: {
                                    ...prev.integrations,
                                    [field]: checked,
                                  },
                                }
                              : prev,
                          )
                        }
                      />
                    </div>
                  ))}
                  <div className="space-y-2">
                    <Label>Email expediteur personnalise</Label>
                    <Input
                      value={configuration.integrations.customEmailSender}
                      onChange={(event) =>
                        setConfiguration((prev) =>
                          prev
                            ? {
                                ...prev,
                                integrations: {
                                  ...prev.integrations,
                                  customEmailSender: event.target.value,
                                },
                              }
                            : prev,
                        )
                      }
                    />
                  </div>
                </div>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {notificationConfig && (
        <Card>
          <CardHeader className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
            <div>
              <CardTitle>Notifications automatiques</CardTitle>
              <CardDescription>
                Reprend la configuration des relances eleves et des canaux internes.
              </CardDescription>
            </div>
            <Button
              className="gap-2 bg-indigo-600 hover:bg-indigo-700"
              onClick={saveNotificationSettings}
              disabled={savingNotifications || !canManageUsers}
            >
              <Save className="h-4 w-4" />
              {savingNotifications ? "Enregistrement..." : "Enregistrer les notifications"}
            </Button>
          </CardHeader>
          <CardContent className="space-y-6">
            <div className="grid gap-4 md:grid-cols-2">
              <div className="flex items-center justify-between rounded-xl border border-slate-200 p-4">
                <div>
                  <p className="text-sm font-semibold text-slate-900">Relances automatiques</p>
                  <p className="text-xs text-slate-500">Active l&apos;envoi selon les triggers definis.</p>
                </div>
                <Switch
                  checked={notificationConfig.automaticEnabled}
                  onCheckedChange={(checked) =>
                    setNotificationConfig((prev) =>
                      prev ? { ...prev, automaticEnabled: checked } : prev,
                    )
                  }
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="dedupe">Anti-duplication (heures)</Label>
                <Input
                  id="dedupe"
                  type="number"
                  value={notificationConfig.skipIfSentWithinHours}
                  onChange={(event) =>
                    setNotificationConfig((prev) =>
                      prev
                        ? {
                            ...prev,
                            skipIfSentWithinHours: Number(event.target.value || 0),
                          }
                        : prev,
                    )
                  }
                />
              </div>
            </div>

            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              {Object.entries(notificationConfig.triggers).map(([trigger, config]) => (
                <div key={trigger} className="rounded-xl border border-slate-200 p-4">
                  <div className="flex items-center justify-between gap-3">
                    <p className="text-sm font-semibold text-slate-900">{TRIGGER_LABELS[trigger] || trigger}</p>
                    <Switch
                      checked={config.enabled}
                      onCheckedChange={(checked) =>
                        setNotificationConfig((prev) =>
                          prev
                            ? {
                                ...prev,
                                triggers: {
                                  ...prev.triggers,
                                  [trigger]: {
                                    ...prev.triggers[trigger],
                                    enabled: checked,
                                  },
                                },
                              }
                            : prev,
                        )
                      }
                    />
                  </div>
                  <div className="mt-3 flex flex-wrap gap-2">
                    {["EMAIL", "WHATSAPP"].map((channel) => {
                      const active = config.channels.includes(channel);
                      return (
                        <Button
                          key={channel}
                          type="button"
                          size="sm"
                          variant={active ? "default" : "outline"}
                          className={active ? "bg-indigo-600 hover:bg-indigo-700" : ""}
                          onClick={() =>
                            setNotificationConfig((prev) =>
                              prev
                                ? {
                                    ...prev,
                                    triggers: {
                                      ...prev.triggers,
                                      [trigger]: {
                                        ...prev.triggers[trigger],
                                        channels: active
                                          ? prev.triggers[trigger].channels.filter((entry) => entry !== channel)
                                          : [...prev.triggers[trigger].channels, channel],
                                      },
                                    },
                                  }
                                : prev,
                            )
                          }
                        >
                          {channel}
                        </Button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      <Dialog open={inviteOpen} onOpenChange={setInviteOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-3xl">
          <DialogHeader>
            <DialogTitle>Inviter un utilisateur</DialogTitle>
            <DialogDescription>Un email d'invitation et de definition de mot de passe sera envoye.</DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 md:grid-cols-2">
            <div className="space-y-2"><Label htmlFor="invite-firstName">Prenom</Label><Input id="invite-firstName" value={inviteForm.firstName} onChange={(e) => setInviteForm((prev) => ({ ...prev, firstName: e.target.value }))} /></div>
            <div className="space-y-2"><Label htmlFor="invite-lastName">Nom</Label><Input id="invite-lastName" value={inviteForm.lastName} onChange={(e) => setInviteForm((prev) => ({ ...prev, lastName: e.target.value }))} /></div>
            <div className="space-y-2 md:col-span-2"><Label htmlFor="invite-email">Email</Label><Input id="invite-email" type="email" value={inviteForm.email} onChange={(e) => setInviteForm((prev) => ({ ...prev, email: e.target.value }))} /></div>
            <div className="space-y-2">
              <Label>Role</Label>
              <Select value={inviteForm.role} onValueChange={(value) => applyTemplate("invite", value as Role)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="SCHOOL_ADMIN">Admin</SelectItem>
                  <SelectItem value="SECRETARY">Manager</SelectItem>
                  <SelectItem value="READER">Viewer</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Templates</Label>
              <div className="flex flex-wrap gap-2">
                <Button type="button" variant="outline" size="sm" onClick={() => applyTemplate("invite", "SCHOOL_ADMIN")}>Admin</Button>
                <Button type="button" variant="outline" size="sm" onClick={() => applyTemplate("invite", "SECRETARY")}>Manager</Button>
                <Button type="button" variant="outline" size="sm" onClick={() => applyTemplate("invite", "READER")}>Viewer</Button>
              </div>
            </div>
          </div>
          <PermissionEditor allowed={allowedPermissions} value={inviteForm.permissions} onToggle={(permission, checked) => togglePermission("invite", permission, checked)} />
          <DialogFooter>
            <Button variant="ghost" onClick={() => setInviteOpen(false)}>Annuler</Button>
            <Button className="bg-indigo-600 hover:bg-indigo-700" onClick={inviteUser} disabled={savingUser}>{savingUser ? "Envoi..." : "Envoyer invitation"}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={editOpen} onOpenChange={setEditOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-3xl">
          <DialogHeader>
            <DialogTitle>Modifier un utilisateur</DialogTitle>
            <DialogDescription>Role, statut et permissions de l'utilisateur selectionne.</DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 md:grid-cols-2">
            <div className="space-y-2"><Label htmlFor="edit-firstName">Prenom</Label><Input id="edit-firstName" value={editForm.firstName} onChange={(e) => setEditForm((prev) => ({ ...prev, firstName: e.target.value }))} /></div>
            <div className="space-y-2"><Label htmlFor="edit-lastName">Nom</Label><Input id="edit-lastName" value={editForm.lastName} onChange={(e) => setEditForm((prev) => ({ ...prev, lastName: e.target.value }))} /></div>
            <div className="space-y-2 md:col-span-2"><Label htmlFor="edit-email">Email</Label><Input id="edit-email" type="email" value={editForm.email} onChange={(e) => setEditForm((prev) => ({ ...prev, email: e.target.value }))} /></div>
            <div className="space-y-2">
              <Label>Role</Label>
              <Select value={editForm.role} onValueChange={(value) => applyTemplate("edit", value as Role)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="SCHOOL_ADMIN">Admin</SelectItem>
                  <SelectItem value="SECRETARY">Manager</SelectItem>
                  <SelectItem value="READER">Viewer</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="flex items-end justify-between rounded-xl border border-slate-200 p-4">
              <div>
                <p className="text-sm font-semibold text-slate-900">Compte actif</p>
                <p className="text-xs text-slate-500">Coupe ou retablit l'acces de cet utilisateur.</p>
              </div>
              <Switch
                checked={editForm.isActive}
                onCheckedChange={(checked) => setEditForm((prev) => ({ ...prev, isActive: checked }))}
                disabled={selectedUser?.isOwner}
              />
            </div>
          </div>
          <div className="rounded-xl border border-slate-200 p-4">
            <div className="flex items-center justify-between gap-4">
              <div>
                <p className="text-sm font-semibold text-slate-900">Proprietaire de l'ecole</p>
                <p className="text-xs text-slate-500">
                  Un seul owner est autorise. Le transferer promeut automatiquement cet utilisateur en admin.
                </p>
              </div>
              <Switch
                checked={editForm.makeOwner}
                onCheckedChange={(checked) =>
                  setEditForm((prev) => ({
                    ...prev,
                    makeOwner: checked,
                    role: checked ? "SCHOOL_ADMIN" : prev.role,
                    permissions: checked ? [...templates.SCHOOL_ADMIN] : prev.permissions,
                    isActive: checked ? true : prev.isActive,
                  }))
                }
              />
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="outline" size="sm" onClick={() => applyTemplate("edit", "SCHOOL_ADMIN")}>Admin</Button>
            <Button type="button" variant="outline" size="sm" onClick={() => applyTemplate("edit", "SECRETARY")}>Manager</Button>
            <Button type="button" variant="outline" size="sm" onClick={() => applyTemplate("edit", "READER")}>Viewer</Button>
          </div>
          <PermissionEditor allowed={allowedPermissions} value={editForm.permissions} onToggle={(permission, checked) => togglePermission("edit", permission, checked)} />
          <DialogFooter>
            <Button variant="ghost" onClick={() => setEditOpen(false)}>Annuler</Button>
            <Button className="bg-indigo-600 hover:bg-indigo-700" onClick={updateUser} disabled={savingUser}>{savingUser ? "Enregistrement..." : "Enregistrer"}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
