"use client";

import { useEffect, useMemo, useState } from "react";
import { CreditCard, FileText, RefreshCcw, ShieldCheck, Timer, Zap } from "lucide-react";
import { toast } from "sonner";
import api from "@/lib/api";
import { useAuthStore } from "@/hooks/use-auth-store";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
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

type School = {
  id: string;
  name: string;
  subscriptionStatus?: string | null;
  subscriptionEnd?: string | null;
  planId?: string | null;
  plan?: { id: string; name: string } | null;
};
type Plan = {
  id: string;
  name: string;
  displayName?: string | null;
  description?: string | null;
  priceMonth?: number;
  durationDays?: number;
  badgeColor?: string | null;
  isActive?: boolean;
};
type RenewalRequest = {
  id: string;
  planId: string;
  plan: { id: string; name: string };
  durationMonths: number;
  amount?: number | null;
  paymentMethod?: string | null;
  proofUrl?: string | null;
  status: string;
  notes?: string | null;
  requestedAt: string;
  processedAt?: string | null;
};
type Transaction = {
  id: string;
  amount: number;
  currency?: string | null;
  method?: string | null;
  reference?: string | null;
  status: string;
  createdAt: string;
  plan?: { id: string; name: string } | null;
};

const STATUS_LABELS: Record<string, { label: string; variant: "success" | "warning" | "destructive" | "secondary" }> = {
  ACTIVE: { label: "Actif", variant: "success" },
  TRIAL: { label: "Essai", variant: "warning" },
  EXPIRED: { label: "Expire", variant: "destructive" },
  SUSPENDED: { label: "Suspendu", variant: "secondary" },
  GRACE_PERIOD: { label: "Grace", variant: "warning" },
  PENDING: { label: "En attente", variant: "warning" },
  APPROVED: { label: "Approuve", variant: "success" },
  REJECTED: { label: "Rejete", variant: "destructive" },
  SUCCESS: { label: "Succes", variant: "success" },
  FAILED: { label: "Echec", variant: "destructive" },
  CANCELLED: { label: "Annule", variant: "secondary" },
};

