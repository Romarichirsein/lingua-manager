"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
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
  ArrowLeft,
  CreditCard,
  Download,
  FileText,
  Loader2,
  TriangleAlert,
  TrendingUp,
  Wallet,
} from "lucide-react";
import { toast } from "sonner";

import api, { getApiErrorMessage } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

type PaymentItem = {
  id: string;
  amount: number;
  date: string;
  method: string;
  purpose: string;
  status: string;
  student?: {
    id: string;
    name: string;
    email?: string | null;
  };
  enrollment?: {
    id: string;
    language?: string | null;
    level?: string | null;
    session?: {
      name?: string | null;
    } | null;
  } | null;
};

type EnrollmentItem = {
  id: string;
  sessionId?: string | null;
  language: string;
  level: string;
  status: string;
  registrationDate: string;
  startDate?: string | null;
  endDate?: string | null;
  price: number;
  totalPaid: number;
  balance: number;
  student?: {
    name: string;
    email?: string | null;
    phone?: string | null;
  };
  session?: {
    name?: string | null;
  } | null;
};

const PERIOD_OPTIONS = [
  { id: "30d", label: "30 jours", days: 30 },
  { id: "90d", label: "90 jours", days: 90 },
  { id: "365d", label: "12 mois", days: 365 },
];

function subtractDays(days: number) {
  const date = new Date();
  date.setHours(0, 0, 0, 0);
  date.setDate(date.getDate() - days);
  return date;
}

function formatMethod(method: string) {
  switch (method) {
    case "CASH":
      return "Especes";
    case "TRANSFER":
      return "Virement";
    case "CARD":
      return "Carte";
    case "ORANGE_MONEY":
      return "Orange Money";
    case "MTN_MOMO":
      return "MTN MoMo";
    default:
      return method;
  }
}

function saveBlob(blob: Blob, filename: string) {
  const url = window.URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.setAttribute("download", filename);
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.URL.revokeObjectURL(url);
}

