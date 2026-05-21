"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import api from "@/lib/api";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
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
import {
  ArrowUpRight,
  Calendar,
  CreditCard,
  Download,
  Filter,
  Search,
  TimerReset,
  TrendingUp,
  Users,
} from "lucide-react";

type Plan = {
  id: string;
  name: string;
};

type SubscriptionItem = {
  id: string;
  name: string;
  city: string | null;
  country: string | null;
  contactEmail: string | null;
  plan: {
    id: string;
    name: string;
    displayName?: string | null;
    priceMonth?: number | null;
    priceYear?: number | null;
  } | null;
  subscriptionStart: string | null;
  subscriptionEnd: string | null;
  subscriptionStatus: string;
  daysRemaining: number | null;
  isDueSoon: boolean;
  isExpired: boolean;
  hasMissingPayment: boolean;
  discountPercentage: number;
  pendingRequest: {
    id: string;
    requestedAt: string;
    amount: number;
  } | null;
  lastSuccessfulPayment: {
    id: string;
    amount: number;
    createdAt: string;
    method: string;
    reference: string | null;
  } | null;
};

type SubscriptionsResponse = {
  items: SubscriptionItem[];
  meta: {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  };
  stats: {
    total: number;
    activeCount: number;
    trialCount: number;
    expiredCount: number;
    suspendedCount: number;
    paymentMissingCount: number;
    dueSoonCount: number;
  };
  financials: {
    mrr: number;
    arr: number;
  };
};

const STATUS_LABELS: Record<string, string> = {
  ACTIVE: "Actif",
  TRIAL: "Essai",
  EXPIRED: "Expire",
  SUSPENDED: "Suspendu",
  GRACE_PERIOD: "Grace",
  DELETED: "Supprime",
};

const formatMoney = (value: number) =>
  `${(value || 0).toLocaleString("fr-FR")} FCFA`;

const getStatusColor = (status: string) => {
  switch (status) {
    case "ACTIVE":
      return "bg-emerald-100 text-emerald-700 border-emerald-200";
    case "TRIAL":
      return "bg-blue-100 text-blue-700 border-blue-200";
    case "EXPIRED":
      return "bg-red-100 text-red-700 border-red-200";
    case "SUSPENDED":
      return "bg-slate-100 text-slate-700 border-slate-200";
    case "GRACE_PERIOD":
      return "bg-amber-100 text-amber-700 border-amber-200";
    default:
      return "bg-slate-100 text-slate-700 border-slate-200";
  }
};

function renderRemainingDays(value: number | null) {
  if (value === null) return "Aucune date";
  if (value < 0) return `Expire depuis ${Math.abs(value)} j`;
  if (value === 0) return "Echeance aujourd'hui";
  return `Dans ${value} j`;
}

