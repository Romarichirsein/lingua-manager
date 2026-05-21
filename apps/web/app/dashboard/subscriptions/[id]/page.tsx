"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import api from "@/lib/api";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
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
import {
    ArrowLeft,
    ArrowUpRight,
    CalendarDays,
    CreditCard,
    Download,
    History,
    Mail,
    PlusCircle,
    ShieldCheck,
    ShieldX,
    TimerReset,
} from "lucide-react";
import { toast } from "sonner";

type DetailPayload = {
    school: {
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
        discountPercentage: number;
        lastSuccessfulPayment: {
            id: string;
            amount: number;
            createdAt: string;
            method: string;
            reference: string | null;
        } | null;
    };
    financials: {
        totalValidated: number;
        monthValidated: number;
        totalTransactions: number;
        successfulTransactions: number;
        lastPaymentAt: string | null;
    };
    renewalRequests: Array<{
        id: string;
        status: string;
        requestedAt: string;
        processedAt?: string | null;
        durationMonths: number;
        amount?: number | null;
        notes?: string | null;
        plan: {
            id: string;
            name: string;
        };
    }>;
    transactions: Array<{
        id: string;
        amount: number;
        method: string;
        reference?: string | null;
        status: string;
        createdAt: string;
        plan?: {
            id: string;
            name: string;
        } | null;
        admin?: {
            id: string;
            name: string | null;
            email: string;
        } | null;
    }>;
    timeline: Array<{
        id: string;
        occurredAt: string;
        type: string;
        label: string;
        details: any;
    }>;
};

type PlanOption = {
    id: string;
    name: string;
    displayName?: string | null;
    priceMonth?: number | null;
};

type ActionType =
    | "payment"
    | "change_plan"
    | "extend"
    | "suspend"
    | "reactivate"
    | "reset_trial";

type RenewalDecision = {
    requestId: string;
    mode: "approve" | "reject";
} | null;

const STATUS_LABELS: Record<string, string> = {
    ACTIVE: "Actif",
    TRIAL: "Essai",
    EXPIRED: "Expire",
    SUSPENDED: "Suspendu",
    GRACE_PERIOD: "Grace",
    APPROVED: "Approuve",
    REJECTED: "Rejete",
    PENDING: "En attente",
    SUCCESS: "Succes",
};

const getStatusColor = (status: string) => {
    switch (status) {
        case "ACTIVE":
        case "APPROVED":
        case "SUCCESS":
            return "bg-emerald-100 text-emerald-700 border-emerald-200";
        case "TRIAL":
        case "PENDING":
        case "GRACE_PERIOD":
            return "bg-amber-100 text-amber-700 border-amber-200";
        case "EXPIRED":
        case "REJECTED":
            return "bg-red-100 text-red-700 border-red-200";
        case "SUSPENDED":
            return "bg-slate-100 text-slate-700 border-slate-200";
        default:
            return "bg-slate-100 text-slate-700 border-slate-200";
    }
};

const formatMoney = (value: number) =>
    `${(value || 0).toLocaleString("fr-FR")} FCFA`;

function renderRemainingDays(value: number | null) {
    if (value === null) return "Aucune date";
    if (value < 0) return `Expire depuis ${Math.abs(value)} j`;
    if (value === 0) return "Echeance aujourd'hui";
    return `Dans ${value} j`;
}