export default function FinancialReportsPage() {
  const [period, setPeriod] = useState("30d");
  const [payments, setPayments] = useState<PaymentItem[]>([]);
  const [enrollments, setEnrollments] = useState<EnrollmentItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);

  useEffect(() => {
    let cancelled = false;

    const load = async () => {
      try {
        setLoading(true);
        const [paymentsRes, enrollmentsRes] = await Promise.all([
          api.get("/payments"),
          api.get("/enrollments"),
        ]);

        if (cancelled) {
          return;
        }

        setPayments(Array.isArray(paymentsRes.data) ? paymentsRes.data : []);
        setEnrollments(Array.isArray(enrollmentsRes.data) ? enrollmentsRes.data : []);
      } catch (error) {
        if (!cancelled) {
          toast.error(getApiErrorMessage(error, "Impossible de charger le rapport financier."));
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    };

    load();

    return () => {
      cancelled = true;
    };
  }, []);

  const computed = useMemo(() => {
    const selectedPeriod = PERIOD_OPTIONS.find((item) => item.id === period) || PERIOD_OPTIONS[0];
    const periodStart = subtractDays(selectedPeriod.days - 1);
    const now = new Date();
    const thirtyDaysAhead = new Date(now);
    thirtyDaysAhead.setDate(thirtyDaysAhead.getDate() + 30);

    const completedPayments = payments.filter((payment) => payment.status === "COMPLETED");
    const periodPayments = completedPayments.filter((payment) => new Date(payment.date) >= periodStart);
    const activeBalances = enrollments.filter(
      (enrollment) => enrollment.status !== "ANNULE" && enrollment.balance > 0,
    );

    const resolveDueDate = (enrollment: EnrollmentItem) =>
      new Date(enrollment.endDate || enrollment.startDate || enrollment.registrationDate);

    const overdue = activeBalances
      .filter((enrollment) => resolveDueDate(enrollment) < now)
      .sort((a, b) => resolveDueDate(a).getTime() - resolveDueDate(b).getTime());

    const upcoming = activeBalances
      .filter((enrollment) => {
        const dueDate = resolveDueDate(enrollment);
        return dueDate >= now && dueDate <= thirtyDaysAhead;
      })
      .sort((a, b) => resolveDueDate(a).getTime() - resolveDueDate(b).getTime());

    const totalRevenue = periodPayments.reduce((sum, payment) => sum + payment.amount, 0);
    const pendingAmount = activeBalances.reduce((sum, enrollment) => sum + enrollment.balance, 0);
    const overdueAmount = overdue.reduce((sum, enrollment) => sum + enrollment.balance, 0);
    const upcomingAmount = upcoming.reduce((sum, enrollment) => sum + enrollment.balance, 0);

    const totalPriced = enrollments.reduce((sum, enrollment) => sum + enrollment.price, 0);
    const totalCollected = enrollments.reduce((sum, enrollment) => sum + enrollment.totalPaid, 0);
    const collectionRate = totalPriced > 0 ? Math.round((totalCollected / totalPriced) * 100) : 0;
    const projectedRevenue = Math.round(upcomingAmount * (collectionRate / 100));

    const methodMap = new Map<string, number>();
    for (const payment of periodPayments) {
      methodMap.set(payment.method, (methodMap.get(payment.method) || 0) + payment.amount);
    }

    const languageMap = new Map<string, number>();
    for (const payment of periodPayments) {
      const language = payment.enrollment?.language || "Sans langue";
      languageMap.set(language, (languageMap.get(language) || 0) + payment.amount);
    }

    const dailyMap = new Map<string, number>();
    for (const payment of periodPayments) {
      const key = new Date(payment.date).toLocaleDateString("fr-FR", {
        day: "2-digit",
        month: "2-digit",
      });
      dailyMap.set(key, (dailyMap.get(key) || 0) + payment.amount);
    }

    const monthlyMap = new Map<string, number>();
    for (let index = 5; index >= 0; index -= 1) {
      const monthDate = new Date(now.getFullYear(), now.getMonth() - index, 1);
      const key = monthDate.toLocaleDateString("fr-FR", { month: "short", year: "2-digit" });
      monthlyMap.set(key, 0);
    }
    for (const payment of completedPayments) {
      const paymentDate = new Date(payment.date);
      const key = paymentDate.toLocaleDateString("fr-FR", { month: "short", year: "2-digit" });
      if (monthlyMap.has(key)) {
        monthlyMap.set(key, (monthlyMap.get(key) || 0) + payment.amount);
      }
    }

    return {
      periodLabel: selectedPeriod.label,
      totalRevenue,
      pendingAmount,
      overdueAmount,
      overdueCount: overdue.length,
      upcomingAmount,
      upcomingCount: upcoming.length,
      collectionRate,
      projectedRevenue,
      methodDistribution: [...methodMap.entries()].map(([name, amount]) => ({
        name: formatMethod(name),
        amount,
      })),
      languageRevenue: [...languageMap.entries()]
        .map(([name, amount]) => ({ name, amount }))
        .sort((a, b) => b.amount - a.amount),
      dailyRevenue: [...dailyMap.entries()].map(([day, amount]) => ({ day, amount })),
      monthlyRevenue: [...monthlyMap.entries()].map(([month, amount]) => ({ month, amount })),
      overdueRows: overdue.map((enrollment) => {
        const dueDate = resolveDueDate(enrollment);
        const daysLate = Math.max(
          0,
          Math.floor((now.getTime() - dueDate.getTime()) / (1000 * 60 * 60 * 24)),
        );
        return {
          id: enrollment.id,
          studentName: enrollment.student?.name || "Eleve inconnu",
          language: enrollment.language,
          level: enrollment.level,
          sessionName: enrollment.session?.name || "Session libre",
          balance: enrollment.balance,
          dueDate,
          daysLate,
        };
      }),
    };
  }, [enrollments, payments, period]);

  const exportPayments = async () => {
    try {
      setExporting(true);
      const response = await api.get("/exports/school/payments/csv", {
        responseType: "blob",
      });
      saveBlob(
        new Blob([response.data], { type: "text/csv;charset=utf-8;" }),
        `rapport_financier_paiements_${new Date().toISOString().split("T")[0]}.csv`,
      );
      toast.success("Export des paiements telecharge.");
    } catch (error) {
      toast.error(getApiErrorMessage(error, "Export financier impossible."));
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="max-w-7xl space-y-8">
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div className="space-y-2">
          <Link
            href="/dashboard/reports"
            className="inline-flex items-center gap-2 text-sm text-slate-500 hover:text-slate-900"
          >
            <ArrowLeft className="h-4 w-4" /> Retour aux rapports
          </Link>
          <div>
            <h1 className="text-3xl font-bold tracking-tight text-slate-900">
              Rapport financier
            </h1>
            <p className="mt-1 text-slate-500">
              Revenus encaisses, soldes a recouvrer et suivi des inscriptions en retard.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-3">
          <Button asChild variant="outline">
            <Link href="/dashboard/exports">
              <FileText className="mr-2 h-4 w-4" />
              Centre d'exports
            </Link>
          </Button>
          <Button variant="outline" onClick={exportPayments} disabled={exporting}>
            {exporting ? (
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            ) : (
              <Download className="mr-2 h-4 w-4" />
            )}
            Export paiements CSV
          </Button>
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        {PERIOD_OPTIONS.map((option) => (
          <Button
            key={option.id}
            variant={period === option.id ? "default" : "outline"}
            className={period === option.id ? "bg-indigo-600 hover:bg-indigo-700" : ""}
            onClick={() => setPeriod(option.id)}
          >
            {option.label}
          </Button>
        ))}
        <Badge variant="outline" className="border-blue-100 bg-blue-50 text-blue-700">
          Analyse sur {computed.periodLabel.toLowerCase()}
        </Badge>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
        {loading ? (
          Array.from({ length: 4 }).map((_, index) => <Skeleton key={index} className="h-28 w-full" />)
        ) : (
          <>
            <FinancialMetric
              title="Revenus encaisses"
              value={`${computed.totalRevenue.toLocaleString("fr-FR")} FCFA`}
              helper={`${payments.filter((payment) => payment.status === "COMPLETED").length} paiements valides`}
              icon={Wallet}
            />
            <FinancialMetric
              title="Montant en attente"
              value={`${computed.pendingAmount.toLocaleString("fr-FR")} FCFA`}
              helper={`${enrollments.filter((enrollment) => enrollment.balance > 0).length} inscriptions avec solde`}
              icon={TrendingUp}
            />
            <FinancialMetric
              title="Impayes"
              value={`${computed.overdueAmount.toLocaleString("fr-FR")} FCFA`}
              helper={`${computed.overdueCount} inscription(s) en retard`}
              icon={TriangleAlert}
            />
            <FinancialMetric
              title="Prevision 30 jours"
              value={`${computed.projectedRevenue.toLocaleString("fr-FR")} FCFA`}
              helper={`Taux de recouvrement moyen ${computed.collectionRate}%`}
              icon={CreditCard}
            />
          </>
        )}
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <Card className="border-slate-200 shadow-sm">
          <CardHeader className="border-b border-slate-100">
            <CardTitle className="text-base">Evolution des revenus</CardTitle>
          </CardHeader>
          <CardContent className="h-80 p-4">
            {loading ? (
              <Skeleton className="h-full w-full" />
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={computed.monthlyRevenue}>
                  <defs>
                    <linearGradient id="financialRevenue" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#0f766e" stopOpacity={0.35} />
                      <stop offset="95%" stopColor="#0f766e" stopOpacity={0.05} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid vertical={false} stroke="#e2e8f0" />
                  <XAxis dataKey="month" />
                  <YAxis />
                  <Tooltip formatter={(value: number) => `${value.toLocaleString("fr-FR")} FCFA`} />
                  <Area
                    type="monotone"
                    dataKey="amount"
                    stroke="#0f766e"
                    fill="url(#financialRevenue)"
                    strokeWidth={2}
                  />
                </AreaChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>

        <Card className="border-slate-200 shadow-sm">
          <CardHeader className="border-b border-slate-100">
            <CardTitle className="text-base">Repartition par methode</CardTitle>
          </CardHeader>
          <CardContent className="h-80 p-4">
            {loading ? (
              <Skeleton className="h-full w-full" />
            ) : computed.methodDistribution.length === 0 ? (
              <div className="flex h-full items-center justify-center text-sm text-slate-500">
                Aucun paiement disponible sur cette periode.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={computed.methodDistribution}>
                  <CartesianGrid vertical={false} stroke="#e2e8f0" />
                  <XAxis dataKey="name" />
                  <YAxis />
                  <Tooltip formatter={(value: number) => `${value.toLocaleString("fr-FR")} FCFA`} />
                  <Bar dataKey="amount" fill="#2563eb" radius={[8, 8, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[1.6fr_1fr]">
        <Card className="border-slate-200 shadow-sm">
          <CardHeader className="border-b border-slate-100">
            <CardTitle className="text-base">Revenus par langue</CardTitle>
          </CardHeader>
          <CardContent className="h-80 p-4">
            {loading ? (
              <Skeleton className="h-full w-full" />
            ) : computed.languageRevenue.length === 0 ? (
              <div className="flex h-full items-center justify-center text-sm text-slate-500">
                Aucune repartition disponible.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={computed.languageRevenue}>
                  <CartesianGrid vertical={false} stroke="#e2e8f0" />
                  <XAxis dataKey="name" />
                  <YAxis />
                  <Tooltip formatter={(value: number) => `${value.toLocaleString("fr-FR")} FCFA`} />
                  <Bar dataKey="amount" fill="#7c3aed" radius={[8, 8, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>

        <Card className="border-slate-200 shadow-sm">
          <CardHeader className="border-b border-slate-100">
            <CardTitle className="text-base">Previsions</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4 p-6">
            {loading ? (
              <>
                <Skeleton className="h-16 w-full" />
                <Skeleton className="h-16 w-full" />
                <Skeleton className="h-16 w-full" />
              </>
            ) : (
              <>
                <ForecastItem
                  label="Echeances a venir"
                  value={`${computed.upcomingAmount.toLocaleString("fr-FR")} FCFA`}
                  helper={`${computed.upcomingCount} inscription(s) attendue(s) sur 30 jours`}
                />
                <ForecastItem
                  label="Recouvrement moyen"
                  value={`${computed.collectionRate}%`}
                  helper="Base sur le ratio total collecte / total facture"
                />
                <ForecastItem
                  label="Projection"
                  value={`${computed.projectedRevenue.toLocaleString("fr-FR")} FCFA`}
                  helper="Projection simple appliquee aux soldes des 30 prochains jours"
                />
              </>
            )}
          </CardContent>
        </Card>
      </div>

      <Card className="border-slate-200 shadow-sm">
        <CardHeader className="border-b border-slate-100">
          <CardTitle className="text-base">Impayes detailles</CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Eleve</TableHead>
                <TableHead>Formation</TableHead>
                <TableHead>Session</TableHead>
                <TableHead>Echeance</TableHead>
                <TableHead>Retard</TableHead>
                <TableHead className="text-right">Reste</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableRow>
                  <TableCell colSpan={6} className="py-8 text-center">
                    <Skeleton className="h-6 w-full" />
                  </TableCell>
                </TableRow>
              ) : computed.overdueRows.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={6} className="py-10 text-center text-slate-500">
                    Aucun impaye en retard pour le moment.
                  </TableCell>
                </TableRow>
              ) : (
                computed.overdueRows.map((row) => (
                  <TableRow key={row.id}>
                    <TableCell className="font-medium text-slate-900">{row.studentName}</TableCell>
                    <TableCell>{row.language} {row.level}</TableCell>
                    <TableCell>{row.sessionName}</TableCell>
                    <TableCell>{row.dueDate.toLocaleDateString("fr-FR")}</TableCell>
                    <TableCell>{row.daysLate} jour(s)</TableCell>
                    <TableCell className="text-right font-semibold text-red-600">
                      {row.balance.toLocaleString("fr-FR")} FCFA
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}

function FinancialMetric({
  title,
  value,
  helper,
  icon: Icon,
}: {
  title: string;
  value: string;
  helper: string;
  icon: typeof Wallet;
}) {
  return (
    <Card className="border-slate-200 shadow-sm">
      <CardContent className="flex items-center justify-between p-5">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">{title}</p>
          <p className="mt-1 text-2xl font-bold text-slate-900">{value}</p>
          <p className="mt-1 text-xs text-slate-500">{helper}</p>
        </div>
        <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-slate-50 text-indigo-600">
          <Icon className="h-5 w-5" />
        </div>
      </CardContent>
    </Card>
  );
}

function ForecastItem({
  label,
  value,
  helper,
}: {
  label: string;
  value: string;
  helper: string;
}) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
      <p className="text-xs font-bold uppercase tracking-wide text-slate-400">{label}</p>
      <p className="mt-2 text-2xl font-bold text-slate-900">{value}</p>
      <p className="mt-1 text-xs text-slate-500">{helper}</p>
    </div>
  );
}
