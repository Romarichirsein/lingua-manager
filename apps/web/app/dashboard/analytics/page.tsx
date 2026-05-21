"use client";

import { useEffect, useMemo, useState } from "react";
import api, { getApiErrorMessage } from "@/lib/api";
import { toast } from "sonner";
import {
  Activity,
  AlertTriangle,
  BarChart3,
  Building2,
  CreditCard,
  Loader2,
  ShieldCheck,
  TrendingUp,
  UserCheck,
  Users,
} from "lucide-react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

type AnalyticsPayload = {
  updatedAt: string;
  autoRefreshSeconds: number;
  period: string;
  summary: {
    schools: {
      total: number;
      active: number;
      trial: number;
      expiredOrSuspended: number;
      newThisMonth: number;
    };
    users: {
      total: number;
      active30d: number;
      active7d: number;
      loginCount30d: number;
      loginCount7d: number;
    };
    students: {
      total: number;
      active: number;
    };
    subscriptions: {
      mrr: number;
      arr: number;
      conversionTrialToPaid: number;
      churnRate: number;
      pendingRequests: number;
      expiringSoon: number;
      urgentRenewals: number;
    };
  };
  finance: {
    mrr: number;
    arr: number;
    validatedRevenue: number;
    pendingRevenue: number;
    periodRevenue: number;
    revenueThisMonth: number;
    averageTransactionValue: number;
    paymentSuccessRate: {
      rate: number;
      success: number;
      failed: number;
    };
  };
  support: {
    open: number;
    inProgress: number;
    criticalOrHigh: number;
  };
  health: {
    status: string;
    database: string;
    redis: string;
    storage: string;
    email: string;
    queues: string;
    memoryPercent?: number;
    loadAverage1m?: number;
  };
  charts: {
    monthlyRevenue: Array<{ month: string; revenue: number }>;
    monthlySignups: Array<{ month: string; schools: number }>;
    planDistribution: Array<{ name: string; value: number }>;
    dailyActivity: Array<{ day: string; students: number; payments: number; logins: number }>;
    acquisitionChannels: Array<{ name: string; value: number }>;
    subscriptionStatusTimeline: Array<{ month: string; active: number; trial: number; expired: number }>;
    cityDistribution: Array<{ name: string; value: number }>;
  };
  schools: Array<{
    id: string;
    name: string;
    city: string;
    plan: string;
    subscriptionStatus: string;
    subscriptionEnd?: string | null;
    totalStudents: number;
    activeStudents: number;
    totalUsers: number;
    activeUsers: number;
    enrollments: number;
    revenuePeriod: number;
    mrr: number;
    newStudentsPeriod: number;
    lastActivityAt?: string | null;
    lastLoginAt?: string | null;
    engagementScore: number;
    engagementLevel: "high" | "medium" | "low";
  }>;
  recentActivity: Array<{
    id: string;
    action: string;
    createdAt: string;
    school?: { name?: string | null } | null;
  }>;
};

function formatCurrency(value: number) {
  return `${(value || 0).toLocaleString("fr-FR")} FCFA`;
}

function StatCard({
  title,
  value,
  helper,
  icon: Icon,
}: {
  title: string;
  value: string;
  helper?: string;
  icon: typeof Users;
}) {
  return (
    <Card className="border-slate-200 shadow-sm">
      <CardContent className="flex items-center justify-between p-5">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">{title}</p>
          <p className="mt-1 text-2xl font-bold text-slate-900">{value}</p>
          {helper ? <p className="mt-1 text-xs text-slate-500">{helper}</p> : null}
        </div>
        <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-slate-50 text-indigo-600">
          <Icon className="h-5 w-5" />
        </div>
      </CardContent>
    </Card>
  );
}

function getHealthBadge(status: string) {
  if (status === "CRITICAL") {
    return <Badge className="bg-rose-100 text-rose-700 hover:bg-rose-100">Critique</Badge>;
  }
  if (status === "DEGRADED") {
    return <Badge className="bg-amber-100 text-amber-700 hover:bg-amber-100">Degrade</Badge>;
  }
  return <Badge className="bg-emerald-100 text-emerald-700 hover:bg-emerald-100">Operationnel</Badge>;
}

function getEngagementBadge(level: "high" | "medium" | "low") {
  if (level === "high") {
    return <Badge className="bg-emerald-100 text-emerald-700 hover:bg-emerald-100">Eleve</Badge>;
  }
  if (level === "medium") {
    return <Badge className="bg-amber-100 text-amber-700 hover:bg-amber-100">Moyen</Badge>;
  }
  return <Badge className="bg-slate-200 text-slate-700 hover:bg-slate-200">Bas</Badge>;
}