export default function SubscriptionsPage() {
  const [data, setData] = useState<SubscriptionsResponse | null>(null);
  const [plans, setPlans] = useState<Plan[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchInput, setSearchInput] = useState("");
  const [appliedSearch, setAppliedSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [planFilter, setPlanFilter] = useState("all");
  const [dueSoonFilter, setDueSoonFilter] = useState("all");
  const [paymentFilter, setPaymentFilter] = useState("all");
  const [sortBy, setSortBy] = useState("endDate");
  const [sortOrder, setSortOrder] = useState<"asc" | "desc">("asc");

  useEffect(() => {
    fetchPlans();
  }, []);

  useEffect(() => {
    fetchData();
  }, [appliedSearch, statusFilter, planFilter, dueSoonFilter, paymentFilter, sortBy, sortOrder]);

  const buildQueryString = useMemo(() => {
    const params = new URLSearchParams();
    params.set("page", "1");
    params.set("limit", "100");
    if (appliedSearch.trim()) params.set("search", appliedSearch.trim());
    if (statusFilter !== "all") params.set("status", statusFilter);
    if (planFilter !== "all") params.set("planId", planFilter);
    if (dueSoonFilter !== "all") params.set("dueSoon", dueSoonFilter);
    if (paymentFilter === "missing") params.set("lastPaymentMissing", "true");
    params.set("sortBy", sortBy);
    params.set("sortOrder", sortOrder);
    return params.toString();
  }, [appliedSearch, dueSoonFilter, paymentFilter, planFilter, sortBy, sortOrder, statusFilter]);

  const fetchPlans = async () => {
    try {
      const res = await api.get("/plans");
      setPlans(res.data.plans || res.data || []);
    } catch (error) {
      console.error("Unable to load plans", error);
    }
  };

  const fetchData = async () => {
    try {
      setLoading(true);
      const response = await api.get(`/subscriptions?${buildQueryString}`);
      setData(response.data);
    } catch (error) {
      console.error("Error fetching subscriptions", error);
      setData(null);
    } finally {
      setLoading(false);
    }
  };

  const downloadBlob = (blob: BlobPart, filename: string) => {
    const url = window.URL.createObjectURL(new Blob([blob]));
    const link = document.createElement("a");
    link.href = url;
    link.setAttribute("download", filename);
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.URL.revokeObjectURL(url);
  };

  const handleExportCSV = async () => {
    try {
      const res = await api.get(`/exports/subscriptions/csv?${buildQueryString}`, {
        responseType: "blob",
      });
      downloadBlob(
        res.data,
        `abonnements_${new Date().toISOString().split("T")[0]}.csv`,
      );
    } catch (error) {
      console.error("Export failed", error);
    }
  };

  const handleExportExcel = async () => {
    try {
      const res = await api.get(`/exports/subscriptions/excel?${buildQueryString}`, {
        responseType: "blob",
      });
      downloadBlob(
        res.data,
        `abonnements_${new Date().toISOString().split("T")[0]}.xls`,
      );
    } catch (error) {
      console.error("Excel export failed", error);
    }
  };

  const handleExportPDF = async () => {
    try {
      const res = await api.get("/exports/revenue/pdf", {
        responseType: "blob",
      });
      downloadBlob(
        res.data,
        `rapport_revenus_${new Date().toISOString().split("T")[0]}.pdf`,
      );
    } catch (error) {
      console.error("PDF export failed", error);
    }
  };

  const items = data?.items || [];
  const stats = data?.stats;
  const financials = data?.financials;

  return (
    <div className="space-y-8">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-slate-900">
            Tableau de bord Abonnements
          </h1>
          <p className="mt-1 text-slate-500">
            Vue super admin des plans, statuts, paiements et echeances.
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" className="gap-2" onClick={handleExportCSV}>
            <Download size={16} /> CSV
          </Button>
          <Button variant="outline" className="gap-2" onClick={handleExportExcel}>
            <Download size={16} /> Excel
          </Button>
          <Button className="gap-2 bg-indigo-600 hover:bg-indigo-700" onClick={handleExportPDF}>
            <Download size={16} /> Rapport PDF
          </Button>
          <Button variant="outline" className="gap-2" onClick={fetchData}>
            <Calendar size={16} /> Actualiser
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-4">
        <Card className="border-slate-200 shadow-sm">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-xs font-bold uppercase tracking-wider text-slate-500">
              MRR
            </CardTitle>
            <TrendingUp className="h-4 w-4 text-indigo-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-black text-slate-900">
              {formatMoney(financials?.mrr || 0)}
            </div>
            <p className="mt-1 text-[10px] text-slate-400">Revenu recurrent mensuel estime</p>
          </CardContent>
        </Card>

        <Card className="border-slate-200 shadow-sm">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-xs font-bold uppercase tracking-wider text-slate-500">
              ARR
            </CardTitle>
            <CreditCard className="h-4 w-4 text-amber-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-black text-slate-900">
              {formatMoney(financials?.arr || 0)}
            </div>
            <p className="mt-1 text-[10px] text-slate-400">Projection annuelle</p>
          </CardContent>
        </Card>

        <Card className="border-slate-200 shadow-sm">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Abonnements actifs
            </CardTitle>
            <Users className="h-4 w-4 text-emerald-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-black text-slate-900">{stats?.activeCount || 0}</div>
            <p className="mt-1 text-[10px] text-slate-400">
              Trials: {stats?.trialCount || 0} | Suspendus: {stats?.suspendedCount || 0}
            </p>
          </CardContent>
        </Card>

        <Card className="border-slate-200 shadow-sm">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Risques abonnements
            </CardTitle>
            <TimerReset className="h-4 w-4 text-rose-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-black text-slate-900">{stats?.dueSoonCount || 0}</div>
            <p className="mt-1 text-[10px] text-slate-400">
              Expires: {stats?.expiredCount || 0} | Sans paiement: {stats?.paymentMissingCount || 0}
            </p>
          </CardContent>
        </Card>
      </div>

      <Card className="overflow-hidden border-slate-200 shadow-md">
        <CardHeader className="border-b bg-white py-4">
          <div className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
            <CardTitle className="text-lg font-bold">
              Etat des abonnements ({data?.meta.total || 0})
            </CardTitle>
            <div className="flex flex-wrap items-center gap-3">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <Input
                  className="h-9 w-[260px] pl-9 text-sm"
                  placeholder="Rechercher une ecole..."
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      setAppliedSearch(searchInput);
                    }
                  }}
                />
              </div>
              <Button variant="outline" className="h-9" onClick={() => setAppliedSearch(searchInput)}>
                Rechercher
              </Button>
              <Select value={statusFilter} onValueChange={setStatusFilter}>
                <SelectTrigger className="h-9 w-[160px] text-sm">
                  <Filter className="mr-2 h-3 w-3" />
                  <SelectValue placeholder="Statut" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Tous les statuts</SelectItem>
                  <SelectItem value="ACTIVE">Actif</SelectItem>
                  <SelectItem value="TRIAL">Essai</SelectItem>
                  <SelectItem value="EXPIRED">Expire</SelectItem>
                  <SelectItem value="SUSPENDED">Suspendu</SelectItem>
                  <SelectItem value="GRACE_PERIOD">Grace</SelectItem>
                </SelectContent>
              </Select>
              <Select value={planFilter} onValueChange={setPlanFilter}>
                <SelectTrigger className="h-9 w-[160px] text-sm">
                  <SelectValue placeholder="Plan" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Tous les plans</SelectItem>
                  {plans.map((plan) => (
                    <SelectItem key={plan.id} value={plan.id}>
                      {plan.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Select value={dueSoonFilter} onValueChange={setDueSoonFilter}>
                <SelectTrigger className="h-9 w-[170px] text-sm">
                  <SelectValue placeholder="Echeance" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Toutes echeances</SelectItem>
                  <SelectItem value="7">Expire &lt; 7 jours</SelectItem>
                  <SelectItem value="14">Expire &lt; 14 jours</SelectItem>
                  <SelectItem value="30">Expire &lt; 30 jours</SelectItem>
                </SelectContent>
              </Select>
              <Select value={paymentFilter} onValueChange={setPaymentFilter}>
                <SelectTrigger className="h-9 w-[170px] text-sm">
                  <SelectValue placeholder="Paiement" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Tous paiements</SelectItem>
                  <SelectItem value="missing">Paiement manquant</SelectItem>
                  <SelectItem value="recorded">Paiement enregistre</SelectItem>
                </SelectContent>
              </Select>
              <Select value={sortBy} onValueChange={setSortBy}>
                <SelectTrigger className="h-9 w-[170px] text-sm">
                  <SelectValue placeholder="Tri" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="endDate">Tri par echeance</SelectItem>
                  <SelectItem value="name">Tri par nom</SelectItem>
                  <SelectItem value="status">Tri par statut</SelectItem>
                  <SelectItem value="lastPaymentAt">Tri dernier paiement</SelectItem>
                </SelectContent>
              </Select>
              <Select value={sortOrder} onValueChange={(value) => setSortOrder(value as "asc" | "desc")}>
                <SelectTrigger className="h-9 w-[140px] text-sm">
                  <SelectValue placeholder="Ordre" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="asc">Ascendant</SelectItem>
                  <SelectItem value="desc">Descendant</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
        </CardHeader>
        <CardContent className="p-0">
          <Table>
            <TableHeader className="bg-slate-50/50">
              <TableRow>
                <TableHead className="w-16 text-center">ID</TableHead>
                <TableHead>Etablissement</TableHead>
                <TableHead>Plan</TableHead>
                <TableHead>Fin</TableHead>
                <TableHead>Statut</TableHead>
                <TableHead>Dernier paiement</TableHead>
                <TableHead className="text-right">Montant</TableHead>
                <TableHead className="w-10"></TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableRow>
                  <TableCell colSpan={8} className="h-48 text-center italic text-slate-400">
                    Chargement des donnees...
                  </TableCell>
                </TableRow>
              ) : items.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={8} className="h-48 text-center italic text-slate-400">
                    Aucun abonnement trouve pour ces criteres.
                  </TableCell>
                </TableRow>
              ) : (
                items
                  .filter((item) => (paymentFilter === "recorded" ? !item.hasMissingPayment : true))
                  .map((item) => (
                    <TableRow key={item.id} className="transition-colors hover:bg-slate-50/50">
                      <TableCell className="text-center">
                        <Badge variant="outline" className="border-slate-100 bg-slate-50 font-mono text-[10px] text-slate-400">
                          #{item.id.substring(0, 4)}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        <Link
                          href={`/dashboard/schools/${item.id}`}
                          className="group flex items-center gap-2 font-bold text-slate-900 hover:text-indigo-600"
                        >
                          {item.name}
                          <ArrowUpRight className="h-3 w-3 opacity-0 transition-opacity group-hover:opacity-100" />
                        </Link>
                        <p className="text-[10px] text-slate-400">
                          {[item.city, item.country].filter(Boolean).join(", ")}
                        </p>
                        <div className="mt-1 flex flex-wrap gap-1">
                          {item.isDueSoon ? (
                            <Badge className="border-amber-100 bg-amber-50 text-[10px] text-amber-700">
                              Expire bientot
                            </Badge>
                          ) : null}
                          {item.hasMissingPayment ? (
                            <Badge className="border-rose-100 bg-rose-50 text-[10px] text-rose-700">
                              Paiement manquant
                            </Badge>
                          ) : null}
                          {item.subscriptionStatus === "SUSPENDED" ? (
                            <Badge className="border-slate-200 bg-slate-100 text-[10px] text-slate-700">
                              Ecole suspendue
                            </Badge>
                          ) : null}
                        </div>
                        {item.pendingRequest ? (
                          <p className="mt-1 text-[10px] font-semibold text-amber-600">
                            Demande en attente
                          </p>
                        ) : null}
                      </TableCell>
                      <TableCell>
                        {item.plan ? (
                          <Badge className="border-indigo-100 bg-indigo-50 font-bold uppercase text-[10px] text-indigo-700">
                            {item.plan.displayName || item.plan.name}
                          </Badge>
                        ) : (
                          <span className="text-xs italic text-slate-300">A definir</span>
                        )}
                      </TableCell>
                      <TableCell className="text-sm">
                        {item.subscriptionEnd ? (
                          <div className="flex flex-col">
                            <span className="font-medium text-slate-700">
                              {new Date(item.subscriptionEnd).toLocaleDateString("fr-FR")}
                            </span>
                            <span
                              className={`text-[10px] ${
                                item.isExpired
                                  ? "font-bold text-red-500"
                                  : item.isDueSoon
                                    ? "font-bold text-amber-600"
                                    : "text-slate-400"
                              }`}
                            >
                              {renderRemainingDays(item.daysRemaining)}
                            </span>
                          </div>
                        ) : (
                          "-"
                        )}
                      </TableCell>
                      <TableCell>
                        <Badge className={`font-black text-[10px] ${getStatusColor(item.subscriptionStatus)}`}>
                          {STATUS_LABELS[item.subscriptionStatus] || item.subscriptionStatus}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-xs text-slate-500">
                        {item.lastSuccessfulPayment ? (
                          <div className="flex flex-col">
                            <span>{formatMoney(item.lastSuccessfulPayment.amount)}</span>
                            <span>
                              {new Date(item.lastSuccessfulPayment.createdAt).toLocaleDateString("fr-FR")}
                            </span>
                            <span className="text-[10px] text-slate-400">
                              {item.lastSuccessfulPayment.reference || item.lastSuccessfulPayment.method}
                            </span>
                          </div>
                        ) : (
                          <span className="font-semibold text-rose-600">Aucun</span>
                        )}
                      </TableCell>
                      <TableCell className="text-right font-black text-slate-900">
                        {item.plan ? formatMoney(item.plan.priceMonth || 0) : "-"}
                      </TableCell>
                      <TableCell>
                        <Link href={`/dashboard/subscriptions/${item.id}`}>
                          <Button variant="ghost" size="icon" className="h-7 w-7 text-slate-400 hover:text-indigo-600">
                            <ArrowUpRight size={14} />
                          </Button>
                        </Link>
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
