"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import api from "@/lib/api";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { useAuthStore } from "@/hooks/use-auth-store";
import { toast } from "sonner";
import { AlertTriangle, Bell, Clock, RefreshCcw, Settings2, ShieldAlert, Wrench } from "lucide-react";

type AlertItem = {
  id: string;
  severity: "critical" | "warning" | "info" | "success";
  category: "system" | "subscription" | "support" | "task" | "notification";
  title: string;
  message: string;
  timestamp: string;
  href?: string;
  source?: string;
  metadata?: Record<string, unknown>;
};

type AlertCenterPayload = {
  updatedAt: string;
  autoRefreshSeconds: number;
  summary: {
    total: number;
    critical: number;
    warning: number;
    info: number;
    success: number;
    unresolved: number;
    unreadNotificationCount: number;
    expiringSchoolsCount: number;
    urgentRenewalCount: number;
    criticalSupportCount: number;
    failedTaskCount: number;
    healthStatus: string;
  };
  sections: {
    systemHealth: AlertItem[];
    tasks: AlertItem[];
    subscriptions: AlertItem[];
    support: AlertItem[];
    notifications: AlertItem[];
  };
  items: AlertItem[];
};

type AlertRuleItem = {
  key: string;
  label: string;
  description: string;
  category: "system" | "subscription" | "support" | "task" | "notification";
  unit: "percent" | "days" | "hours" | "count";
  comparison: "gte" | "lte";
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
  updatedByEmail: string | null;
};

type AlertRulesPayload = {
  updatedAt: string;
  stats: {
    total: number;
    enabled: number;
    customized: number;
  };
  sections: Array<{
    category: string;
    count: number;
    enabled: number;
  }>;
  items: AlertRuleItem[];
};

type AlertRuleDraft = {
  enabled: boolean;
  warningThreshold: string;
  criticalThreshold: string;
};

function severityStyles(severity: AlertItem["severity"]) {
  if (severity === "critical") return "bg-red-100 text-red-700";
  if (severity === "warning") return "bg-amber-100 text-amber-700";
  if (severity === "success") return "bg-emerald-100 text-emerald-700";
  return "bg-sky-100 text-sky-700";
}

function categoryLabel(category: AlertItem["category"]) {
  if (category === "system") return "Systeme";
  if (category === "subscription") return "Abonnements";
  if (category === "support") return "Support";
  if (category === "task") return "Taches";
  return "Notifications";
}

function severityLabel(severity: AlertItem["severity"]) {
  if (severity === "critical") return "Critique";
  if (severity === "warning") return "Attention";
  if (severity === "success") return "OK";
  return "Info";
}

function thresholdSuffix(unit: AlertRuleItem["unit"]) {
  if (unit === "percent") return "%";
  if (unit === "days") return "j";
  if (unit === "hours") return "h";
  return "";
}

function categoryBadgeLabel(category: AlertRuleItem["category"]) {
  if (category === "system") return "Systeme";
  if (category === "subscription") return "Abonnements";
  if (category === "support") return "Support";
  if (category === "task") return "Taches";
  return "Notifications";
}

