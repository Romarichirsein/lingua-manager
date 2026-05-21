"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import api from "@/lib/api";
import { useAuthStore } from "@/hooks/use-auth-store";
import { toast } from "sonner";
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
import {
  BookOpen,
  CheckCircle2,
  CreditCard,
  Download,
  FileBarChart,
  Info,
  Loader2,
  Shield,
  TrendingUp,
  Users,
  Wallet,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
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

type SchoolStats = {
  kpis: {
    activeStudents: { value: number; variation?: number };
    newEnrollments: { value: number; variation?: number };
    revenueCollected: { value: number; variation?: number };
    balanceToCollect: { value: number };
    subscription?: { plan: string; status: string; daysLeft: number };
  };
  charts: {
    revenueHistory: Array<{ month: string; revenue: number }>;
    enrollmentHistory: Array<{ month: string; count: number }>;
    languageDistribution: Array<{ name: string; value: number }>;
    levelDistribution: Array<{ name: string; value: number }>;
    dailyActivity: Array<{ day: string; students: number; enrollments: number; payments: number }>;
    teacherDistribution: Array<{ name: string; value: number }>;
  };
  activeSessions: Array<{
    id: string;
    name: string;
    startDate?: string | null;
    endDate?: string | null;
    _count?: { enrollments?: number };
  }>;
};

const SCHOOL_EXPORTS = [
  {
    id: "students",
    title: "Liste des etudiants",
    description: "Export complet des eleves avec coordonnees, langue, niveau et statut.",
    endpoint: "/exports/school/students/csv",
    filename: "etudiants",
    icon: Users,
  },
  {
    id: "enrollments",
    title: "Inscriptions",
    description: "Toutes les inscriptions avec montants, soldes restants, sessions et statuts.",
    endpoint: "/exports/school/enrollments/csv",
    filename: "inscriptions",
    icon: BookOpen,
  },
  {
    id: "payments",
    title: "Historique des paiements",
    description: "Tous les paiements enregistres avec montants, methodes, dates et statuts.",
    endpoint: "/exports/school/payments/csv",
    filename: "paiements",
    icon: CreditCard,
  },
];

const SUPER_ADMIN_EXPORTS = [
  {
    id: "schools",
    title: "Liste des ecoles",
    description: "Ecoles, abonnements, plans et contacts.",
    endpoint: "/exports/schools/csv",
    filename: "ecoles",
    format: "csv",
    icon: Users,
  },
  {
    id: "transactions",
    title: "Transactions plateforme",
    description: "Paiements, renouvellements et transactions echouees.",
    endpoint: "/exports/transactions/csv",
    filename: "transactions",
    format: "csv",
    icon: CreditCard,
  },
  {
    id: "subscriptions",
    title: "Abonnements",
    description: "Etat des abonnements et dates d'expiration.",
    endpoint: "/exports/subscriptions/csv",
    filename: "abonnements",
    format: "csv",
    icon: TrendingUp,
  },
  {
    id: "revenue",
    title: "Rapport financier",
    description: "Analyse mensuelle des revenus en PDF.",
    endpoint: "/exports/revenue/pdf",
    filename: "rapport_revenus",
    format: "pdf",
    icon: FileBarChart,
  },
  {
    id: "audit",
    title: "Audit logs",
    description: "Trace complete des actions administratives.",
    endpoint: "/exports/audit/csv",
    filename: "audit",
    format: "csv",
    icon: Shield,
  },
];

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
          {helper && <p className="mt-1 text-xs text-slate-500">{helper}</p>}
        </div>
        <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-slate-50 text-indigo-600">
          <Icon className="h-5 w-5" />
        </div>
      </CardContent>
    </Card>
  );
}