export default function SchoolSubscriptionPage() {
  const { user } = useAuthStore();
  const canRequest = user?.role === "SCHOOL_ADMIN";
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [requestOpen, setRequestOpen] = useState(false);
  const [school, setSchool] = useState<School | null>(null);
  const [plans, setPlans] = useState<Plan[]>([]);
  const [requests, setRequests] = useState<RenewalRequest[]>([]);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [requestForm, setRequestForm] = useState({
    planId: "",
    durationMonths: "1",
    paymentMethod: "MANUAL",
    proofUrl: "",
    notes: "",
  });

  const refreshData = async () => {
    try {
      setLoading(true);
      const [schoolRes, plansRes, requestsRes, txRes] = await Promise.all([
        api.get("/schools/my-school"),
        api.get("/plans"),
        api.get("/subscriptions/my-school/requests"),
        api.get("/subscriptions/my-school/transactions"),
      ]);
      setSchool(schoolRes.data);
      setPlans((plansRes.data.plans || plansRes.data || []).filter((item: Plan) => item.isActive !== false));
      setRequests(requestsRes.data || []);
      setTransactions(txRes.data?.items || []);
    } catch (error) {
      console.error("Erreur chargement abonnement", error);
      toast.error("Impossible de charger l'abonnement");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    refreshData();
  }, []);

  const currentPending = useMemo(
    () => requests.find((item) => item.status === "PENDING") || null,
    [requests],
  );

  const submitRequest = async () => {
    if (!requestForm.planId) {
      toast.error("Selectionnez un plan");
      return;
    }
    try {
      setSubmitting(true);
      await api.post("/subscriptions/request", {
        planId: requestForm.planId,
        durationMonths: Number(requestForm.durationMonths || 1),
        paymentMethod: requestForm.paymentMethod,
        proofUrl: requestForm.proofUrl || undefined,
        notes: requestForm.notes || undefined,
      });
      toast.success("Demande d'abonnement envoyee");
      setRequestOpen(false);
      await refreshData();
    } catch (error: any) {
      console.error("Erreur demande abonnement", error);
      toast.error(error?.response?.data?.message || "Demande impossible");
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-8 w-64" />
        <div className="grid gap-6 lg:grid-cols-4">
          <Skeleton className="h-32" />
          <Skeleton className="h-32" />
          <Skeleton className="h-32" />
          <Skeleton className="h-32" />
        </div>
        <Skeleton className="h-96" />
      </div>
    );
  }

  const schoolStatus = STATUS_LABELS[school?.subscriptionStatus || "ACTIVE"] || STATUS_LABELS.ACTIVE;
  const expiry = school?.subscriptionEnd ? new Date(school.subscriptionEnd) : null;
  const daysLeft = expiry ? Math.max(0, Math.ceil((expiry.getTime() - Date.now()) / 86400000)) : null;
  const totalSuccessAmount = transactions
    .filter((item) => item.status === "SUCCESS")
    .reduce((sum, item) => sum + item.amount, 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Abonnement et facturation</h1>
          <p className="text-sm text-slate-500">Suivi du plan actuel, demandes de renouvellement et historique de facturation.</p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" className="gap-2" onClick={refreshData}>
            <RefreshCcw className="h-4 w-4" />
            Actualiser
          </Button>
          <Button
            className="gap-2 bg-indigo-600 hover:bg-indigo-700"
            onClick={() => {
              setRequestForm({
                planId: school?.planId || plans[0]?.id || "",
                durationMonths: "1",
                paymentMethod: "MANUAL",
                proofUrl: "",
                notes: "",
              });
              setRequestOpen(true);
            }}
            disabled={!canRequest || !!currentPending}
          >
            <CreditCard className="h-4 w-4" />
            Nouvelle demande
          </Button>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-4">
        <Card><CardHeader><CardTitle className="text-sm">Plan actuel</CardTitle></CardHeader><CardContent><p className="text-2xl font-bold text-slate-900">{school?.plan?.name || "Aucun"}</p></CardContent></Card>
        <Card><CardHeader><CardTitle className="text-sm">Statut</CardTitle></CardHeader><CardContent><Badge variant={schoolStatus.variant}>{schoolStatus.label}</Badge></CardContent></Card>
        <Card><CardHeader><CardTitle className="text-sm">Expiration</CardTitle></CardHeader><CardContent><p className="text-2xl font-bold text-slate-900">{daysLeft === null ? "-" : `${daysLeft} j`}</p><p className="text-xs text-slate-500">{expiry ? expiry.toLocaleDateString("fr-FR") : "Non definie"}</p></CardContent></Card>
        <Card><CardHeader><CardTitle className="text-sm">Facturation validee</CardTitle></CardHeader><CardContent><p className="text-2xl font-bold text-slate-900">{totalSuccessAmount.toLocaleString("fr-FR")} FCFA</p></CardContent></Card>
      </div>

      {currentPending && (
        <Card className="border-amber-200 bg-amber-50">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-amber-900">
              <Timer className="h-5 w-5" />
              Demande en attente
            </CardTitle>
            <CardDescription className="text-amber-800">
              Une demande est deja en cours de traitement. Aucune nouvelle demande ne peut etre soumise avant decision.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-3 text-sm text-amber-900">
            <span>Plan: {currentPending.plan?.name}</span>
            <span>Duree: {currentPending.durationMonths} mois</span>
            <span>Montant: {(currentPending.amount || 0).toLocaleString("fr-FR")} FCFA</span>
            <span>Le: {new Date(currentPending.requestedAt).toLocaleString("fr-FR")}</span>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Zap className="h-5 w-5 text-indigo-600" />
            Plans disponibles
          </CardTitle>
          <CardDescription>Comparatif rapide des plans actifs de la plateforme.</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4 lg:grid-cols-3">
          {plans.map((plan) => (
            <div key={plan.id} className="rounded-2xl border border-slate-200 p-5">
              <div className="flex items-center justify-between">
                <Badge className="border-0 text-white" style={{ backgroundColor: plan.badgeColor || "#4f46e5" }}>
                  {plan.displayName || plan.name}
                </Badge>
                {school?.planId === plan.id && <Badge variant="success">Actuel</Badge>}
              </div>
              <p className="mt-4 text-2xl font-black text-slate-900">{(plan.priceMonth || 0).toLocaleString("fr-FR")} FCFA</p>
              <p className="text-xs text-slate-500">par mois · {plan.durationDays || 30} jours</p>
              <p className="mt-3 text-sm text-slate-600">{plan.description || "Plan disponible pour votre ecole."}</p>
              <Button
                variant={school?.planId === plan.id ? "outline" : "default"}
                className="mt-4 w-full"
                onClick={() => {
                  setRequestForm((prev) => ({ ...prev, planId: plan.id }));
                  setRequestOpen(true);
                }}
                disabled={!canRequest || !!currentPending}
              >
                {school?.planId === plan.id ? "Renouveler ce plan" : "Demander ce plan"}
              </Button>
            </div>
          ))}
        </CardContent>
      </Card>

      <div className="grid gap-6 xl:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <ShieldCheck className="h-5 w-5 text-indigo-600" />
              Historique des demandes
            </CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Date</TableHead>
                  <TableHead>Plan</TableHead>
                  <TableHead>Montant</TableHead>
                  <TableHead>Statut</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {requests.length ? requests.map((item) => (
                  <TableRow key={item.id}>
                    <TableCell className="text-sm">{new Date(item.requestedAt).toLocaleString("fr-FR")}</TableCell>
                    <TableCell><div className="flex flex-col"><span className="font-semibold">{item.plan?.name}</span><span className="text-xs text-slate-500">{item.durationMonths} mois</span></div></TableCell>
                    <TableCell className="text-sm">{(item.amount || 0).toLocaleString("fr-FR")} FCFA</TableCell>
                    <TableCell><Badge variant={(STATUS_LABELS[item.status] || STATUS_LABELS.PENDING).variant}>{(STATUS_LABELS[item.status] || STATUS_LABELS.PENDING).label}</Badge></TableCell>
                  </TableRow>
                )) : (
                  <TableRow><TableCell colSpan={4} className="py-10 text-center text-slate-500">Aucune demande pour le moment.</TableCell></TableRow>
                )}
              </TableBody>
            </Table>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <FileText className="h-5 w-5 text-indigo-600" />
              Historique facturation
            </CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Date</TableHead>
                  <TableHead>Plan</TableHead>
                  <TableHead>Montant</TableHead>
                  <TableHead>Statut</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {transactions.length ? transactions.map((item) => (
                  <TableRow key={item.id}>
                    <TableCell className="text-sm">{new Date(item.createdAt).toLocaleString("fr-FR")}</TableCell>
                    <TableCell><div className="flex flex-col"><span className="font-semibold">{item.plan?.name || "Plan"}</span><span className="text-xs text-slate-500">{item.method || "MANUAL"} {item.reference ? `· ${item.reference}` : ""}</span></div></TableCell>
                    <TableCell className="text-sm">{item.amount.toLocaleString("fr-FR")} {item.currency || "FCFA"}</TableCell>
                    <TableCell><Badge variant={(STATUS_LABELS[item.status] || STATUS_LABELS.FAILED).variant}>{(STATUS_LABELS[item.status] || STATUS_LABELS.FAILED).label}</Badge></TableCell>
                  </TableRow>
                )) : (
                  <TableRow><TableCell colSpan={4} className="py-10 text-center text-slate-500">Aucune transaction disponible.</TableCell></TableRow>
                )}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      </div>

      <Dialog open={requestOpen} onOpenChange={setRequestOpen}>
        <DialogContent className="sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>Soumettre une demande d'abonnement</DialogTitle>
            <DialogDescription>
              Cette demande sera revue par un super-admin avant activation.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 md:grid-cols-2">
            <div className="space-y-2">
              <Label>Plan demande</Label>
              <Select value={requestForm.planId} onValueChange={(value) => setRequestForm((prev) => ({ ...prev, planId: value }))}>
                <SelectTrigger><SelectValue placeholder="Choisir un plan" /></SelectTrigger>
                <SelectContent>
                  {plans.map((plan) => (
                    <SelectItem key={plan.id} value={plan.id}>{plan.displayName || plan.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Duree</Label>
              <Select value={requestForm.durationMonths} onValueChange={(value) => setRequestForm((prev) => ({ ...prev, durationMonths: value }))}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="1">1 mois</SelectItem>
                  <SelectItem value="3">3 mois</SelectItem>
                  <SelectItem value="6">6 mois</SelectItem>
                  <SelectItem value="12">12 mois</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Methode de paiement</Label>
              <Select value={requestForm.paymentMethod} onValueChange={(value) => setRequestForm((prev) => ({ ...prev, paymentMethod: value }))}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="MANUAL">Paiement manuel</SelectItem>
                  <SelectItem value="MOBILE_MONEY">Mobile Money</SelectItem>
                  <SelectItem value="TRANSFER">Virement</SelectItem>
                  <SelectItem value="CARD">Carte</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Justificatif URL</Label>
              <Input value={requestForm.proofUrl} onChange={(e) => setRequestForm((prev) => ({ ...prev, proofUrl: e.target.value }))} placeholder="https://..." />
            </div>
            <div className="space-y-2 md:col-span-2">
              <Label>Notes</Label>
              <Textarea value={requestForm.notes} onChange={(e) => setRequestForm((prev) => ({ ...prev, notes: e.target.value }))} placeholder="Informations utiles pour le traitement de la demande..." />
            </div>
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setRequestOpen(false)}>Annuler</Button>
            <Button className="bg-indigo-600 hover:bg-indigo-700" onClick={submitRequest} disabled={submitting}>
              {submitting ? "Envoi..." : "Envoyer la demande"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