export default function AlertsPage() {
  const { user } = useAuthStore();
  const [data, setData] = useState<AlertCenterPayload | null>(null);
  const [rules, setRules] = useState<AlertRulesPayload | null>(null);
  const [ruleDrafts, setRuleDrafts] = useState<Record<string, AlertRuleDraft>>({});
  const [loading, setLoading] = useState(true);
  const [rulesLoading, setRulesLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [savingRules, setSavingRules] = useState(false);
  const [search, setSearch] = useState("");
  const [severity, setSeverity] = useState("all");
  const [category, setCategory] = useState("all");

  const canManageRules = useMemo(() => {
    if (user?.role !== "SUPER_ADMIN") return false;
    if (!user.permissions || user.permissions.length === 0) return true;
    return (
      user.permissions.includes("superadmin.full_access") ||
      user.permissions.includes("alerts.manage")
    );
  }, [user]);

  const fetchAlerts = async (manual = false) => {
    try {
      if (manual) setRefreshing(true);
      else setLoading(true);

      const response = await api.get("/dashboard/superadmin/alerts");
      setData(response.data);
    } catch (error) {
      console.error("Error fetching alert center", error);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    fetchAlerts();
  }, []);

  const fetchAlertRules = async () => {
    try {
      setRulesLoading(true);
      const response = await api.get("/dashboard/superadmin/alert-rules");
      setRules(response.data);
      const nextDrafts = (response.data?.items || []).reduce(
        (accumulator: Record<string, AlertRuleDraft>, rule: AlertRuleItem) => {
          accumulator[rule.key] = {
            enabled: rule.enabled,
            warningThreshold: String(rule.warningThreshold ?? ""),
            criticalThreshold:
              rule.criticalThreshold === null || rule.criticalThreshold === undefined
                ? ""
                : String(rule.criticalThreshold),
          };
          return accumulator;
        },
        {},
      );
      setRuleDrafts(nextDrafts);
    } catch (error) {
      console.error("Error fetching alert rules", error);
      toast.error("Impossible de charger les regles d'alerte.");
    } finally {
      setRulesLoading(false);
    }
  };

  useEffect(() => {
    fetchAlertRules();
  }, []);

  useEffect(() => {
    const interval = setInterval(() => {
      fetchAlerts(true);
    }, (data?.autoRefreshSeconds || 60) * 1000);

    return () => clearInterval(interval);
  }, [data?.autoRefreshSeconds]);

  const filteredItems = useMemo(() => {
    const items = data?.items || [];
    const needle = search.trim().toLowerCase();

    return items.filter((item) => {
      const matchesSeverity = severity === "all" || item.severity === severity;
      const matchesCategory = category === "all" || item.category === category;
      const matchesSearch =
        !needle ||
        item.title.toLowerCase().includes(needle) ||
        item.message.toLowerCase().includes(needle);

      return matchesSeverity && matchesCategory && matchesSearch;
    });
  }, [category, data?.items, search, severity]);

  const handleRuleDraftChange = (
    key: string,
    field: keyof AlertRuleDraft,
    value: string | boolean,
  ) => {
    setRuleDrafts((current) => ({
      ...current,
      [key]: {
        ...current[key],
        [field]: value,
      },
    }));
  };

  const handleSaveRules = async () => {
    if (!rules?.items?.length) return;

    try {
      setSavingRules(true);
      const payload = rules.items.map((rule) => {
        const draft = ruleDrafts[rule.key];
        return {
          key: rule.key,
          enabled: draft?.enabled ?? rule.enabled,
          warningThreshold: Number(draft?.warningThreshold ?? rule.warningThreshold),
          criticalThreshold:
            draft?.criticalThreshold === "" || draft?.criticalThreshold === undefined
              ? null
              : Number(draft.criticalThreshold),
        };
      });

      const response = await api.patch("/dashboard/superadmin/alert-rules", {
        items: payload,
      });

      toast.success("Regles d'alerte mises a jour.");
      setRules(response.data?.snapshot || null);
      const nextDrafts = (response.data?.snapshot?.items || []).reduce(
        (accumulator: Record<string, AlertRuleDraft>, rule: AlertRuleItem) => {
          accumulator[rule.key] = {
            enabled: rule.enabled,
            warningThreshold: String(rule.warningThreshold ?? ""),
            criticalThreshold:
              rule.criticalThreshold === null || rule.criticalThreshold === undefined
                ? ""
                : String(rule.criticalThreshold),
          };
          return accumulator;
        },
        {},
      );
      setRuleDrafts(nextDrafts);
      fetchAlerts(true);
    } catch (error: any) {
      toast.error(error?.response?.data?.message || "Mise a jour des regles impossible.");
    } finally {
      setSavingRules(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-slate-900">Centre alertes</h1>
          <p className="text-slate-500">
            Vue consolidee des alertes systeme, abonnements, support et taches planifiees.
          </p>
        </div>
        <div className="flex items-center gap-3">
          {data?.updatedAt ? (
            <span className="hidden text-xs font-medium text-slate-400 md:block">
              Mis a jour a {new Date(data.updatedAt).toLocaleTimeString("fr-FR")}
            </span>
          ) : null}
          <Button
            variant="outline"
            className={refreshing ? "animate-spin" : ""}
            onClick={() => fetchAlerts(true)}
            disabled={refreshing}
          >
            <RefreshCcw className="mr-2 h-4 w-4" />
            Actualiser
          </Button>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-5">
        <Card className="border-red-100 bg-red-50/70">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-semibold text-red-700">Critiques</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold text-red-900">{data?.summary?.critical ?? 0}</div>
          </CardContent>
        </Card>
        <Card className="border-amber-100 bg-amber-50/70">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-semibold text-amber-700">Warnings</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold text-amber-900">{data?.summary?.warning ?? 0}</div>
          </CardContent>
        </Card>
        <Card className="border-indigo-100 bg-indigo-50/70">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-semibold text-indigo-700">Support prioritaire</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold text-indigo-900">{data?.summary?.criticalSupportCount ?? 0}</div>
          </CardContent>
        </Card>
        <Card className="border-sky-100 bg-sky-50/70">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-semibold text-sky-700">Notif non lues</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold text-sky-900">{data?.summary?.unreadNotificationCount ?? 0}</div>
          </CardContent>
        </Card>
        <Card className="border-emerald-100 bg-emerald-50/70">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-semibold text-emerald-700">Etat sante</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-emerald-900">{data?.summary?.healthStatus || "UP"}</div>
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-4 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader className="border-b border-slate-100">
            <CardTitle className="flex items-center gap-2 text-base">
              <AlertTriangle className="h-4 w-4 text-rose-500" />
              Flux d alertes
            </CardTitle>
            <CardDescription>
              Les alertes sont triees par severite puis par date.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4 pt-4">
            <div className="grid gap-3 md:grid-cols-3">
              <Input
                placeholder="Rechercher..."
                value={search}
                onChange={(event) => setSearch(event.target.value)}
              />
              <select
                className="h-10 rounded-md border border-slate-200 bg-white px-3 text-sm"
                value={severity}
                onChange={(event) => setSeverity(event.target.value)}
              >
                <option value="all">Toutes severites</option>
                <option value="critical">Critique</option>
                <option value="warning">Warning</option>
                <option value="info">Info</option>
                <option value="success">OK</option>
              </select>
              <select
                className="h-10 rounded-md border border-slate-200 bg-white px-3 text-sm"
                value={category}
                onChange={(event) => setCategory(event.target.value)}
              >
                <option value="all">Toutes categories</option>
                <option value="system">Systeme</option>
                <option value="subscription">Abonnements</option>
                <option value="support">Support</option>
                <option value="task">Taches</option>
                <option value="notification">Notifications</option>
              </select>
            </div>

            {loading ? (
              <div className="rounded-lg border border-dashed border-slate-200 p-10 text-center text-sm text-slate-400">
                Chargement des alertes...
              </div>
            ) : filteredItems.length === 0 ? (
              <div className="rounded-lg border border-dashed border-slate-200 p-10 text-center text-sm text-slate-400">
                Aucune alerte ne correspond aux filtres actuels.
              </div>
            ) : (
              <div className="space-y-3">
                {filteredItems.map((item) => (
                  <div key={item.id} className="rounded-xl border border-slate-200 p-4">
                    <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
                      <div className="space-y-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="text-sm font-semibold text-slate-900">{item.title}</p>
                          <Badge className={severityStyles(item.severity)}>
                            {severityLabel(item.severity)}
                          </Badge>
                          <Badge variant="outline">{categoryLabel(item.category)}</Badge>
                        </div>
                        <p className="text-sm text-slate-600">{item.message}</p>
                        <p className="text-xs text-slate-400">
                          {new Date(item.timestamp).toLocaleString("fr-FR")}
                        </p>
                      </div>
                      {item.href ? (
                        <Link href={item.href}>
                          <Button variant="outline" size="sm">Ouvrir</Button>
                        </Link>
                      ) : null}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <div className="space-y-4">
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="flex items-center gap-2 text-base">
                <ShieldAlert className="h-4 w-4 text-indigo-500" />
                Systeme
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-sm text-slate-600">
              <div className="flex items-center justify-between">
                <span>Etat global</span>
                <Badge className={severityStyles(data?.summary?.healthStatus === "CRITICAL" ? "critical" : data?.summary?.healthStatus === "DEGRADED" ? "warning" : "success")}>
                  {data?.summary?.healthStatus || "UP"}
                </Badge>
              </div>
              <div className="flex items-center justify-between">
                <span>Taches en echec</span>
                <strong>{data?.summary?.failedTaskCount ?? 0}</strong>
              </div>
              <div className="flex items-center justify-between">
                <span>Warnings actifs</span>
                <strong>{data?.summary?.warning ?? 0}</strong>
              </div>
              <Link href="/dashboard/monitoring" className="inline-flex text-xs font-semibold text-indigo-600 hover:text-indigo-700">
                Ouvrir monitoring
              </Link>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="flex items-center gap-2 text-base">
                <Clock className="h-4 w-4 text-amber-500" />
                Abonnements
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-sm text-slate-600">
              <div className="flex items-center justify-between">
                <span>Expirations proches</span>
                <strong>{data?.summary?.expiringSchoolsCount ?? 0}</strong>
              </div>
              <div className="flex items-center justify-between">
                <span>Renouvellements urgents</span>
                <strong>{data?.summary?.urgentRenewalCount ?? 0}</strong>
              </div>
              <Link href="/dashboard/subscriptions" className="inline-flex text-xs font-semibold text-indigo-600 hover:text-indigo-700">
                Ouvrir abonnements
              </Link>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="flex items-center gap-2 text-base">
                <Wrench className="h-4 w-4 text-rose-500" />
                Support et communications
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-sm text-slate-600">
              <div className="flex items-center justify-between">
                <span>Tickets critiques</span>
                <strong>{data?.summary?.criticalSupportCount ?? 0}</strong>
              </div>
              <div className="flex items-center justify-between">
                <span>Notif non lues</span>
                <strong>{data?.summary?.unreadNotificationCount ?? 0}</strong>
              </div>
              <div className="flex flex-wrap gap-2">
                <Link href="/dashboard/support">
                  <Button variant="outline" size="sm">Support</Button>
                </Link>
                <Link href="/dashboard/notifications">
                  <Button variant="outline" size="sm">
                    <Bell className="mr-2 h-4 w-4" />
                    Notifications
                  </Button>
                </Link>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>

      <Card>
        <CardHeader className="border-b border-slate-100">
          <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
            <div>
              <CardTitle className="flex items-center gap-2 text-base">
                <Settings2 className="h-4 w-4 text-slate-500" />
                Regles d alerte
              </CardTitle>
              <CardDescription>
                Seuils utilises en temps reel par le centre d alertes et le dashboard super admin.
              </CardDescription>
            </div>
            <div className="flex items-center gap-2 text-xs text-slate-500">
              <Badge variant="outline">{rules?.stats?.enabled ?? 0} actives</Badge>
              <Badge variant="outline">{rules?.stats?.customized ?? 0} personnalisees</Badge>
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-4 pt-4">
          {rulesLoading ? (
            <div className="rounded-lg border border-dashed border-slate-200 p-10 text-center text-sm text-slate-400">
              Chargement des regles...
            </div>
          ) : !rules?.items?.length ? (
            <div className="rounded-lg border border-dashed border-slate-200 p-10 text-center text-sm text-slate-400">
              Aucune regle disponible.
            </div>
          ) : (
            <div className="grid gap-4 xl:grid-cols-2">
              {rules.items.map((rule) => {
                const draft = ruleDrafts[rule.key];
                return (
                  <div key={rule.key} className="rounded-xl border border-slate-200 p-4">
                    <div className="flex flex-col gap-4">
                      <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
                        <div className="space-y-2">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="text-sm font-semibold text-slate-900">{rule.label}</p>
                            <Badge variant="outline">{categoryBadgeLabel(rule.category)}</Badge>
                            {rule.isCustom ? <Badge className="bg-indigo-100 text-indigo-700">Custom</Badge> : null}
                          </div>
                          <p className="text-sm text-slate-600">{rule.description}</p>
                          <p className="text-xs text-slate-400">
                            Comparaison: {rule.comparison === "gte" ? "declenche si la valeur monte" : "declenche si la valeur descend"}.
                            {rule.updatedAt
                              ? ` Derniere maj: ${new Date(rule.updatedAt).toLocaleString("fr-FR")}.`
                              : " Valeurs par defaut actives."}
                          </p>
                        </div>
                        <div className="flex items-center gap-3 rounded-xl border px-3 py-2">
                          <Label className="text-sm">Active</Label>
                          <Switch
                            checked={draft?.enabled ?? rule.enabled}
                            onCheckedChange={(checked) =>
                              handleRuleDraftChange(rule.key, "enabled", checked)
                            }
                            disabled={!canManageRules}
                          />
                        </div>
                      </div>

                      <div className="grid gap-4 md:grid-cols-2">
                        <div className="grid gap-2">
                          <Label htmlFor={`${rule.key}-warning`}>
                            Seuil warning ({thresholdSuffix(rule.unit) || rule.unit})
                          </Label>
                          <Input
                            id={`${rule.key}-warning`}
                            type="number"
                            min={rule.min}
                            max={rule.max}
                            value={draft?.warningThreshold ?? String(rule.warningThreshold)}
                            onChange={(event) =>
                              handleRuleDraftChange(rule.key, "warningThreshold", event.target.value)
                            }
                            disabled={!canManageRules}
                          />
                          <p className="text-xs text-slate-400">
                            Defaut: {rule.defaultWarningThreshold}
                            {thresholdSuffix(rule.unit)}
                          </p>
                        </div>
                        <div className="grid gap-2">
                          <Label htmlFor={`${rule.key}-critical`}>
                            Seuil critique
                            {thresholdSuffix(rule.unit) ? ` (${thresholdSuffix(rule.unit)})` : ""}
                          </Label>
                          <Input
                            id={`${rule.key}-critical`}
                            type="number"
                            min={rule.min}
                            max={rule.max}
                            value={
                              draft?.criticalThreshold ??
                              (rule.criticalThreshold === null ? "" : String(rule.criticalThreshold))
                            }
                            onChange={(event) =>
                              handleRuleDraftChange(rule.key, "criticalThreshold", event.target.value)
                            }
                            disabled={!canManageRules}
                            placeholder={rule.defaultCriticalThreshold === null ? "Aucun" : undefined}
                          />
                          <p className="text-xs text-slate-400">
                            Defaut:{" "}
                            {rule.defaultCriticalThreshold === null
                              ? "aucun"
                              : `${rule.defaultCriticalThreshold}${thresholdSuffix(rule.unit)}`}
                          </p>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 px-6 py-4">
          <div className="text-xs text-slate-500">
            {canManageRules
              ? "Les changements sont appliques immediatement au centre d alertes et au dashboard."
              : "Lecture seule. Il faut la permission de configuration des alertes pour modifier ces seuils."}
          </div>
          <div className="flex items-center gap-2">
            <Button variant="outline" onClick={fetchAlertRules} disabled={rulesLoading}>
              Actualiser les regles
            </Button>
            <Button onClick={handleSaveRules} disabled={!canManageRules || savingRules || rulesLoading}>
              {savingRules ? "Enregistrement..." : "Enregistrer les regles"}
            </Button>
          </div>
        </div>
      </Card>
    </div>
  );
}