export default function SubscriptionDetailPage() {
    const params = useParams<{ id: string }>();
    const id = String(params?.id || "");
    const [data, setData] = useState<DetailPayload | null>(null);
    const [plans, setPlans] = useState<PlanOption[]>([]);
    const [loading, setLoading] = useState(true);
    const [actionType, setActionType] = useState<ActionType | null>(null);
    const [submitting, setSubmitting] = useState(false);
    const [decisionSubmitting, setDecisionSubmitting] = useState(false);
    const [receiptLoadingId, setReceiptLoadingId] = useState<string | null>(null);
    const [paymentForm, setPaymentForm] = useState({
        amount: "",
        method: "MANUAL",
        reference: "",
        notes: "",
        billingMonths: "1",
        planId: "",
    });
    const [planForm, setPlanForm] = useState({
        planId: "",
        effectiveDate: "immediate",
        reason: "",
    });
    const [extendForm, setExtendForm] = useState({
        days: "30",
        reason: "",
    });
    const [statusReason, setStatusReason] = useState("");
    const [renewalDecision, setRenewalDecision] = useState<RenewalDecision>(null);
    const [rejectionNotes, setRejectionNotes] = useState("");

    const loadPage = async () => {
        if (!id) return;
        try {
            setLoading(true);
            const [detailResponse, plansResponse] = await Promise.all([
                api.get(`/subscriptions/school/${id}`),
                api.get("/plans"),
            ]);
            setData(detailResponse.data);
            setPlans(plansResponse.data.plans || plansResponse.data || []);
        } catch (error) {
            console.error("Unable to load subscription details", error);
            setData(null);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        loadPage();
    }, [id]);

    if (loading) {
        return (
            <div className="space-y-6">
                <div className="text-sm text-slate-400">Chargement...</div>
            </div>
        );
    }

    if (!data) {
        return (
            <div className="space-y-4">
                <Link href="/dashboard/subscriptions">
                    <Button variant="outline" className="gap-2">
                        <ArrowLeft size={16} /> Retour
                    </Button>
                </Link>
                <Card>
                    <CardContent className="py-10 text-center text-slate-500">
                        Impossible de charger cette fiche abonnement.
                    </CardContent>
                </Card>
            </div>
        );
    }

    const { school, financials, transactions, renewalRequests, timeline } = data;

    const openAction = (nextAction: ActionType) => {
        setActionType(nextAction);
        setStatusReason("");
        setPaymentForm({
            amount: String(school.plan?.priceMonth || 0),
            method: "MANUAL",
            reference: "",
            notes: "",
            billingMonths: "1",
            planId: school.plan?.id || plans[0]?.id || "",
        });
        setPlanForm({
            planId: school.plan?.id || plans[0]?.id || "",
            effectiveDate: "immediate",
            reason: "",
        });
        setExtendForm({
            days: "30",
            reason: "",
        });
    };

    const closeAction = () => {
        if (submitting) return;
        setActionType(null);
    };

    const handleSubmitAction = async () => {
        if (!actionType) return;

        try {
            setSubmitting(true);

            if (actionType === "payment") {
                const amount = Number(paymentForm.amount || 0);
                const billingMonths = Number(paymentForm.billingMonths || 1);
                if (!amount || amount <= 0) {
                    toast.error("Montant invalide.");
                    return;
                }

                await api.post(`/subscriptions/school/${id}/payments`, {
                    amount,
                    method: paymentForm.method,
                    reference: paymentForm.reference || undefined,
                    notes: paymentForm.notes || undefined,
                    billingMonths,
                    planId: paymentForm.planId || undefined,
                    activateSchool: true,
                });
                toast.success("Paiement abonnement enregistre.");
            }

            if (actionType === "change_plan") {
                if (!planForm.planId) {
                    toast.error("Selectionne un plan.");
                    return;
                }
                if (!planForm.reason.trim()) {
                    toast.error("Motif obligatoire.");
                    return;
                }

                await api.post(`/subscriptions/school/${id}/change-plan`, {
                    planId: planForm.planId,
                    effectiveDate: planForm.effectiveDate,
                    reason: planForm.reason.trim(),
                });
                toast.success("Plan mis a jour.");
            }

            if (actionType === "extend") {
                const days = Number(extendForm.days || 0);
                if (!days || days <= 0) {
                    toast.error("Nombre de jours invalide.");
                    return;
                }
                if (!extendForm.reason.trim()) {
                    toast.error("Motif obligatoire.");
                    return;
                }

                await api.post(`/subscriptions/school/${id}/extend`, {
                    days,
                    reason: extendForm.reason.trim(),
                });
                toast.success("Abonnement prolonge.");
            }

            if (actionType === "suspend" || actionType === "reactivate") {
                const shouldSuspend = actionType === "suspend";
                if (shouldSuspend && statusReason.trim().length < 20) {
                    toast.error("Motif de suspension trop court.");
                    return;
                }

                await api.post(`/subscriptions/school/${id}/suspend`, {
                    suspend: shouldSuspend,
                    reason: statusReason.trim() || "Reactivation manuelle",
                });
                toast.success(
                    shouldSuspend ? "Ecole suspendue." : "Ecole reactivee.",
                );
            }

            if (actionType === "reset_trial") {
                if (!statusReason.trim()) {
                    toast.error("Motif obligatoire.");
                    return;
                }
                await api.post(`/subscriptions/school/${id}/reset-trial`, {
                    reason: statusReason.trim(),
                });
                toast.success("Trial reinitialise.");
            }

            setActionType(null);
            await loadPage();
        } catch (error: any) {
            console.error("Action failed", error);
            toast.error(
                error?.response?.data?.message || "Action abonnement impossible.",
            );
        } finally {
            setSubmitting(false);
        }
    };

    const selectedPlan =
        plans.find((item) => item.id === paymentForm.planId) || school.plan;

    const handleRenewalDecision = async () => {
        if (!renewalDecision) return;

        try {
            setDecisionSubmitting(true);
            if (renewalDecision.mode === "approve") {
                await api.post(
                    `/subscriptions/requests/${renewalDecision.requestId}/approve`,
                );
                toast.success("Demande approuvee.");
            } else {
                await api.post(
                    `/subscriptions/requests/${renewalDecision.requestId}/reject`,
                    {
                        notes: rejectionNotes.trim() || undefined,
                    },
                );
                toast.success("Demande rejetee.");
            }
            setRenewalDecision(null);
            setRejectionNotes("");
            await loadPage();
        } catch (error: any) {
            console.error("Renewal decision failed", error);
            toast.error(
                error?.response?.data?.message ||
                    "Impossible de traiter cette demande.",
            );
        } finally {
            setDecisionSubmitting(false);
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

    const handleDownloadReceipt = async (transactionId: string) => {
        try {
            setReceiptLoadingId(transactionId);
            const response = await api.get(
                `/subscriptions/school/${id}/invoices/${transactionId}/pdf`,
                { responseType: "blob" },
            );
            downloadBlob(
                response.data,
                `subscription-receipt-${transactionId}.pdf`,
            );
        } catch (error: any) {
            console.error("Receipt download failed", error);
            toast.error(
                error?.response?.data?.message || "Impossible de telecharger ce recu.",
            );
        } finally {
            setReceiptLoadingId(null);
        }
    };

    const handleResendReceipt = async (transactionId: string) => {
        try {
            setReceiptLoadingId(transactionId);
            await api.post(
                `/subscriptions/school/${id}/invoices/${transactionId}/resend`,
            );
            toast.success("Le recu a ete renvoye aux admins de l'ecole.");
        } catch (error: any) {
            console.error("Receipt resend failed", error);
            toast.error(
                error?.response?.data?.message || "Impossible de renvoyer ce recu.",
            );
        } finally {
            setReceiptLoadingId(null);
        }
    };

    return (
        <div className="space-y-8">
            <div className="flex items-center justify-between">
                <div className="space-y-1">
                    <Link href="/dashboard/subscriptions">
                        <Button variant="outline" className="mb-3 gap-2">
                            <ArrowLeft size={16} /> Retour abonnements
                        </Button>
                    </Link>
                    <h1 className="text-3xl font-bold tracking-tight text-slate-900">
                        Abonnement - {school.name}
                    </h1>
                    <p className="text-slate-500">
                        {[school.city, school.country].filter(Boolean).join(", ")}
                    </p>
                </div>
                <div className="flex gap-2">
                    <Button
                        className="gap-2 bg-indigo-600 hover:bg-indigo-700"
                        onClick={() => openAction("payment")}
                    >
                        <PlusCircle size={16} /> Enregistrer paiement
                    </Button>
                    <Button
                        variant="outline"
                        className="gap-2"
                        onClick={() => openAction("change_plan")}
                    >
                        Changer plan
                    </Button>
                    <Button
                        variant="outline"
                        className="gap-2"
                        onClick={() => openAction("extend")}
                    >
                        Prolonger
                    </Button>
                    {school.subscriptionStatus === "SUSPENDED" ? (
                        <Button
                            variant="outline"
                            className="gap-2 border-emerald-200 text-emerald-700"
                            onClick={() => openAction("reactivate")}
                        >
                            Reactiver
                        </Button>
                    ) : (
                        <Button
                            variant="outline"
                            className="gap-2 border-red-200 text-red-700"
                            onClick={() => openAction("suspend")}
                        >
                            <ShieldX size={16} /> Suspendre
                        </Button>
                    )}
                    <Button
                        variant="outline"
                        className="gap-2"
                        onClick={() => openAction("reset_trial")}
                    >
                        Reset trial
                    </Button>
                    <Link href={`/dashboard/schools/${school.id}`}>
                        <Button variant="outline" className="gap-2">
                            Voir l'ecole <ArrowUpRight size={16} />
                        </Button>
                    </Link>
                </div>
            </div>

            <div className="grid grid-cols-1 gap-6 md:grid-cols-2 xl:grid-cols-4">
                <Card>
                    <CardHeader className="pb-2">
                        <CardTitle className="text-xs font-bold uppercase tracking-wider text-slate-500">
                            Plan actuel
                        </CardTitle>
                    </CardHeader>
                    <CardContent>
                        <div className="text-2xl font-black text-slate-900">
                            {school.plan?.displayName || school.plan?.name || "Aucun"}
                        </div>
                        <p className="mt-1 text-xs text-slate-400">
                            {school.plan ? formatMoney(school.plan.priceMonth || 0) : "Sans plan"}
                        </p>
                    </CardContent>
                </Card>

                <Card>
                    <CardHeader className="pb-2">
                        <CardTitle className="text-xs font-bold uppercase tracking-wider text-slate-500">
                            Statut
                        </CardTitle>
                    </CardHeader>
                    <CardContent>
                        <Badge className={getStatusColor(school.subscriptionStatus)}>
                            {STATUS_LABELS[school.subscriptionStatus] ||
                                school.subscriptionStatus}
                        </Badge>
                        <p className="mt-2 text-xs text-slate-400">
                            {renderRemainingDays(school.daysRemaining)}
                        </p>
                    </CardContent>
                </Card>

                <Card>
                    <CardHeader className="pb-2">
                        <CardTitle className="text-xs font-bold uppercase tracking-wider text-slate-500">
                            Total valide
                        </CardTitle>
                    </CardHeader>
                    <CardContent>
                        <div className="text-2xl font-black text-slate-900">
                            {formatMoney(financials.totalValidated)}
                        </div>
                        <p className="mt-1 text-xs text-slate-400">
                            Ce mois: {formatMoney(financials.monthValidated)}
                        </p>
                    </CardContent>
                </Card>

                <Card>
                    <CardHeader className="pb-2">
                        <CardTitle className="text-xs font-bold uppercase tracking-wider text-slate-500">
                            Dernier paiement
                        </CardTitle>
                    </CardHeader>
                    <CardContent>
                        <div className="text-2xl font-black text-slate-900">
                            {school.lastSuccessfulPayment
                                ? formatMoney(school.lastSuccessfulPayment.amount)
                                : "Aucun"}
                        </div>
                        <p className="mt-1 text-xs text-slate-400">
                            {financials.lastPaymentAt
                                ? new Date(financials.lastPaymentAt).toLocaleDateString(
                                      "fr-FR",
                                  )
                                : "Pas encore de paiement"}
                        </p>
                    </CardContent>
                </Card>
            </div>

            <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
                <Card>
                    <CardHeader>
                        <CardTitle className="flex items-center gap-2">
                            <CreditCard className="h-5 w-5 text-indigo-600" />
                            Paiements recents
                        </CardTitle>
                    </CardHeader>
                    <CardContent className="p-0">
                        <Table>
                            <TableHeader>
                                <TableRow>
                                    <TableHead>Date</TableHead>
                                    <TableHead>Montant</TableHead>
                                    <TableHead>Methode</TableHead>
                                    <TableHead>Statut</TableHead>
                                    <TableHead className="text-right">Recu</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {transactions.length === 0 ? (
                                    <TableRow>
                                        <TableCell
                                            colSpan={5}
                                            className="py-8 text-center text-slate-500"
                                        >
                                            Aucun paiement recent.
                                        </TableCell>
                                    </TableRow>
                                ) : (
                                    transactions.slice(0, 10).map((item) => (
                                        <TableRow key={item.id}>
                                            <TableCell className="text-sm">
                                                {new Date(item.createdAt).toLocaleString(
                                                    "fr-FR",
                                                )}
                                            </TableCell>
                                            <TableCell className="font-semibold">
                                                {formatMoney(item.amount)}
                                            </TableCell>
                                            <TableCell>{item.method}</TableCell>
                                            <TableCell>
                                                <Badge className={getStatusColor(item.status)}>
                                                    {STATUS_LABELS[item.status] || item.status}
                                                </Badge>
                                            </TableCell>
                                            <TableCell className="text-right">
                                                <div className="flex justify-end gap-2">
                                                    <Button
                                                        type="button"
                                                        size="sm"
                                                        variant="outline"
                                                        className="h-8 gap-1"
                                                        onClick={() => handleDownloadReceipt(item.id)}
                                                        disabled={receiptLoadingId === item.id || item.status !== "SUCCESS"}
                                                    >
                                                        <Download size={14} /> PDF
                                                    </Button>
                                                    <Button
                                                        type="button"
                                                        size="sm"
                                                        variant="outline"
                                                        className="h-8 gap-1"
                                                        onClick={() => handleResendReceipt(item.id)}
                                                        disabled={receiptLoadingId === item.id || item.status !== "SUCCESS"}
                                                    >
                                                        <Mail size={14} /> Renvoyer
                                                    </Button>
                                                </div>
                                            </TableCell>
                                        </TableRow>
                                    ))
                                )}
                            </TableBody>
                        </Table>
                    </CardContent>
                </Card>

                <Card>
                    <CardHeader>
                        <CardTitle className="flex items-center gap-2">
                            <TimerReset className="h-5 w-5 text-amber-600" />
                            Demandes de renouvellement
                        </CardTitle>
                    </CardHeader>
                    <CardContent className="p-0">
                        <Table>
                            <TableHeader>
                                <TableRow>
                                    <TableHead>Date</TableHead>
                                    <TableHead>Plan</TableHead>
                                    <TableHead>Duree</TableHead>
                                    <TableHead>Statut</TableHead>
                                    <TableHead className="text-right">Action</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {renewalRequests.length === 0 ? (
                                    <TableRow>
                                        <TableCell
                                            colSpan={5}
                                            className="py-8 text-center text-slate-500"
                                        >
                                            Aucune demande recente.
                                        </TableCell>
                                    </TableRow>
                                ) : (
                                    renewalRequests.slice(0, 10).map((item) => (
                                        <TableRow key={item.id}>
                                            <TableCell className="text-sm">
                                                {new Date(item.requestedAt).toLocaleDateString(
                                                    "fr-FR",
                                                )}
                                            </TableCell>
                                            <TableCell>{item.plan.name}</TableCell>
                                            <TableCell>{item.durationMonths} mois</TableCell>
                                            <TableCell>
                                                <Badge className={getStatusColor(item.status)}>
                                                    {STATUS_LABELS[item.status] || item.status}
                                                </Badge>
                                            </TableCell>
                                            <TableCell className="text-right">
                                                {item.status === "PENDING" ? (
                                                    <div className="flex justify-end gap-2">
                                                        <Button
                                                            size="sm"
                                                            variant="outline"
                                                            className="border-emerald-200 text-emerald-700"
                                                            onClick={() =>
                                                                setRenewalDecision({
                                                                    requestId: item.id,
                                                                    mode: "approve",
                                                                })
                                                            }
                                                        >
                                                            Approuver
                                                        </Button>
                                                        <Button
                                                            size="sm"
                                                            variant="outline"
                                                            className="border-red-200 text-red-700"
                                                            onClick={() =>
                                                                setRenewalDecision({
                                                                    requestId: item.id,
                                                                    mode: "reject",
                                                                })
                                                            }
                                                        >
                                                            Rejeter
                                                        </Button>
                                                    </div>
                                                ) : (
                                                    <span className="text-xs text-slate-400">
                                                        —
                                                    </span>
                                                )}
                                            </TableCell>
                                        </TableRow>
                                    ))
                                )}
                            </TableBody>
                        </Table>
                    </CardContent>
                </Card>
            </div>

            <Card>
                <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                        <History className="h-5 w-5 text-slate-700" />
                        Timeline abonnement
                    </CardTitle>
                </CardHeader>
                <CardContent className="space-y-3">
                    {timeline.length === 0 ? (
                        <div className="py-6 text-sm text-slate-500">
                            Aucun evenement recent.
                        </div>
                    ) : (
                        timeline.map((item) => (
                            <div
                                key={item.id}
                                className="rounded-xl border border-slate-200 p-4"
                            >
                                <div className="flex flex-col gap-2 md:flex-row md:items-center md:justify-between">
                                    <div className="flex items-center gap-2">
                                        <Badge variant="outline">{item.type}</Badge>
                                        <span className="font-semibold text-slate-900">
                                            {item.label}
                                        </span>
                                    </div>
                                    <div className="flex items-center gap-2 text-xs text-slate-500">
                                        <CalendarDays className="h-3.5 w-3.5" />
                                        {new Date(item.occurredAt).toLocaleString("fr-FR")}
                                    </div>
                                </div>
                                <pre className="mt-3 overflow-x-auto rounded-lg bg-slate-50 p-3 text-xs text-slate-600">
                                    {JSON.stringify(item.details, null, 2)}
                                </pre>
                            </div>
                        ))
                    )}
                </CardContent>
            </Card>

            <Card>
                <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                        <ShieldCheck className="h-5 w-5 text-emerald-600" />
                        Resume
                    </CardTitle>
                </CardHeader>
                <CardContent className="grid grid-cols-1 gap-4 md:grid-cols-3">
                    <div className="rounded-xl bg-slate-50 p-4 text-sm">
                        <div className="text-slate-500">Date debut</div>
                        <div className="font-semibold text-slate-900">
                            {school.subscriptionStart
                                ? new Date(school.subscriptionStart).toLocaleDateString(
                                      "fr-FR",
                                  )
                                : "Non definie"}
                        </div>
                    </div>
                    <div className="rounded-xl bg-slate-50 p-4 text-sm">
                        <div className="text-slate-500">Date fin</div>
                        <div className="font-semibold text-slate-900">
                            {school.subscriptionEnd
                                ? new Date(school.subscriptionEnd).toLocaleDateString(
                                      "fr-FR",
                                  )
                                : "Non definie"}
                        </div>
                    </div>
                    <div className="rounded-xl bg-slate-50 p-4 text-sm">
                        <div className="text-slate-500">Remise active</div>
                        <div className="font-semibold text-slate-900">
                            {school.discountPercentage || 0}%
                        </div>
                    </div>
                </CardContent>
            </Card>

            <Dialog open={Boolean(actionType)} onOpenChange={(open) => !open && closeAction()}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>
                            {actionType === "payment" && "Enregistrer un paiement abonnement"}
                            {actionType === "change_plan" && "Changer de plan"}
                            {actionType === "extend" && "Prolonger l'abonnement"}
                            {actionType === "suspend" && "Suspendre l'ecole"}
                            {actionType === "reactivate" && "Reactiver l'ecole"}
                            {actionType === "reset_trial" && "Reinitialiser le trial"}
                        </DialogTitle>
                        <DialogDescription>
                            Action super admin appliquee a l'ecole {school.name}.
                        </DialogDescription>
                    </DialogHeader>

                    <div className="space-y-4">
                        {actionType === "payment" ? (
                            <>
                                <div className="grid grid-cols-2 gap-4">
                                    <div className="space-y-2">
                                        <Label>Plan facture</Label>
                                        <Select
                                            value={paymentForm.planId}
                                            onValueChange={(value) =>
                                                setPaymentForm((prev) => ({
                                                    ...prev,
                                                    planId: value,
                                                    amount: String(
                                                        plans.find((item) => item.id === value)
                                                            ?.priceMonth || prev.amount,
                                                    ),
                                                }))
                                            }
                                        >
                                            <SelectTrigger>
                                                <SelectValue placeholder="Plan" />
                                            </SelectTrigger>
                                            <SelectContent>
                                                {plans.map((plan) => (
                                                    <SelectItem key={plan.id} value={plan.id}>
                                                        {plan.displayName || plan.name}
                                                    </SelectItem>
                                                ))}
                                            </SelectContent>
                                        </Select>
                                    </div>
                                    <div className="space-y-2">
                                        <Label>Mois couverts</Label>
                                        <Input
                                            type="number"
                                            min="1"
                                            value={paymentForm.billingMonths}
                                            onChange={(e) =>
                                                setPaymentForm((prev) => ({
                                                    ...prev,
                                                    billingMonths: e.target.value,
                                                }))
                                            }
                                        />
                                    </div>
                                </div>
                                <div className="grid grid-cols-2 gap-4">
                                    <div className="space-y-2">
                                        <Label>Montant</Label>
                                        <Input
                                            type="number"
                                            min="0"
                                            value={paymentForm.amount}
                                            onChange={(e) =>
                                                setPaymentForm((prev) => ({
                                                    ...prev,
                                                    amount: e.target.value,
                                                }))
                                            }
                                        />
                                    </div>
                                    <div className="space-y-2">
                                        <Label>Methode</Label>
                                        <Select
                                            value={paymentForm.method}
                                            onValueChange={(value) =>
                                                setPaymentForm((prev) => ({
                                                    ...prev,
                                                    method: value,
                                                }))
                                            }
                                        >
                                            <SelectTrigger>
                                                <SelectValue placeholder="Methode" />
                                            </SelectTrigger>
                                            <SelectContent>
                                                <SelectItem value="MANUAL">Manuel</SelectItem>
                                                <SelectItem value="TRANSFER">Virement</SelectItem>
                                                <SelectItem value="CASH">Especes</SelectItem>
                                                <SelectItem value="ORANGE_MONEY">Orange Money</SelectItem>
                                                <SelectItem value="MTN_MOMO">MTN MoMo</SelectItem>
                                            </SelectContent>
                                        </Select>
                                    </div>
                                </div>
                                <div className="space-y-2">
                                    <Label>Reference</Label>
                                    <Input
                                        value={paymentForm.reference}
                                        onChange={(e) =>
                                            setPaymentForm((prev) => ({
                                                ...prev,
                                                reference: e.target.value,
                                            }))
                                        }
                                    />
                                </div>
                                <div className="space-y-2">
                                    <Label>Notes</Label>
                                    <Textarea
                                        value={paymentForm.notes}
                                        onChange={(e) =>
                                            setPaymentForm((prev) => ({
                                                ...prev,
                                                notes: e.target.value,
                                            }))
                                        }
                                    />
                                </div>
                                <div className="rounded-xl bg-slate-50 p-3 text-sm text-slate-600">
                                    Echeance estimee apres paiement :{" "}
                                    <span className="font-semibold text-slate-900">
                                        {selectedPlan
                                            ? formatMoney(
                                                  (selectedPlan.priceMonth || 0) *
                                                      Number(paymentForm.billingMonths || 1),
                                              )
                                            : "—"}
                                    </span>
                                </div>
                            </>
                        ) : null}

                        {actionType === "change_plan" ? (
                            <>
                                <div className="space-y-2">
                                    <Label>Nouveau plan</Label>
                                    <Select
                                        value={planForm.planId}
                                        onValueChange={(value) =>
                                            setPlanForm((prev) => ({
                                                ...prev,
                                                planId: value,
                                            }))
                                        }
                                    >
                                        <SelectTrigger>
                                            <SelectValue placeholder="Plan" />
                                        </SelectTrigger>
                                        <SelectContent>
                                            {plans.map((plan) => (
                                                <SelectItem key={plan.id} value={plan.id}>
                                                    {plan.displayName || plan.name}
                                                </SelectItem>
                                            ))}
                                        </SelectContent>
                                    </Select>
                                </div>
                                <div className="space-y-2">
                                    <Label>Effet</Label>
                                    <Select
                                        value={planForm.effectiveDate}
                                        onValueChange={(value) =>
                                            setPlanForm((prev) => ({
                                                ...prev,
                                                effectiveDate: value,
                                            }))
                                        }
                                    >
                                        <SelectTrigger>
                                            <SelectValue placeholder="Quand appliquer" />
                                        </SelectTrigger>
                                        <SelectContent>
                                            <SelectItem value="immediate">Immediat</SelectItem>
                                            <SelectItem value="next">A la prochaine echeance</SelectItem>
                                        </SelectContent>
                                    </Select>
                                </div>
                                <div className="space-y-2">
                                    <Label>Motif</Label>
                                    <Textarea
                                        value={planForm.reason}
                                        onChange={(e) =>
                                            setPlanForm((prev) => ({
                                                ...prev,
                                                reason: e.target.value,
                                            }))
                                        }
                                    />
                                </div>
                            </>
                        ) : null}

                        {actionType === "extend" ? (
                            <>
                                <div className="space-y-2">
                                    <Label>Nombre de jours a ajouter</Label>
                                    <Input
                                        type="number"
                                        min="1"
                                        value={extendForm.days}
                                        onChange={(e) =>
                                            setExtendForm((prev) => ({
                                                ...prev,
                                                days: e.target.value,
                                            }))
                                        }
                                    />
                                </div>
                                <div className="space-y-2">
                                    <Label>Motif</Label>
                                    <Textarea
                                        value={extendForm.reason}
                                        onChange={(e) =>
                                            setExtendForm((prev) => ({
                                                ...prev,
                                                reason: e.target.value,
                                            }))
                                        }
                                    />
                                </div>
                            </>
                        ) : null}

                        {actionType === "suspend" ||
                        actionType === "reactivate" ||
                        actionType === "reset_trial" ? (
                            <div className="space-y-2">
                                <Label>Motif</Label>
                                <Textarea
                                    value={statusReason}
                                    onChange={(e) => setStatusReason(e.target.value)}
                                    placeholder={
                                        actionType === "suspend"
                                            ? "Motif de suspension (20 caracteres min)"
                                            : "Motif de l'action"
                                    }
                                />
                            </div>
                        ) : null}
                    </div>

                    <DialogFooter>
                        <Button variant="outline" onClick={closeAction} disabled={submitting}>
                            Annuler
                        </Button>
                        <Button
                            onClick={handleSubmitAction}
                            disabled={submitting}
                            className="bg-indigo-600 hover:bg-indigo-700"
                        >
                            {submitting ? "Traitement..." : "Confirmer"}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            <Dialog
                open={Boolean(renewalDecision)}
                onOpenChange={(open) => {
                    if (!open && !decisionSubmitting) {
                        setRenewalDecision(null);
                        setRejectionNotes("");
                    }
                }}
            >
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>
                            {renewalDecision?.mode === "approve"
                                ? "Approuver la demande"
                                : "Rejeter la demande"}
                        </DialogTitle>
                        <DialogDescription>
                            Traitement de la demande de renouvellement de {school.name}.
                        </DialogDescription>
                    </DialogHeader>

                    {renewalDecision?.mode === "reject" ? (
                        <div className="space-y-2">
                            <Label>Motif du rejet</Label>
                            <Textarea
                                value={rejectionNotes}
                                onChange={(e) => setRejectionNotes(e.target.value)}
                                placeholder="Explique le rejet"
                            />
                        </div>
                    ) : (
                        <div className="rounded-xl bg-slate-50 p-4 text-sm text-slate-600">
                            Cette action mettra a jour le plan et la date de fin de
                            l'abonnement de l'ecole.
                        </div>
                    )}

                    <DialogFooter>
                        <Button
                            variant="outline"
                            onClick={() => {
                                setRenewalDecision(null);
                                setRejectionNotes("");
                            }}
                            disabled={decisionSubmitting}
                        >
                            Annuler
                        </Button>
                        <Button
                            onClick={handleRenewalDecision}
                            disabled={decisionSubmitting}
                            className={
                                renewalDecision?.mode === "reject"
                                    ? "bg-red-600 hover:bg-red-700"
                                    : "bg-emerald-600 hover:bg-emerald-700"
                            }
                        >
                            {decisionSubmitting ? "Traitement..." : "Confirmer"}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </div>
    );
}
