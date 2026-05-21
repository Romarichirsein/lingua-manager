"use client";

import { useState, useEffect, useCallback } from "react";
import api from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import {
    Plus, Search, MoreHorizontal, GraduationCap, Eye, Edit2, Trash2,
    Users, ChevronLeft, ChevronRight, Filter, Download, PauseCircle, PlayCircle, ShieldAlert, CreditCard
} from "lucide-react";
import {
    Table, TableBody, TableCell, TableHead, TableHeader, TableRow
} from "@/components/ui/table";
import {
    DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel,
    DropdownMenuSeparator, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
    Dialog, DialogContent, DialogDescription, DialogFooter,
    DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import {
    AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
    AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
    Select, SelectContent, SelectItem, SelectTrigger, SelectValue
} from "@/components/ui/select";
import Link from "next/link";
import { toast } from "sonner";

const AFRICAN_COUNTRIES = [
    "Cameroun", "Sénégal", "Côte d'Ivoire", "Mali", "Burkina Faso", "Niger",
    "Guinée", "Gabon", "Congo", "RD Congo", "Tchad", "Centrafrique",
    "Madagascar", "Rwanda", "Burundi", "Togo", "Bénin", "Ghana", "Nigeria",
    "Afrique du Sud", "Kenya", "Tanzanie", "Éthiopie", "Algérie", "Maroc",
    "Tunisie", "Égypte", "Sénégal", "Mauritanie", "Djibouti",
];

const TIMEZONES = [
    "Africa/Douala", "Africa/Lagos", "Africa/Nairobi", "Africa/Johannesburg",
    "Africa/Cairo", "Africa/Dakar", "Africa/Abidjan", "Africa/Kinshasa",
];

const PLAN_COLORS: Record<string, string> = {
    BASIC: "bg-sky-100 text-sky-700 hover:bg-sky-100",
    PRO: "bg-violet-100 text-violet-700 hover:bg-violet-100",
    PREMIUM: "bg-indigo-100 text-indigo-700 hover:bg-indigo-100",
};

const STATUS_COLORS: Record<string, string> = {
    ACTIVE: "bg-emerald-100 text-emerald-700",
    TRIAL: "bg-amber-100 text-amber-700",
    GRACE_PERIOD: "bg-orange-100 text-orange-700",
    EXPIRED: "bg-red-100 text-red-700",
    SUSPENDED: "bg-slate-200 text-slate-600",
};

const STATUS_LABELS: Record<string, string> = {
    ACTIVE: "Actif", TRIAL: "Essai", GRACE_PERIOD: "Grâce",
    EXPIRED: "Expiré", SUSPENDED: "Suspendu",
};

interface School {
    id: string;
    name: string;
    country: string;
    city: string;
    contactEmail: string;
    phone: string;
    subscriptionStatus: string;
    subscriptionEnd: string;
    daysRemaining?: number | null;
    isDueSoon?: boolean;
    createdAt: string;
    plan: { id: string; name: string; displayName?: string | null; priceMonth?: number | null } | null;
    users: { email: string }[];
    _count: { users: number; students: number };
    lastSuccessfulPayment?: {
        id: string;
        amount: number;
        method: string;
        reference?: string | null;
        createdAt: string;
    } | null;
}

interface FormData {
    name: string; country: string; city: string; address: string; phone: string;
    contactEmail: string; website: string; timezone: string; currency: string;
    adminFirstName: string; adminLastName: string; adminEmail: string;
    planId: string; startTrial: boolean;
}

const emptyForm: FormData = {
    name: "", country: "Cameroun", city: "", address: "", phone: "",
    contactEmail: "", website: "", timezone: "Africa/Douala", currency: "FCFA",
    adminFirstName: "", adminLastName: "", adminEmail: "", planId: "", startTrial: true,
};

const formatRemainingDays = (value?: number | null) => {
    if (value === null || value === undefined) return "Sans echeance";
    if (value < 0) return `Expire depuis ${Math.abs(value)} j`;
    if (value === 0) return "Echeance aujourd'hui";
    return `Expire dans ${value} j`;
};

export default function SchoolsPage() {
    const [mounted, setMounted] = useState(false);
    useEffect(() => { setMounted(true); }, []);

    const [data, setData] = useState<{ schools: School[]; total: number; totalPages: number }>({ schools: [], total: 0, totalPages: 1 });
    const [loading, setLoading] = useState(true);
    const [plans, setPlans] = useState<{ id: string; name: string; displayName?: string | null; priceMonth?: number | null }[]>([]);

    // ... (rest of states) ...
    const [search, setSearch] = useState("");
    const [statusFilter, setStatusFilter] = useState("all");
    const [planFilter, setPlanFilter] = useState("all");
    const [page, setPage] = useState(1);

    const [isCreateOpen, setIsCreateOpen] = useState(false);
    const [isSuspendOpen, setIsSuspendOpen] = useState(false);
    const [isDeleteOpen, setIsDeleteOpen] = useState(false);
    const [isImpersonateOpen, setIsImpersonateOpen] = useState(false);
    const [isSubscriptionActionOpen, setIsSubscriptionActionOpen] = useState(false);
    const [selectedSchool, setSelectedSchool] = useState<School | null>(null);
    const [subscriptionAction, setSubscriptionAction] = useState<"payment" | "change_plan" | "extend" | null>(null);
    const [formData, setFormData] = useState<FormData>(emptyForm);
    const [currentStep, setCurrentStep] = useState(1);
    const [suspendReason, setSuspendReason] = useState("");
    const [impersonateReason, setImpersonateReason] = useState("");
    const [deleteConfirmName, setDeleteConfirmName] = useState("");
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState("");
    const [paymentForm, setPaymentForm] = useState({
        amount: "",
        method: "MANUAL",
        reference: "",
        notes: "",
        billingMonths: "1",
        planId: "",
    });
    const [planActionForm, setPlanActionForm] = useState({
        planId: "",
        effectiveDate: "immediate",
        reason: "",
    });
    const [extendForm, setExtendForm] = useState({
        days: "30",
        reason: "",
    });

    const f = (field: keyof FormData, value: any) => {
        setFormData(prev => ({ ...prev, [field]: value }));
    };

    const fetchSchools = useCallback(async () => {
        try {
            setLoading(true);
            const params = new URLSearchParams({ page: String(page), limit: "20" });
            if (search) params.append("search", search);
            if (statusFilter !== "all") params.append("status", statusFilter);
            if (planFilter !== "all") params.append("planId", planFilter);
            const res = await api.get(`/schools?${params}`);
            setData(res.data);
        } catch (e) { console.error(e); } finally { setLoading(false); }
    }, [search, statusFilter, planFilter, page]);

    useEffect(() => { if (mounted) fetchSchools(); }, [fetchSchools, mounted]);
    useEffect(() => {
        if (mounted) {
            api.get("/plans").then(r => setPlans(r.data?.plans || r.data || [])).catch(() => { });
        }
    }, [mounted]);

    if (!mounted) return null;

    const handleCreate = async () => {
        if (!formData.planId) {
            setError("Veuillez sélectionner un plan de démarrage.");
            return;
        }
        setError("");
        setSaving(true);
        try {
            await api.post("/schools", formData);
            setIsCreateOpen(false);
            setFormData(emptyForm);
            fetchSchools();
            toast.success("École créée avec succès !");
        } catch (e: any) {
            setError(e?.response?.data?.message || "Erreur lors de la création");
        } finally {
            setSaving(false);
        }
    };


    const handleSuspend = async () => {
        if (!selectedSchool || !suspendReason.trim()) return;
        setSaving(true);
        try {
            await api.patch(`/schools/${selectedSchool.id}/suspend`, { reason: suspendReason });
            setIsSuspendOpen(false); setSuspendReason(""); setSelectedSchool(null);
            fetchSchools();
        } catch (e: any) { setError(e?.response?.data?.message || "Erreur"); }
        finally { setSaving(false); }
    };

    const handleActivate = async (school: School) => {
        await api.patch(`/schools/${school.id}/activate`);
        fetchSchools();
    };

    const handleDelete = async () => {
        if (!selectedSchool || deleteConfirmName !== selectedSchool.name) return;
        setSaving(true);
        try {
            await api.delete(`/schools/${selectedSchool.id}`);
            setIsDeleteOpen(false); setDeleteConfirmName(""); setSelectedSchool(null);
            fetchSchools();
        } catch (e: any) { setError(e?.response?.data?.message || "Erreur"); }
        finally { setSaving(false); }
    };

    const handleImpersonate = async () => {
        if (!selectedSchool || !impersonateReason.trim()) return;
        setSaving(true);
        try {
            const res = await api.post(`/schools/${selectedSchool.id}/impersonate`, { reason: impersonateReason });
            const { access_token } = res.data;

            // Save current token to return later
            const currentToken = localStorage.getItem("auth_token");
            if (currentToken) {
                localStorage.setItem("original_admin_token", currentToken);
            }

            // Set new token and reload
            localStorage.setItem("auth_token", access_token);
            localStorage.setItem("impersonated_school_id", selectedSchool.id);
            toast.success("Mode impersonnalisation activé");
            window.location.href = "/dashboard";
        } catch (e: any) {
            setError(e?.response?.data?.message || "Erreur d'impersonnalisation");
            toast.error(e?.response?.data?.message || "Erreur d'impersonnalisation");
        } finally {
            setSaving(false);
        }
    };

    const openSubscriptionAction = (
        school: School,
        action: "payment" | "change_plan" | "extend",
    ) => {
        setSelectedSchool(school);
        setSubscriptionAction(action);
        setPaymentForm({
            amount: String(school.plan?.priceMonth || ""),
            method: "MANUAL",
            reference: "",
            notes: "",
            billingMonths: "1",
            planId: school.plan?.id || plans[0]?.id || "",
        });
        setPlanActionForm({
            planId: school.plan?.id || plans[0]?.id || "",
            effectiveDate: "immediate",
            reason: "",
        });
        setExtendForm({
            days: "30",
            reason: "",
        });
        setIsSubscriptionActionOpen(true);
    };

    const handleSubscriptionAction = async () => {
        if (!selectedSchool || !subscriptionAction) return;

        setSaving(true);
        setError("");
        try {
            if (subscriptionAction === "payment") {
                const amount = Number(paymentForm.amount || 0);
                const billingMonths = Number(paymentForm.billingMonths || 1);
                if (!amount || amount <= 0) {
                    throw new Error("Montant invalide");
                }

                await api.post(`/subscriptions/school/${selectedSchool.id}/payments`, {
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

            if (subscriptionAction === "change_plan") {
                if (!planActionForm.planId) {
                    throw new Error("Plan obligatoire");
                }
                if (!planActionForm.reason.trim()) {
                    throw new Error("Motif obligatoire");
                }

                await api.post(`/subscriptions/school/${selectedSchool.id}/change-plan`, {
                    planId: planActionForm.planId,
                    effectiveDate: planActionForm.effectiveDate,
                    reason: planActionForm.reason.trim(),
                });
                toast.success("Plan modifie.");
            }

            if (subscriptionAction === "extend") {
                const days = Number(extendForm.days || 0);
                if (!days || days <= 0) {
                    throw new Error("Nombre de jours invalide");
                }
                if (!extendForm.reason.trim()) {
                    throw new Error("Motif obligatoire");
                }

                await api.post(`/subscriptions/school/${selectedSchool.id}/extend`, {
                    days,
                    reason: extendForm.reason.trim(),
                });
                toast.success("Abonnement prolonge.");
            }

            setIsSubscriptionActionOpen(false);
            setSubscriptionAction(null);
            setSelectedSchool(null);
            fetchSchools();
        } catch (e: any) {
            const message = e?.response?.data?.message || e?.message || "Erreur";
            setError(message);
            toast.error(message);
        } finally {
            setSaving(false);
        }
    };

    const handleExport = async (format: "csv" | "excel" = "csv") => {
        try {
            const params = new URLSearchParams();
            if (search) params.append("search", search);
            if (statusFilter !== "all") params.append("status", statusFilter);
            if (planFilter !== "all") params.append("planId", planFilter);
            const endpoint = format === "excel" ? "/exports/schools/excel" : "/exports/schools/csv";
            const extension = format === "excel" ? "xls" : "csv";
            const res = await api.get(`${endpoint}?${params.toString()}`, { responseType: "blob" });
            const url = window.URL.createObjectURL(new Blob([res.data]));
            const link = document.createElement("a");
            link.href = url;
            link.setAttribute("download", `schools_${new Date().toISOString().split("T")[0]}.${extension}`);
            document.body.appendChild(link);
            link.click();
            link.remove();
        } catch (e) { console.error("Export failed", e); }
    };

    return (
        <div className="space-y-6">
            <div className="flex items-center justify-between">
                <div>
                    <h2 className="text-3xl font-bold text-slate-900">Gestion des Écoles</h2>
                    <p className="text-slate-500 mt-1">{data.total} école{data.total !== 1 ? "s" : ""} enregistrée{data.total !== 1 ? "s" : ""}</p>
                </div>
                <div className="flex gap-2">
                    <Button variant="outline" className="gap-2" onClick={() => handleExport("csv")}>
                        <Download size={16} /> Export CSV
                    </Button>
                    <Button variant="outline" className="gap-2" onClick={() => handleExport("excel")}>
                        <Download size={16} /> Export Excel
                    </Button>
                    <Button className="bg-indigo-600 hover:bg-indigo-700 gap-2" onClick={() => { setFormData(emptyForm); setCurrentStep(1); setIsCreateOpen(true); }}>
                        <Plus size={18} /> Créer une école
                    </Button>
                </div>
            </div>

            {/* Filters */}
            <Card className="border-slate-200 shadow-sm">
                <CardContent className="pt-4 pb-4">
                    <div className="flex flex-wrap gap-3 items-center">
                        <div className="relative flex-1 min-w-64">
                            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={16} />
                            <Input className="pl-10" placeholder="Rechercher école, ville, email..." value={search}
                                onChange={e => { setSearch(e.target.value); setPage(1); }} />
                        </div>
                        <Select value={statusFilter} onValueChange={v => { setStatusFilter(v); setPage(1); }}>
                            <SelectTrigger className="w-44">
                                <Filter size={14} className="mr-2 text-slate-400" />
                                <SelectValue placeholder="Statut" />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="all">Tous les statuts</SelectItem>
                                <SelectItem value="ACTIVE">Actif</SelectItem>
                                <SelectItem value="TRIAL">Essai</SelectItem>
                                <SelectItem value="GRACE_PERIOD">Période de grâce</SelectItem>
                                <SelectItem value="EXPIRED">Expiré</SelectItem>
                                <SelectItem value="SUSPENDED">Suspendu</SelectItem>
                            </SelectContent>
                        </Select>
                        <Select value={planFilter} onValueChange={v => { setPlanFilter(v); setPage(1); }}>
                            <SelectTrigger className="w-44">
                                <SelectValue placeholder="Plan" />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="all">Tous les plans</SelectItem>
                                {plans.map(p => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}
                            </SelectContent>
                        </Select>
                    </div>
                </CardContent>
            </Card>

            {/* Table */}
            <Card className="shadow-sm border-slate-200">
                <CardContent className="p-0">
                    <Table>
                        <TableHeader className="bg-slate-50/50">
                            <TableRow className="hover:bg-transparent">
                                <TableHead className="font-medium text-slate-700 py-4 w-64">École</TableHead>
                                <TableHead className="font-medium text-slate-700">Pays / Ville</TableHead>
                                <TableHead className="font-medium text-slate-700">Plan</TableHead>
                                <TableHead className="font-medium text-slate-700">Statut</TableHead>
                                <TableHead className="font-medium text-slate-700">Abonnement</TableHead>
                                <TableHead className="font-medium text-slate-700">Admin</TableHead>
                                <TableHead className="font-medium text-slate-700">Élèves</TableHead>
                                <TableHead className="text-right" />
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {loading ? (
                                <TableRow><TableCell colSpan={8} className="text-center py-12 text-slate-400">Chargement...</TableCell></TableRow>
                            ) : data.schools.length === 0 ? (
                                <TableRow><TableCell colSpan={8} className="text-center py-12 text-slate-400">Aucune école trouvée.</TableCell></TableRow>
                            ) : data.schools.map((school) => (
                                <TableRow key={school.id} className="hover:bg-slate-50/30 transition-colors">
                                    <TableCell className="py-4">
                                        <div className="flex items-center gap-3">
                                            <div className="w-10 h-10 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center font-bold text-lg shadow-sm shrink-0">
                                                {school.name.charAt(0)}
                                            </div>
                                            <div>
                                                <span className="font-semibold text-slate-900 block">{school.name}</span>
                                                <span className="text-xs text-slate-500">Créée le {new Date(school.createdAt).toLocaleDateString("fr-FR")}</span>
                                            </div>
                                        </div>
                                    </TableCell>
                                    <TableCell className="text-sm text-slate-600">
                                        <span className="block font-medium">{school.country || "—"}</span>
                                        <span className="text-xs text-slate-400">{school.city || "—"}</span>
                                    </TableCell>
                                    <TableCell>
                                        {school.plan ? (
                                            <Badge className={`font-medium text-xs ${PLAN_COLORS[school.plan.name] || "bg-slate-100"}`}>
                                                {school.plan.name}
                                            </Badge>
                                        ) : <span className="text-slate-400 text-xs">—</span>}
                                    </TableCell>
                                    <TableCell>
                                        <Badge className={`font-medium text-xs ${STATUS_COLORS[school.subscriptionStatus] || ""}`}>
                                            {STATUS_LABELS[school.subscriptionStatus] || school.subscriptionStatus}
                                        </Badge>
                                    </TableCell>
                                    <TableCell className="text-sm text-slate-600">
                                        <div className="flex flex-col gap-0.5">
                                            <span className={school.daysRemaining !== null && school.daysRemaining !== undefined && school.daysRemaining < 0 ? "text-red-600 font-medium" : ""}>
                                                {school.subscriptionEnd
                                                    ? new Date(school.subscriptionEnd).toLocaleDateString("fr-FR")
                                                    : "—"}
                                            </span>
                                            <span className={`text-xs ${school.daysRemaining !== null && school.daysRemaining !== undefined && school.daysRemaining <= 7 ? "text-amber-600 font-medium" : "text-slate-400"}`}>
                                                {formatRemainingDays(school.daysRemaining)}
                                            </span>
                                            <span className="text-[11px] text-slate-400">
                                                {school.lastSuccessfulPayment
                                                    ? `Dernier paiement ${new Date(school.lastSuccessfulPayment.createdAt).toLocaleDateString("fr-FR")}`
                                                    : "Aucun paiement valide"}
                                            </span>
                                            <div className="mt-1 flex flex-wrap gap-1">
                                                {school.isDueSoon ? (
                                                    <Badge className="bg-amber-50 text-amber-700 hover:bg-amber-50 text-[10px] border border-amber-200">
                                                        Expire bientot
                                                    </Badge>
                                                ) : null}
                                                {!school.lastSuccessfulPayment && school.subscriptionStatus !== "TRIAL" ? (
                                                    <Badge className="bg-rose-50 text-rose-700 hover:bg-rose-50 text-[10px] border border-rose-200">
                                                        Paiement manquant
                                                    </Badge>
                                                ) : null}
                                                {school.subscriptionStatus === "SUSPENDED" ? (
                                                    <Badge className="bg-slate-100 text-slate-700 hover:bg-slate-100 text-[10px] border border-slate-200">
                                                        Ecole suspendue
                                                    </Badge>
                                                ) : null}
                                            </div>
                                        </div>
                                    </TableCell>
                                    <TableCell className="text-xs text-slate-500">
                                        {school.users?.[0]?.email || "—"}
                                    </TableCell>
                                    <TableCell>
                                        <div className="flex items-center gap-1.5 text-slate-600">
                                            <GraduationCap size={14} className="text-slate-400" />
                                            <span className="text-sm font-medium">{school._count.students}</span>
                                        </div>
                                    </TableCell>
                                    <TableCell className="text-right">
                                        <DropdownMenu>
                                            <DropdownMenuTrigger asChild>
                                                <Button variant="ghost" size="icon" className="text-slate-400 hover:text-indigo-600 hover:bg-indigo-50">
                                                    <MoreHorizontal size={18} />
                                                </Button>
                                            </DropdownMenuTrigger>
                                            <DropdownMenuContent align="end" className="w-52">
                                                <DropdownMenuLabel>Actions</DropdownMenuLabel>
                                                <DropdownMenuSeparator />
                                                <DropdownMenuItem asChild>
                                                    <Link href={`/dashboard/schools/${school.id}`} className="flex items-center gap-2 cursor-pointer">
                                                        <Eye size={14} /> Voir les détails
                                                    </Link>
                                                </DropdownMenuItem>
                                                <DropdownMenuItem asChild>
                                                    <Link href={`/dashboard/schools/${school.id}?tab=edit`} className="flex items-center gap-2 cursor-pointer">
                                                        <Edit2 size={14} /> Modifier
                                                    </Link>
                                                </DropdownMenuItem>
                                                <DropdownMenuItem asChild>
                                                    <Link href={`/dashboard/subscriptions/${school.id}`} className="flex items-center gap-2 cursor-pointer">
                                                        <CreditCard size={14} /> Gerer abonnement
                                                    </Link>
                                                </DropdownMenuItem>
                                                <DropdownMenuItem className="flex items-center gap-2 cursor-pointer" onClick={() => openSubscriptionAction(school, "payment")}>
                                                    <CreditCard size={14} /> Paiement manuel
                                                </DropdownMenuItem>
                                                <DropdownMenuItem className="flex items-center gap-2 cursor-pointer" onClick={() => openSubscriptionAction(school, "change_plan")}>
                                                    <Edit2 size={14} /> Changer plan
                                                </DropdownMenuItem>
                                                <DropdownMenuItem className="flex items-center gap-2 cursor-pointer" onClick={() => openSubscriptionAction(school, "extend")}>
                                                    <Plus size={14} /> Prolonger
                                                </DropdownMenuItem>
                                                <DropdownMenuSeparator />
                                                {school.subscriptionStatus === "SUSPENDED" ? (
                                                    <DropdownMenuItem className="flex items-center gap-2 cursor-pointer text-emerald-600" onClick={() => handleActivate(school)}>
                                                        <PlayCircle size={14} /> Réactiver
                                                    </DropdownMenuItem>
                                                ) : (
                                                    <DropdownMenuItem className="flex items-center gap-2 cursor-pointer text-amber-600" onClick={() => { setSelectedSchool(school); setIsSuspendOpen(true); }}>
                                                        <PauseCircle size={14} /> Suspendre
                                                    </DropdownMenuItem>
                                                )}
                                                <DropdownMenuSeparator />
                                                <DropdownMenuItem
                                                    className="flex items-center gap-2 cursor-pointer text-indigo-600"
                                                    disabled={school.subscriptionStatus === 'SUSPENDED'}
                                                    onClick={() => { setSelectedSchool(school); setIsImpersonateOpen(true); }}
                                                >
                                                    <ShieldAlert size={14} /> S'impersonnaliser
                                                </DropdownMenuItem>
                                                <DropdownMenuSeparator />

                                                <DropdownMenuItem className="flex items-center gap-2 text-red-600 focus:text-red-600 focus:bg-red-50 cursor-pointer"
                                                    onClick={() => { setSelectedSchool(school); setIsDeleteOpen(true); }}>
                                                    <Trash2 size={14} /> Supprimer
                                                </DropdownMenuItem>
                                            </DropdownMenuContent>
                                        </DropdownMenu>
                                    </TableCell>
                                </TableRow>
                            ))}
                        </TableBody>
                    </Table>
                </CardContent>
            </Card>

            {/* Pagination */}
            {data.totalPages > 1 && (
                <div className="flex items-center justify-between text-sm text-slate-600">
                    <span>Page {page} sur {data.totalPages} — {data.total} écoles</span>
                    <div className="flex gap-2">
                        <Button variant="outline" size="sm" disabled={page === 1} onClick={() => setPage(p => p - 1)}>
                            <ChevronLeft size={16} /> Précédent
                        </Button>
                        <Button variant="outline" size="sm" disabled={page === data.totalPages} onClick={() => setPage(p => p + 1)}>
                            Suivant <ChevronRight size={16} />
                        </Button>
                    </div>
                </div>
            )}

            {/* Create Modal */}
            <Dialog open={isCreateOpen} onOpenChange={setIsCreateOpen}>
                <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
                    <DialogHeader>
                        <DialogTitle>Créer une nouvelle école</DialogTitle>
                        <DialogDescription>Remplissez tous les champs obligatoires (*)</DialogDescription>
                    </DialogHeader>
                    {error && <div className="bg-red-50 text-red-600 px-4 py-2 rounded text-sm">{error}</div>}

                    {/* Stepper Header */}
                    <div className="flex items-center justify-between mb-6 px-4">
                        {[
                            { num: 1, label: "École", title: "A" },
                            { num: 2, label: "Admin", title: "B" },
                            { num: 3, label: "Offre", title: "C" }
                        ].map((step) => (
                            <div key={step.num} className="flex flex-col items-center gap-2">
                                <div className={`w-10 h-10 rounded-full flex items-center justify-center font-bold text-sm transition-colors ${currentStep >= step.num ? "bg-indigo-600 text-white" : "bg-slate-100 text-slate-400"}`}>
                                    {step.title}
                                </div>
                                <span className={`text-xs font-medium ${currentStep >= step.num ? "text-indigo-900" : "text-slate-400"}`}>{step.label}</span>
                            </div>
                        ))}
                    </div>

                    <div className="space-y-8 py-4">
                        {/* SECTION A: INFORMATIONS ECOLE */}
                        {currentStep === 1 && (
                            <div className="space-y-4 inline-block w-full">
                                <h3 className="font-bold text-slate-800 uppercase text-lg border-b pb-2">Informations de l'établissement</h3>
                                <div className="grid grid-cols-2 gap-4">
                                    <div className="col-span-2 space-y-1.5">
                                        <Label>Nom de l'école *</Label>
                                        <Input placeholder="ex: Lingua Academy" value={formData.name} onChange={e => f("name", e.target.value)} />
                                    </div>
                                    <div className="space-y-1.5">
                                        <Label>Pays *</Label>
                                        <Select value={formData.country} onValueChange={v => f("country", v)}>
                                            <SelectTrigger><SelectValue /></SelectTrigger>
                                            <SelectContent>{AFRICAN_COUNTRIES.map(c => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent>
                                        </Select>
                                    </div>
                                    <div className="space-y-1.5">
                                        <Label>Ville *</Label>
                                        <Input placeholder="Douala" value={formData.city} onChange={e => f("city", e.target.value)} />
                                    </div>
                                    <div className="col-span-2 space-y-1.5">
                                        <Label>Adresse physique</Label>
                                        <Input placeholder="ex: Rue 1.234, Akwa" value={formData.address} onChange={e => f("address", e.target.value)} />
                                    </div>
                                    <div className="space-y-1.5">
                                        <Label>Téléphone *</Label>
                                        <Input placeholder="+237 6XXXXXXXX" value={formData.phone} onChange={e => f("phone", e.target.value)} />
                                    </div>
                                    <div className="space-y-1.5">
                                        <Label>Email de contact *</Label>
                                        <Input placeholder="contact@ecole.cm" value={formData.contactEmail} onChange={e => f("contactEmail", e.target.value)} />
                                    </div>
                                    <div className="col-span-2 space-y-1.5">
                                        <Label>Site Web (optionnel)</Label>
                                        <Input placeholder="https://www.ecole.com" value={formData.website} onChange={e => f("website", e.target.value)} />
                                    </div>
                                    <div className="space-y-1.5">
                                        <Label>Fuseau horaire *</Label>
                                        <Select value={formData.timezone} onValueChange={v => f("timezone", v)}>
                                            <SelectTrigger><SelectValue /></SelectTrigger>
                                            <SelectContent>{TIMEZONES.map(t => <SelectItem key={t} value={t}>{t}</SelectItem>)}</SelectContent>
                                        </Select>
                                    </div>
                                    <div className="space-y-1.5">
                                        <Label>Devise *</Label>
                                        <Select value={formData.currency} onValueChange={v => f("currency", v)}>
                                            <SelectTrigger><SelectValue /></SelectTrigger>
                                            <SelectContent>
                                                <SelectItem value="FCFA">FCFA (uniquement)</SelectItem>
                                            </SelectContent>
                                        </Select>
                                    </div>
                                </div>
                            </div>
                        )}

                        {/* SECTION B: ADMINISTRATEUR SCOLAIRE */}
                        {currentStep === 2 && (
                            <div className="space-y-4 inline-block w-full">
                                <h3 className="font-bold text-slate-800 uppercase border-b pb-2 text-lg">Administrateur Principal</h3>
                                <div className="grid grid-cols-2 gap-4">
                                    <div className="space-y-1.5">
                                        <Label>Prénom *</Label>
                                        <Input placeholder="Jean" value={formData.adminFirstName} onChange={e => f("adminFirstName", e.target.value)} />
                                    </div>
                                    <div className="space-y-1.5">
                                        <Label>Nom *</Label>
                                        <Input placeholder="Dupont" value={formData.adminLastName} onChange={e => f("adminLastName", e.target.value)} />
                                    </div>
                                    <div className="col-span-2 space-y-1.5">
                                        <Label>Email Professionnel *</Label>
                                        <Input type="email" placeholder="admin@ecole.cm" value={formData.adminEmail} onChange={e => f("adminEmail", e.target.value)} />
                                        <p className="text-[10px] text-slate-400 italic">Un email d'invitation sera envoyé automatiquement à cette adresse.</p>
                                    </div>
                                </div>
                            </div>
                        )}

                        {/* SECTION C: OFFRE & VALIDITE */}
                        {currentStep === 3 && (
                            <div className="space-y-4 inline-block w-full">
                                <h3 className="font-bold text-slate-800 uppercase border-b pb-2 text-lg">Choix de l'Offre</h3>
                                <div className="space-y-5">
                                    <div className="grid grid-cols-1 gap-3">
                                        <Label className="text-sm font-semibold text-slate-700">Sélectionner un plan de démarrage *</Label>
                                        <div className="grid grid-cols-1 gap-3">
                                            {plans.map((p: any) => (
                                                <div
                                                    key={p.id}
                                                    onClick={() => f("planId", p.id)}
                                                    className={`p-4 rounded-xl border-2 cursor-pointer transition-all flex justify-between items-center ${formData.planId === p.id
                                                            ? "border-indigo-600 bg-indigo-50/50 shadow-sm"
                                                            : "border-slate-100 bg-slate-50/50 hover:border-slate-200"
                                                        }`}
                                                >
                                                    <div className="flex items-center gap-3">
                                                        <div className={`w-4 h-4 rounded-full border-2 flex items-center justify-center ${formData.planId === p.id ? "border-indigo-600" : "border-slate-300"}`}>
                                                            {formData.planId === p.id && <div className="w-2 h-2 rounded-full bg-indigo-600" />}
                                                        </div>
                                                        <div>
                                                            <p className="font-bold text-slate-900">{p.name}</p>
                                                            <p className="text-xs text-slate-500">{p.price?.toLocaleString('fr-FR')} FCFA / mois</p>
                                                        </div>
                                                    </div>
                                                    {p.isRecommended && (
                                                        <Badge className="bg-amber-100 text-amber-700 border-0 text-[10px]">RECOMMANDÉ</Badge>
                                                    )}
                                                </div>
                                            ))}
                                        </div>
                                    </div>

                                    <div className="pt-4 border-t border-slate-100">
                                        <div className={`flex items-start gap-4 p-4 rounded-xl border-2 transition-all ${formData.startTrial
                                                ? "border-emerald-200 bg-emerald-50/30"
                                                : "border-slate-100 bg-white"
                                            }`}>
                                            <div
                                                className={`w-12 h-6 rounded-full relative cursor-pointer transition-colors shrink-0 mt-1 ${formData.startTrial ? "bg-emerald-500" : "bg-slate-200"}`}
                                                onClick={() => f("startTrial", !formData.startTrial)}
                                            >
                                                <div className={`absolute top-1 w-4 h-4 rounded-full bg-white shadow-sm transition-transform ${formData.startTrial ? "translate-x-7" : "translate-x-1"}`} />
                                            </div>
                                            <div className="flex-1 cursor-pointer" onClick={() => f("startTrial", !formData.startTrial)}>
                                                <span className="block font-bold text-slate-900 text-sm">âœ¨ Activer la période d'essai gratuite</span>
                                                <span className="block text-xs text-slate-500 mt-1 leading-relaxed">
                                                    Accès <span className="font-bold text-emerald-600 uppercase">Premium</span> complet pendant 7 jours.
                                                    L'école pourra découvrir toutes les fonctionnalités sans frais immédiats.
                                                </span>
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        )}

                    </div>

                    <DialogFooter className="flex justify-between w-full sm:justify-between items-center mt-6">
                        <Button variant="ghost" onClick={() => setIsCreateOpen(false)}>Annuler</Button>
                        <div className="flex gap-2">
                            {currentStep > 1 && (
                                <Button variant="outline" onClick={() => setCurrentStep(p => p - 1)}>Précédent</Button>
                            )}
                            {currentStep < 3 ? (
                                <Button className="bg-indigo-600 hover:bg-indigo-700 text-white" onClick={() => setCurrentStep(p => p + 1)}>
                                    Suivant
                                </Button>
                            ) : (
                                <Button className="bg-indigo-600 hover:bg-indigo-700 text-white" onClick={handleCreate} disabled={saving}>
                                    {saving ? "Création..." : "Créer l'école"}
                                </Button>
                            )}
                        </div>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            {/* Suspend Modal */}
            <Dialog open={isSuspendOpen} onOpenChange={setIsSuspendOpen}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>Suspendre l'école</DialogTitle>
                        <DialogDescription>L'accès sera bloqué pour tous les utilisateurs de <strong>{selectedSchool?.name}</strong>.</DialogDescription>
                    </DialogHeader>
                    <div className="space-y-2 py-2">
                        <Label>Motif de suspension (obligatoire)</Label>
                        <textarea className="w-full border rounded p-2 text-sm min-h-24 resize-none focus:outline-none focus:ring-2 focus:ring-indigo-500"
                            placeholder="Expliquez la raison de cette suspension..." value={suspendReason} onChange={e => setSuspendReason(e.target.value)} />
                    </div>
                    <DialogFooter>
                        <Button variant="outline" onClick={() => setIsSuspendOpen(false)}>Annuler</Button>
                        <Button className="bg-amber-600 hover:bg-amber-700" onClick={handleSuspend} disabled={!suspendReason.trim() || saving}>
                            {saving ? "Suspension..." : "Confirmer la suspension"}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            <Dialog
                open={isSubscriptionActionOpen}
                onOpenChange={(open) => {
                    setIsSubscriptionActionOpen(open);
                    if (!open && !saving) {
                        setSubscriptionAction(null);
                        setSelectedSchool(null);
                    }
                }}
            >
                <DialogContent className="max-w-lg">
                    <DialogHeader>
                        <DialogTitle>
                            {subscriptionAction === "payment" && "Enregistrer un paiement abonnement"}
                            {subscriptionAction === "change_plan" && "Changer le plan abonnement"}
                            {subscriptionAction === "extend" && "Prolonger l'abonnement"}
                        </DialogTitle>
                        <DialogDescription>
                            {selectedSchool ? `Ecole cible: ${selectedSchool.name}` : "Selectionne une ecole."}
                        </DialogDescription>
                    </DialogHeader>
                    {error && <div className="bg-red-50 text-red-600 px-4 py-2 rounded text-sm">{error}</div>}

                    {subscriptionAction === "payment" ? (
                        <div className="space-y-4 py-2">
                            <div className="space-y-2">
                                <Label>Plan facture</Label>
                                <Select
                                    value={paymentForm.planId}
                                    onValueChange={(value) => setPaymentForm((prev) => ({ ...prev, planId: value }))}
                                >
                                    <SelectTrigger>
                                        <SelectValue placeholder="Selectionner un plan" />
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
                            <div className="grid grid-cols-2 gap-4">
                                <div className="space-y-2">
                                    <Label>Montant</Label>
                                    <Input
                                        type="number"
                                        value={paymentForm.amount}
                                        onChange={(e) => setPaymentForm((prev) => ({ ...prev, amount: e.target.value }))}
                                    />
                                </div>
                                <div className="space-y-2">
                                    <Label>Mois factures</Label>
                                    <Input
                                        type="number"
                                        min="1"
                                        value={paymentForm.billingMonths}
                                        onChange={(e) => setPaymentForm((prev) => ({ ...prev, billingMonths: e.target.value }))}
                                    />
                                </div>
                            </div>
                            <div className="grid grid-cols-2 gap-4">
                                <div className="space-y-2">
                                    <Label>Methode</Label>
                                    <Select
                                        value={paymentForm.method}
                                        onValueChange={(value) => setPaymentForm((prev) => ({ ...prev, method: value }))}
                                    >
                                        <SelectTrigger>
                                            <SelectValue />
                                        </SelectTrigger>
                                        <SelectContent>
                                            <SelectItem value="MANUAL">Manuel</SelectItem>
                                            <SelectItem value="TRANSFER">Virement</SelectItem>
                                            <SelectItem value="ORANGE_MONEY">Orange Money</SelectItem>
                                            <SelectItem value="MTN_MOMO">MTN MoMo</SelectItem>
                                            <SelectItem value="CASH">Especes</SelectItem>
                                        </SelectContent>
                                    </Select>
                                </div>
                                <div className="space-y-2">
                                    <Label>Reference</Label>
                                    <Input
                                        value={paymentForm.reference}
                                        onChange={(e) => setPaymentForm((prev) => ({ ...prev, reference: e.target.value }))}
                                        placeholder="Facultatif"
                                    />
                                </div>
                            </div>
                            <div className="space-y-2">
                                <Label>Notes</Label>
                                <textarea
                                    className="w-full border rounded p-2 text-sm min-h-24 resize-none focus:outline-none focus:ring-2 focus:ring-indigo-500"
                                    value={paymentForm.notes}
                                    onChange={(e) => setPaymentForm((prev) => ({ ...prev, notes: e.target.value }))}
                                    placeholder="Notes internes"
                                />
                            </div>
                        </div>
                    ) : null}

                    {subscriptionAction === "change_plan" ? (
                        <div className="space-y-4 py-2">
                            <div className="space-y-2">
                                <Label>Nouveau plan</Label>
                                <Select
                                    value={planActionForm.planId}
                                    onValueChange={(value) => setPlanActionForm((prev) => ({ ...prev, planId: value }))}
                                >
                                    <SelectTrigger>
                                        <SelectValue placeholder="Selectionner un plan" />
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
                                <Label>Prise d'effet</Label>
                                <Select
                                    value={planActionForm.effectiveDate}
                                    onValueChange={(value) => setPlanActionForm((prev) => ({ ...prev, effectiveDate: value }))}
                                >
                                    <SelectTrigger>
                                        <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="immediate">Immediat</SelectItem>
                                        <SelectItem value="next">Prochaine echeance</SelectItem>
                                    </SelectContent>
                                </Select>
                            </div>
                            <div className="space-y-2">
                                <Label>Motif</Label>
                                <textarea
                                    className="w-full border rounded p-2 text-sm min-h-24 resize-none focus:outline-none focus:ring-2 focus:ring-indigo-500"
                                    value={planActionForm.reason}
                                    onChange={(e) => setPlanActionForm((prev) => ({ ...prev, reason: e.target.value }))}
                                    placeholder="Expliquez ce changement de plan"
                                />
                            </div>
                        </div>
                    ) : null}

                    {subscriptionAction === "extend" ? (
                        <div className="space-y-4 py-2">
                            <div className="space-y-2">
                                <Label>Nombre de jours</Label>
                                <Input
                                    type="number"
                                    min="1"
                                    value={extendForm.days}
                                    onChange={(e) => setExtendForm((prev) => ({ ...prev, days: e.target.value }))}
                                />
                            </div>
                            <div className="space-y-2">
                                <Label>Motif</Label>
                                <textarea
                                    className="w-full border rounded p-2 text-sm min-h-24 resize-none focus:outline-none focus:ring-2 focus:ring-indigo-500"
                                    value={extendForm.reason}
                                    onChange={(e) => setExtendForm((prev) => ({ ...prev, reason: e.target.value }))}
                                    placeholder="Ex: geste commercial, regularisation, maintenance"
                                />
                            </div>
                        </div>
                    ) : null}

                    <DialogFooter>
                        <Button
                            variant="outline"
                            onClick={() => {
                                if (saving) return;
                                setIsSubscriptionActionOpen(false);
                                setSubscriptionAction(null);
                            }}
                        >
                            Annuler
                        </Button>
                        <Button
                            className="bg-indigo-600 hover:bg-indigo-700"
                            onClick={handleSubscriptionAction}
                            disabled={saving || !selectedSchool || !subscriptionAction}
                        >
                            {saving ? "Traitement..." : "Confirmer"}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            {/* Delete Confirm */}
            <AlertDialog open={isDeleteOpen} onOpenChange={setIsDeleteOpen}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>Supprimer définitivement ?</AlertDialogTitle>
                        <AlertDialogDescription>
                            Cette action est irréversible (suppression logique). Tapez <strong>{selectedSchool?.name}</strong> pour confirmer.
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <Input className="my-2" placeholder="Tapez le nom de l'école..." value={deleteConfirmName}
                        onChange={e => setDeleteConfirmName(e.target.value)} />
                    <AlertDialogFooter>
                        <AlertDialogCancel>Annuler</AlertDialogCancel>
                        <AlertDialogAction className="bg-red-600 hover:bg-red-700"
                            onClick={handleDelete} disabled={deleteConfirmName !== selectedSchool?.name || saving}>
                            Supprimer
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>

            {/* Impersonate Modal */}
            <Dialog open={isImpersonateOpen} onOpenChange={setIsImpersonateOpen}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle className="flex items-center gap-2 text-indigo-600">
                            <ShieldAlert size={20} /> Mode Impersonnalisation
                        </DialogTitle>
                        <DialogDescription>
                            Vous allez vous connecter en tant qu'administrateur de <strong>{selectedSchool?.name}</strong>.
                            Toutes vos actions seront enregistrées comme une session d'assistance.
                        </DialogDescription>
                    </DialogHeader>
                    <div className="space-y-4 py-4">
                        <div className="bg-amber-50 border border-amber-200 p-3 rounded-lg text-sm text-amber-800">
                            <strong>Attention :</strong> Vous aurez un accès complet aux données de cette école.
                            La session expirera automatiquement après 2 heures.
                        </div>
                        <div className="space-y-2">
                            <Label>Raison de l'intervention (obligatoire)</Label>
                            <textarea
                                className="w-full border rounded p-2 text-sm min-h-24 resize-none focus:outline-none focus:ring-2 focus:ring-indigo-500"
                                placeholder="ex: Support technique suite au ticket #123..."
                                value={impersonateReason}
                                onChange={e => setImpersonateReason(e.target.value)}
                            />
                        </div>
                    </div>
                    <DialogFooter>
                        <Button variant="outline" onClick={() => setIsImpersonateOpen(false)}>Annuler</Button>
                        <Button
                            className="bg-indigo-600 hover:bg-indigo-700"
                            onClick={handleImpersonate}
                            disabled={!impersonateReason.trim() || saving}
                        >
                            {saving ? "Chargement..." : "Démarrer la session"}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

        </div >
    );
}