function getSubscriptionBadge(status: string) {
  if (status === "ACTIVE") {
    return <Badge className="bg-emerald-100 text-emerald-700 hover:bg-emerald-100">Active</Badge>;
  }
  if (status === "TRIAL") {
    return <Badge className="bg-sky-100 text-sky-700 hover:bg-sky-100">Trial</Badge>;
  }
  if (status === "SUSPENDED") {
    return <Badge className="bg-rose-100 text-rose-700 hover:bg-rose-100">Suspendue</Badge>;
  }
  return <Badge variant="secondary">{status}</Badge>;
}

export default function AnalyticsPage() {
  const [period, setPeriod] = useState("30d");
  const [loading, setLoading] = useState(true);
  const [analytics, setAnalytics] = useState<AnalyticsPayload | null>(null);

  useEffect(() => {
    let cancelled = false;

    const fetchAnalytics = async () => {
      try {
        setLoading(true);
        const response = await api.get(`/dashboard/superadmin/analytics?period=${period}`);
        if (!cancelled) {
          setAnalytics(response.data);
        }
      } catch (error) {
        if (!cancelled) {
          toast.error(getApiErrorMessage(error, "Impossible de charger les analytics plateforme."));
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    };

    fetchAnalytics();
    return () => {
      cancelled = true;
    };
  }, [period]);

  const topCities = useMemo(() => analytics?.charts.cityDistribution || [], [analytics]);

  return (
    <div className="max-w-7xl space-y-8">
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-slate-900">Analytics plateforme</h1>
          <p className="mt-1 text-slate-500">
            Vue globale de la croissance, des revenus, de l engagement et de la sante du parc ecoles.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <Select value={period} onValueChange={setPeriod}>
            <SelectTrigger className="w-[190px]">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="7d">7 derniers jours</SelectItem>
              <SelectItem value="30d">30 derniers jours</SelectItem>
              <SelectItem value="90d">90 derniers jours</SelectItem>
              <SelectItem value="12m">12 derniers mois</SelectItem>
            </SelectContent>
          </Select>
          {loading ? (
            <Badge variant="secondary" className="gap-2">
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              Chargement
            </Badge>
          ) : analytics ? (
            <Badge variant="outline" className="border-slate-200 text-slate-600">
              Maj {new Date(analytics.updatedAt).toLocaleString("fr-FR")}
            </Badge>
          ) : null}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-5">
        {loading ? (
          Array.from({ length: 5 }).map((_, index) => <Skeleton key={index} className="h-28 w-full" />)
        ) : (
          <>
            <StatCard
              title="Ecoles actives"
              value={`${analytics?.summary.schools.active ?? 0}/${analytics?.summary.schools.total ?? 0}`}
              helper={`${analytics?.summary.schools.newThisMonth ?? 0} nouvelles ce mois`}
              icon={Building2}
            />
            <StatCard
              title="Utilisateurs actifs 30j"
              value={`${analytics?.summary.users.active30d ?? 0}`}
              helper={`${analytics?.summary.users.loginCount30d ?? 0} connexions sur 30j`}
              icon={UserCheck}
            />
            <StatCard
              title="MRR"
              value={formatCurrency(analytics?.finance.mrr ?? 0)}
              helper={`ARR ${formatCurrency(analytics?.finance.arr ?? 0)}`}
              icon={TrendingUp}
            />
            <StatCard
              title="Revenus periode"
              value={formatCurrency(analytics?.finance.periodRevenue ?? 0)}
              helper={`Ticket moyen ${formatCurrency(analytics?.finance.averageTransactionValue ?? 0)}`}
              icon={CreditCard}
            />
            <StatCard
              title="Taux paiement"
              value={`${analytics?.finance.paymentSuccessRate.rate ?? 0}%`}
              helper={`${analytics?.finance.paymentSuccessRate.success ?? 0} succes / ${analytics?.finance.paymentSuccessRate.failed ?? 0} echecs`}
              icon={ShieldCheck}
            />
          </>
        )}
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        <Card className="border-slate-200 shadow-sm xl:col-span-2">
          <CardHeader className="border-b border-slate-100">
            <CardTitle className="text-base">Revenus mensuels plateforme</CardTitle>
          </CardHeader>
          <CardContent className="h-80 p-4">
            {loading ? (
              <Skeleton className="h-full w-full" />
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={analytics?.charts.monthlyRevenue ?? []}>
                  <defs>
                    <linearGradient id="analyticsRevenue" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#2563eb" stopOpacity={0.35} />
                      <stop offset="95%" stopColor="#2563eb" stopOpacity={0.05} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid vertical={false} stroke="#e2e8f0" />
                  <XAxis dataKey="month" />
                  <YAxis />
                  <Tooltip formatter={(value: number) => formatCurrency(value)} />
                  <Area type="monotone" dataKey="revenue" stroke="#2563eb" fill="url(#analyticsRevenue)" strokeWidth={2} />
                </AreaChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>

        <Card className="border-slate-200 shadow-sm">
          <CardHeader className="border-b border-slate-100">
            <CardTitle className="flex items-center justify-between text-base">
              <span>Sante plateforme</span>
              {!loading && analytics ? getHealthBadge(analytics.health.status) : null}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4 p-5">
            {loading ? (
              <Skeleton className="h-48 w-full" />
            ) : (
              <>
                <div className="grid grid-cols-2 gap-3 text-sm">
                  <div className="rounded-xl bg-slate-50 p-3">
                    <div className="text-slate-400">Database</div>
                    <div className="mt-1 font-semibold text-slate-900">{analytics?.health.database}</div>
                  </div>
                  <div className="rounded-xl bg-slate-50 p-3">
                    <div className="text-slate-400">Redis</div>
                    <div className="mt-1 font-semibold text-slate-900">{analytics?.health.redis}</div>
                  </div>
                  <div className="rounded-xl bg-slate-50 p-3">
                    <div className="text-slate-400">Storage</div>
                    <div className="mt-1 font-semibold text-slate-900">{analytics?.health.storage}</div>
                  </div>
                  <div className="rounded-xl bg-slate-50 p-3">
                    <div className="text-slate-400">Queues</div>
                    <div className="mt-1 font-semibold text-slate-900">{analytics?.health.queues}</div>
                  </div>
                </div>
                <div className="space-y-2 rounded-xl border border-slate-200 p-4">
                  <div className="flex items-center justify-between text-sm">
                    <span className="text-slate-500">Memoire</span>
                    <span className="font-medium text-slate-900">{analytics?.health.memoryPercent ?? 0}%</span>
                  </div>
                  <div className="flex items-center justify-between text-sm">
                    <span className="text-slate-500">Load average</span>
                    <span className="font-medium text-slate-900">{analytics?.health.loadAverage1m ?? 0}</span>
                  </div>
                  <div className="flex items-center justify-between text-sm">
                    <span className="text-slate-500">Support prioritaire</span>
                    <span className="font-medium text-slate-900">{analytics?.support.criticalOrHigh ?? 0}</span>
                  </div>
                </div>
              </>
            )}
          </CardContent>
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <Card className="border-slate-200 shadow-sm">
          <CardHeader className="border-b border-slate-100">
            <CardTitle className="text-base">Croissance des inscriptions ecoles</CardTitle>
          </CardHeader>
          <CardContent className="h-80 p-4">
            {loading ? (
              <Skeleton className="h-full w-full" />
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={analytics?.charts.monthlySignups ?? []}>
                  <CartesianGrid vertical={false} stroke="#e2e8f0" />
                  <XAxis dataKey="month" />
                  <YAxis />
                  <Tooltip />
                  <Bar dataKey="schools" fill="#0f766e" radius={[8, 8, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>

        <Card className="border-slate-200 shadow-sm">
          <CardHeader className="border-b border-slate-100">
            <CardTitle className="text-base">Statuts abonnement</CardTitle>
          </CardHeader>
          <CardContent className="h-80 p-4">
            {loading ? (
              <Skeleton className="h-full w-full" />
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={analytics?.charts.subscriptionStatusTimeline ?? []}>
                  <CartesianGrid vertical={false} stroke="#e2e8f0" />
                  <XAxis dataKey="month" />
                  <YAxis />
                  <Tooltip />
                  <Bar dataKey="active" stackId="status" fill="#16a34a" radius={[6, 6, 0, 0]} />
                  <Bar dataKey="trial" stackId="status" fill="#0284c7" radius={[6, 6, 0, 0]} />
                  <Bar dataKey="expired" stackId="status" fill="#f97316" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        <Card className="border-slate-200 shadow-sm">
          <CardHeader className="border-b border-slate-100">
            <CardTitle className="text-base">Canaux d acquisition</CardTitle>
          </CardHeader>
          <CardContent className="h-72 p-4">
            {loading ? (
              <Skeleton className="h-full w-full" />
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={analytics?.charts.acquisitionChannels ?? []}>
                  <CartesianGrid vertical={false} stroke="#e2e8f0" />
                  <XAxis dataKey="name" hide />
                  <YAxis />
                  <Tooltip />
                  <Bar dataKey="value" fill="#7c3aed" radius={[8, 8, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>

        <Card className="border-slate-200 shadow-sm">
          <CardHeader className="border-b border-slate-100">
            <CardTitle className="text-base">Repartition des plans</CardTitle>
          </CardHeader>
          <CardContent className="h-72 p-4">
            {loading ? (
              <Skeleton className="h-full w-full" />
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={analytics?.charts.planDistribution ?? []}>
                  <CartesianGrid vertical={false} stroke="#e2e8f0" />
                  <XAxis dataKey="name" />
                  <YAxis />
                  <Tooltip />
                  <Bar dataKey="value" fill="#0891b2" radius={[8, 8, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>

        <Card className="border-slate-200 shadow-sm">
          <CardHeader className="border-b border-slate-100">
            <CardTitle className="text-base">Top villes</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 p-5">
            {loading ? (
              <Skeleton className="h-48 w-full" />
            ) : topCities.length ? (
              topCities.map((city) => (
                <div key={city.name} className="flex items-center justify-between rounded-xl bg-slate-50 px-4 py-3">
                  <div className="font-medium text-slate-800">{city.name}</div>
                  <Badge variant="secondary">{city.value} ecoles</Badge>
                </div>
              ))
            ) : (
              <div className="rounded-xl border border-dashed border-slate-200 p-6 text-sm text-slate-500">
                Aucune ville disponible.
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-4">
        <Card className="border-slate-200 shadow-sm xl:col-span-3">
          <CardHeader className="border-b border-slate-100">
            <CardTitle className="text-base">Activite journaliere</CardTitle>
          </CardHeader>
          <CardContent className="h-72 p-4">
            {loading ? (
              <Skeleton className="h-full w-full" />
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={analytics?.charts.dailyActivity ?? []}>
                  <CartesianGrid vertical={false} stroke="#e2e8f0" />
                  <XAxis dataKey="day" hide />
                  <YAxis />
                  <Tooltip />
                  <Bar dataKey="logins" fill="#2563eb" radius={[6, 6, 0, 0]} />
                  <Bar dataKey="payments" fill="#14b8a6" radius={[6, 6, 0, 0]} />
                  <Bar dataKey="students" fill="#f59e0b" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>

        <Card className="border-slate-200 shadow-sm">
          <CardHeader className="border-b border-slate-100">
            <CardTitle className="text-base">Radar operationnel</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 p-5">
            {loading ? (
              <Skeleton className="h-48 w-full" />
            ) : (
              <>
                <div className="rounded-xl bg-slate-50 p-4">
                  <div className="text-xs font-semibold uppercase tracking-wide text-slate-400">Conversion trial</div>
                  <div className="mt-1 text-2xl font-bold text-slate-900">
                    {analytics?.summary.subscriptions.conversionTrialToPaid ?? 0}%
                  </div>
                </div>
                <div className="rounded-xl bg-slate-50 p-4">
                  <div className="text-xs font-semibold uppercase tracking-wide text-slate-400">Churn</div>
                  <div className="mt-1 text-2xl font-bold text-slate-900">
                    {analytics?.summary.subscriptions.churnRate ?? 0}%
                  </div>
                </div>
                <div className="rounded-xl bg-slate-50 p-4">
                  <div className="text-xs font-semibold uppercase tracking-wide text-slate-400">Demandes urgentes</div>
                  <div className="mt-1 text-2xl font-bold text-slate-900">
                    {analytics?.summary.subscriptions.urgentRenewals ?? 0}
                  </div>
                </div>
                <div className="rounded-xl bg-slate-50 p-4">
                  <div className="text-xs font-semibold uppercase tracking-wide text-slate-400">Support ouvert</div>
                  <div className="mt-1 text-2xl font-bold text-slate-900">
                    {analytics?.support.open ?? 0}
                  </div>
                </div>
              </>
            )}
          </CardContent>
        </Card>
      </div>

      <Card className="border-slate-200 shadow-sm">
        <CardHeader className="border-b border-slate-100">
          <CardTitle className="flex items-center gap-2 text-base">
            <BarChart3 className="h-4 w-4 text-indigo-600" />
            Performance par ecole
          </CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Ecole</TableHead>
                <TableHead>Plan</TableHead>
                <TableHead>Statut</TableHead>
                <TableHead>Eleves actifs</TableHead>
                <TableHead>Users actifs</TableHead>
                <TableHead>Revenu periode</TableHead>
                <TableHead>MRR</TableHead>
                <TableHead>Engagement</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                Array.from({ length: 6 }).map((_, index) => (
                  <TableRow key={index}>
                    <TableCell colSpan={8}>
                      <Skeleton className="h-8 w-full" />
                    </TableCell>
                  </TableRow>
                ))
              ) : analytics?.schools?.length ? (
                analytics.schools.map((school) => (
                  <TableRow key={school.id}>
                    <TableCell>
                      <div className="font-semibold text-slate-900">{school.name}</div>
                      <div className="text-xs text-slate-500">
                        {school.city}
                        {school.lastLoginAt
                          ? ` · Derniere connexion ${new Date(school.lastLoginAt).toLocaleDateString("fr-FR")}`
                          : ""}
                      </div>
                    </TableCell>
                    <TableCell>{school.plan}</TableCell>
                    <TableCell>{getSubscriptionBadge(school.subscriptionStatus)}</TableCell>
                    <TableCell>
                      <div className="font-medium text-slate-900">{school.activeStudents}</div>
                      <div className="text-xs text-slate-500">/{school.totalStudents} total</div>
                    </TableCell>
                    <TableCell>
                      <div className="font-medium text-slate-900">{school.activeUsers}</div>
                      <div className="text-xs text-slate-500">/{school.totalUsers} total</div>
                    </TableCell>
                    <TableCell>{formatCurrency(school.revenuePeriod)}</TableCell>
                    <TableCell>{formatCurrency(school.mrr)}</TableCell>
                    <TableCell>
                      <div className="flex items-center gap-2">
                        {getEngagementBadge(school.engagementLevel)}
                        <span className="text-sm font-semibold text-slate-900">{school.engagementScore}/100</span>
                      </div>
                    </TableCell>
                  </TableRow>
                ))
              ) : (
                <TableRow>
                  <TableCell colSpan={8} className="py-10 text-center text-slate-500">
                    Aucune donnee ecole disponible.
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <Card className="border-slate-200 shadow-sm">
          <CardHeader className="border-b border-slate-100">
            <CardTitle className="flex items-center gap-2 text-base">
              <Activity className="h-4 w-4 text-indigo-600" />
              Activite recente
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 p-5">
            {loading ? (
              <Skeleton className="h-40 w-full" />
            ) : analytics?.recentActivity?.length ? (
              analytics.recentActivity.map((entry) => (
                <div key={entry.id} className="rounded-xl bg-slate-50 px-4 py-3">
                  <div className="text-sm font-medium text-slate-800">{entry.action}</div>
                  <div className="mt-1 text-xs text-slate-500">
                    {entry.school?.name || "Plateforme"} · {new Date(entry.createdAt).toLocaleString("fr-FR")}
                  </div>
                </div>
              ))
            ) : (
              <div className="rounded-xl border border-dashed border-slate-200 p-6 text-sm text-slate-500">
                Aucune activite recente.
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="border-slate-200 shadow-sm">
          <CardHeader className="border-b border-slate-100">
            <CardTitle className="flex items-center gap-2 text-base">
              <AlertTriangle className="h-4 w-4 text-amber-500" />
              Signaux prioritaires
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 p-5">
            {loading ? (
              <Skeleton className="h-40 w-full" />
            ) : (
              <>
                <div className="rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-800">
                  Abonnements a surveiller: <strong>{analytics?.summary.subscriptions.expiringSoon ?? 0}</strong>
                </div>
                <div className="rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-800">
                  Tickets critiques ou hauts: <strong>{analytics?.support.criticalOrHigh ?? 0}</strong>
                </div>
                <div className="rounded-xl bg-sky-50 px-4 py-3 text-sm text-sky-800">
                  Ecoles en trial: <strong>{analytics?.summary.schools.trial ?? 0}</strong>
                </div>
                <div className="rounded-xl bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
                  Utilisateurs actifs 7 jours: <strong>{analytics?.summary.users.active7d ?? 0}</strong>
                </div>
              </>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