export default function ReportsPage() {
  const [downloading, setDownloading] = useState<string | null>(null);
  const [downloaded, setDownloaded] = useState<Set<string>>(new Set());
  const [period, setPeriod] = useState("30d");
  const [stats, setStats] = useState<SchoolStats | null>(null);
  const [statsLoading, setStatsLoading] = useState(true);

  const user = useAuthStore((s: any) => s.user);
  const isSchoolUser = ["SCHOOL_ADMIN", "SECRETARY", "READER"].includes(user?.role);
  const isSuperAdmin = user?.role === "SUPER_ADMIN";
  const schoolId = user?.schoolId;

  useEffect(() => {
    if (!isSchoolUser) return;

    const fetchStats = async () => {
      try {
        setStatsLoading(true);
        const response = await api.get(`/dashboard/school/stats?period=${period}`);
        setStats(response.data);
      } catch (error) {
        console.error("Erreur chargement analytics ecole", error);
        toast.error("Impossible de charger les analytics ecole");
      } finally {
        setStatsLoading(false);
      }
    };

    fetchStats();
  }, [isSchoolUser, period]);

  const handleExport = async (
    id: string,
    endpoint: string,
    filename: string,
    format: "csv" | "pdf",
  ) => {
    const key = `${id}-${format}`;
    setDownloading(key);
    try {
      const response = await api.get(endpoint, {
        responseType: "blob",
        params: isSchoolUser && schoolId ? { schoolId } : undefined,
      });

      const blob = new Blob([response.data], {
        type: format === "pdf" ? "application/pdf" : "text/csv;charset=utf-8;",
      });
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.setAttribute(
        "download",
        `${filename}_${new Date().toISOString().split("T")[0]}.${format}`,
      );
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);

      toast.success(`Export ${filename} telecharge`);
      setDownloaded((prev) => new Set(prev).add(key));
    } catch (error) {
      console.error("Export error", error);
      toast.error("Erreur lors de la generation du rapport");
    } finally {
      setDownloading(null);
    }
  };

  const renderExportCards = (items: Array<any>) => (
    <div className="space-y-4">
      {items.map((item) => {
        const format = item.format || "csv";
        const key = `${item.id}-${format}`;
        const isLoading = downloading === key;
        return (
          <Card key={item.id} className="border-slate-200 shadow-sm hover:shadow-md transition-all">
            <CardContent className="flex items-center justify-between gap-4 p-5">
              <div className="flex items-center gap-4 min-w-0">
                <div className="rounded-xl bg-slate-50 p-3 text-indigo-600">
                  <item.icon size={22} />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <h3 className="text-base font-semibold text-slate-800">{item.title}</h3>
                    {downloaded.has(key) && (
                      <Badge variant="outline" className="border-emerald-200 bg-emerald-50 text-[10px] text-emerald-600">
                        <CheckCircle2 size={10} className="mr-1" /> Telecharge
                      </Badge>
                    )}
                  </div>
                  <p className="mt-0.5 truncate text-sm text-slate-500 max-w-md">{item.description}</p>
                </div>
              </div>
              <Button
                variant="outline"
                size="sm"
                className="gap-2 shrink-0"
                onClick={() => handleExport(item.id, item.endpoint, item.filename, format)}
                disabled={isLoading}
              >
                {isLoading ? <Loader2 size={14} className="animate-spin" /> : <Download size={14} />}
                {format.toUpperCase()}
              </Button>
            </CardContent>
          </Card>
        );
      })}
    </div>
  );

  return (
    <div className="max-w-6xl space-y-8">
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-slate-900">Centre de rapports</h1>
          <p className="mt-1 text-slate-500">
            {isSchoolUser
              ? "Vue analytique de votre ecole et exports metier."
              : "Exports et rapports strategiques de la plateforme."}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          {isSchoolUser && (
            <>
              <Button asChild variant="outline">
                <Link href="/dashboard/reports/financial">
                  <FileBarChart className="mr-2 h-4 w-4" />
                  Rapport financier
                </Link>
              </Button>
              <Select value={period} onValueChange={setPeriod}>
                <SelectTrigger className="w-[180px]">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="7d">7 derniers jours</SelectItem>
                  <SelectItem value="30d">30 derniers jours</SelectItem>
                  <SelectItem value="90d">90 derniers jours</SelectItem>
                  <SelectItem value="12m">12 derniers mois</SelectItem>
                </SelectContent>
              </Select>
            </>
          )}
        </div>
      </div>

      <div className="flex items-start gap-3 rounded-xl border border-blue-100 bg-blue-50 p-4">
        <Info size={16} className="mt-0.5 shrink-0 text-blue-500" />
        <div className="text-sm text-blue-700">
          <span className="font-semibold">Rapports :</span> les exports CSV sont produits en UTF-8 avec BOM pour un usage direct dans Excel, Google Sheets et LibreOffice.
        </div>
      </div>

      {isSchoolUser && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
            {statsLoading ? (
              Array.from({ length: 4 }).map((_, index) => <Skeleton key={index} className="h-28 w-full" />)
            ) : (
              <>
                <StatCard
                  title="Eleves actifs"
                  value={`${stats?.kpis.activeStudents.value ?? 0}`}
                  helper={`${stats?.kpis.activeStudents.variation ?? 0}% vs periode precedente`}
                  icon={Users}
                />
                <StatCard
                  title="Nouvelles inscriptions"
                  value={`${stats?.kpis.newEnrollments.value ?? 0}`}
                  helper={`${stats?.kpis.newEnrollments.variation ?? 0}% vs periode precedente`}
                  icon={BookOpen}
                />
                <StatCard
                  title="Revenus encaisses"
                  value={`${(stats?.kpis.revenueCollected.value ?? 0).toLocaleString("fr-FR")} FCFA`}
                  helper={`${stats?.kpis.revenueCollected.variation ?? 0}% vs periode precedente`}
                  icon={Wallet}
                />
                <StatCard
                  title="Reste a encaisser"
                  value={`${(stats?.kpis.balanceToCollect.value ?? 0).toLocaleString("fr-FR")} FCFA`}
                  helper={`${stats?.kpis.subscription?.plan || "Plan"} · ${stats?.kpis.subscription?.status || "N/A"}`}
                  icon={TrendingUp}
                />
              </>
            )}
          </div>

          <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
            <Card className="border-slate-200 shadow-sm">
              <CardHeader className="border-b border-slate-100">
                <CardTitle className="text-base">Revenus mensuels</CardTitle>
              </CardHeader>
              <CardContent className="h-80 p-4">
                {statsLoading ? (
                  <Skeleton className="h-full w-full" />
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={stats?.charts.revenueHistory ?? []}>
                      <defs>
                        <linearGradient id="reportsRevenue" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="#10b981" stopOpacity={0.35} />
                          <stop offset="95%" stopColor="#10b981" stopOpacity={0.05} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid vertical={false} stroke="#e2e8f0" />
                      <XAxis dataKey="month" />
                      <YAxis />
                      <Tooltip formatter={(value: number) => `${value.toLocaleString("fr-FR")} FCFA`} />
                      <Area type="monotone" dataKey="revenue" stroke="#10b981" fill="url(#reportsRevenue)" strokeWidth={2} />
                    </AreaChart>
                  </ResponsiveContainer>
                )}
              </CardContent>
            </Card>

            <Card className="border-slate-200 shadow-sm">
              <CardHeader className="border-b border-slate-100">
                <CardTitle className="text-base">Inscriptions mensuelles</CardTitle>
              </CardHeader>
              <CardContent className="h-80 p-4">
                {statsLoading ? (
                  <Skeleton className="h-full w-full" />
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={stats?.charts.enrollmentHistory ?? []}>
                      <CartesianGrid vertical={false} stroke="#e2e8f0" />
                      <XAxis dataKey="month" />
                      <YAxis />
                      <Tooltip />
                      <Bar dataKey="count" fill="#2563eb" radius={[8, 8, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                )}
              </CardContent>
            </Card>
          </div>

          <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
            <Card className="border-slate-200 shadow-sm">
              <CardHeader className="border-b border-slate-100">
                <CardTitle className="text-base">Repartition par langue</CardTitle>
              </CardHeader>
              <CardContent className="h-80 p-4">
                {statsLoading ? (
                  <Skeleton className="h-full w-full" />
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={stats?.charts.languageDistribution ?? []}>
                      <CartesianGrid vertical={false} stroke="#e2e8f0" />
                      <XAxis dataKey="name" />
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
                <CardTitle className="text-base">Charge par enseignant</CardTitle>
              </CardHeader>
              <CardContent className="h-80 p-4">
                {statsLoading ? (
                  <Skeleton className="h-full w-full" />
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={stats?.charts.teacherDistribution ?? []}>
                      <CartesianGrid vertical={false} stroke="#e2e8f0" />
                      <XAxis dataKey="name" hide />
                      <YAxis />
                      <Tooltip />
                      <Bar dataKey="value" fill="#f59e0b" radius={[8, 8, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                )}
              </CardContent>
            </Card>
          </div>

          <Card className="border-slate-200 shadow-sm">
            <CardHeader className="border-b border-slate-100">
              <CardTitle className="text-base">Sessions actives</CardTitle>
            </CardHeader>
            <CardContent className="p-0">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Session</TableHead>
                    <TableHead>Debut</TableHead>
                    <TableHead>Fin</TableHead>
                    <TableHead>Inscriptions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {statsLoading ? (
                    <TableRow>
                      <TableCell colSpan={4} className="py-10 text-center">
                        <Skeleton className="h-6 w-full" />
                      </TableCell>
                    </TableRow>
                  ) : stats?.activeSessions?.length ? (
                    stats.activeSessions.map((session) => (
                      <TableRow key={session.id}>
                        <TableCell className="font-semibold">{session.name}</TableCell>
                        <TableCell>{session.startDate ? new Date(session.startDate).toLocaleDateString("fr-FR") : "-"}</TableCell>
                        <TableCell>{session.endDate ? new Date(session.endDate).toLocaleDateString("fr-FR") : "-"}</TableCell>
                        <TableCell>{session._count?.enrollments || 0}</TableCell>
                      </TableRow>
                    ))
                  ) : (
                    <TableRow>
                      <TableCell colSpan={4} className="py-10 text-center text-slate-500">
                        Aucune session active.
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </div>
      )}

      <div>
        <h2 className="mb-4 text-xl font-semibold text-slate-900">
          {isSchoolUser ? "Exports metier" : "Exports plateforme"}
        </h2>
        {renderExportCards(isSchoolUser ? SCHOOL_EXPORTS : SUPER_ADMIN_EXPORTS)}
      </div>

      {isSuperAdmin && (
        <Card className="border-dashed border-slate-200 bg-slate-50/50">
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-sm font-semibold text-slate-500">
              <Info size={14} /> Aide
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-1.5 text-xs text-slate-500">
            <p>• Les rapports CSV sont prets pour Excel et Google Sheets.</p>
            <p>• Les rapports PDF necessitent un viewer PDF standard.</p>
            <p>• Les exports generent des instantanes complets au moment du telechargement.</p>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
