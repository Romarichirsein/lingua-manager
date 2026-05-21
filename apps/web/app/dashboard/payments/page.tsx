"use client";

import { useEffect, useMemo, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
    AlertTriangle,
    Calendar,
    CreditCard,
    Download,
    MoreVertical,
    Pencil,
    Plus,
    Search,
    Trash2,
    TrendingUp,
    Users,
    Wallet,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from "@/components/ui/table";
import {
    Dialog,
    DialogContent,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from "@/components/ui/dialog";
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select";
import { Label } from "@/components/ui/label";
import {
    Card,
    CardContent,
    CardHeader,
    CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import api from "@/lib/api";
import { useAuthStore } from "@/hooks/use-auth-store";
import { downloadPdf } from "@/lib/pdf-utils";
import { downloadCsv } from "@/lib/csv-utils";
import { toast } from "sonner";

interface Payment {
    id: string;
    amount: number;
    date: string;
    method: string;
    purpose: string;
    status: string;
    notes: string | null;
    createdAt: string;
    updatedAt: string;
    receiptNumber: string;
    receiptVersion: number;
    editableUntil: string;
    canEdit: boolean;
    canDelete: boolean;
    student: {
        id: string;
        name: string;
        email: string | null;
    };
    enrollment: {
        id: string;
        language: string;
        level: string;
        sessionName: string | null;
        price: number;
        totalPaid: number;
        balance: number;
    } | null;
}

interface Stats {
    totalRevenue: number;
    revenueMonth: number;
    totalStudents: number;
    activeStudents: number;
    pendingPayments: number;
    latestStudents: Array<{
        id: string;
        name: string;
        level: string | null;
        status: string;
        createdAt: string;
    }>;
    revenueHistory: Array<{
        month: string;
        amount: number;
    }>;
}

interface StudentOption {
    id: string;
    name: string;
}

const PAYMENT_METHODS = [
    { value: "CASH", label: "Especes" },
    { value: "ORANGE_MONEY", label: "Orange Money" },
    { value: "MTN_MOMO", label: "MTN MoMo" },
    { value: "TRANSFER", label: "Virement" },
    { value: "CARD", label: "Carte bancaire" },
];

const PAYMENT_STATUS_STYLES: Record<string, string> = {
    COMPLETED: "bg-emerald-100 text-emerald-700",
    PENDING: "bg-amber-100 text-amber-700",
    CANCELLED: "bg-red-100 text-red-700",
    REFUNDED: "bg-sky-100 text-sky-700",
};

export default function PaymentsPage() {
    const { user } = useAuthStore();
    const router = useRouter();
    const pathname = usePathname();
    const searchParams = useSearchParams();
    const [payments, setPayments] = useState<Payment[]>([]);
    const [stats, setStats] = useState<Stats | null>(null);
    const [students, setStudents] = useState<StudentOption[]>([]);
    const [loading, setLoading] = useState(true);
    const [search, setSearch] = useState("");
    const [saving, setSaving] = useState(false);
    const [isCreateOpen, setIsCreateOpen] = useState(false);
    const [isEditOpen, setIsEditOpen] = useState(false);
    const [isDeleteOpen, setIsDeleteOpen] = useState(false);
    const [selectedPayment, setSelectedPayment] = useState<Payment | null>(null);
    const [newPayment, setNewPayment] = useState({
        studentId: "",
        amount: "",
        purpose: "Scolarite",
        method: "CASH",
    });
    const [editForm, setEditForm] = useState({
        amount: "",
        purpose: "",
        method: "CASH",
        date: "",
        notes: "",
        reason: "",
        details: "",
    });
    const [deleteForm, setDeleteForm] = useState({
        reason: "",
        details: "",
        receiptConfirmation: "",
        finalConfirmation: "",
    });

    const canCreatePayment = user?.role === "SCHOOL_ADMIN" || user?.role === "SECRETARY";
    const canManagePayments = user?.role === "SCHOOL_ADMIN";

    useEffect(() => {
        if (!canCreatePayment || searchParams.get("action") !== "create") {
            return;
        }

        setIsCreateOpen(true);
        const nextParams = new URLSearchParams(searchParams.toString());
        nextParams.delete("action");
        router.replace(nextParams.size ? `${pathname}?${nextParams.toString()}` : pathname);
    }, [canCreatePayment, pathname, router, searchParams]);

    const fetchData = async () => {
        try {
            setLoading(true);
            const requests = [api.get("/payments"), api.get("/payments/stats")];
            if (canCreatePayment) {
                requests.push(api.get("/students"));
            }

            const [paymentsRes, statsRes, studentsRes] = await Promise.all(requests);
            setPayments(paymentsRes.data);
            setStats(statsRes.data);
            setStudents(studentsRes?.data || []);
        } catch (error) {
            console.error("Erreur lors de la recuperation des paiements:", error);
            toast.error("Impossible de charger les paiements.");
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchData();
    }, []);

    const filteredPayments = useMemo(() => {
        const term = search.trim().toLowerCase();
        if (!term) {
            return payments;
        }

        return payments.filter((payment) => {
            const haystack = [
                payment.receiptNumber,
                payment.purpose,
                payment.method,
                payment.status,
                payment.student.name,
                payment.student.email || "",
                payment.enrollment?.language || "",
                payment.enrollment?.level || "",
                payment.enrollment?.sessionName || "",
                payment.amount.toString(),
            ]
                .join(" ")
                .toLowerCase();

            return haystack.includes(term);
        });
    }, [payments, search]);

    const formatPaymentMethod = (method: string) => {
        const match = PAYMENT_METHODS.find((item) => item.value === method);
        return match?.label || method;
    };

    const formatStatus = (status: string) => {
        switch (status) {
            case "COMPLETED":
                return "Complete";
            case "PENDING":
                return "En attente";
            case "CANCELLED":
                return "Annule";
            case "REFUNDED":
                return "Rembourse";
            default:
                return status;
        }
    };

    const toInputDate = (value: string) => value ? new Date(value).toISOString().slice(0, 10) : "";

    const handleDownloadReceipt = async (payment: Payment) => {
        try {
            toast.loading("Generation du recu...", { id: "download-receipt" });
            await downloadPdf(`/reports/receipt/${payment.id}`, `${payment.receiptNumber}.pdf`);
            toast.success("Recu telecharge.", { id: "download-receipt" });
        } catch (error) {
            toast.error("Erreur lors du telechargement du recu.", { id: "download-receipt" });
        }
    };

    const handleExportCsv = () => {
        downloadCsv(
            filteredPayments.map((payment) => ({
                receiptNumber: payment.receiptNumber,
                date: payment.date,
                student: payment.student.name,
                email: payment.student.email || "",
                enrollment: payment.enrollment
                    ? `${payment.enrollment.language} ${payment.enrollment.level}${payment.enrollment.sessionName ? ` - ${payment.enrollment.sessionName}` : ""}`
                    : "",
                purpose: payment.purpose,
                method: payment.method,
                status: payment.status,
                amount: payment.amount,
            })),
            "paiements_ecole",
        );
    };
    const handleCreatePayment = async () => {
        if (!newPayment.studentId || !newPayment.amount) {
            toast.error("Renseignez l'etudiant et le montant.");
            return;
        }

        try {
            setSaving(true);
            await api.post("/payments", {
                studentId: newPayment.studentId,
                amount: Number(newPayment.amount),
                purpose: newPayment.purpose,
                method: newPayment.method,
                date: new Date().toISOString(),
                status: "COMPLETED",
            });
            toast.success("Paiement enregistre.");
            setIsCreateOpen(false);
            setNewPayment({
                studentId: "",
                amount: "",
                purpose: "Scolarite",
                method: "CASH",
            });
            await fetchData();
        } catch (error: any) {
            toast.error(error.response?.data?.message || "Erreur lors de l'enregistrement du paiement.");
        } finally {
            setSaving(false);
        }
    };

    const openEditDialog = (payment: Payment) => {
        setSelectedPayment(payment);
        setEditForm({
            amount: String(payment.amount),
            purpose: payment.purpose,
            method: payment.method,
            date: toInputDate(payment.date),
            notes: payment.notes || "",
            reason: "",
            details: "",
        });
        setIsEditOpen(true);
    };

    const handleEditPayment = async () => {
        if (!selectedPayment) {
            return;
        }

        if (!editForm.amount || !editForm.reason.trim()) {
            toast.error("Le montant et la raison sont obligatoires.");
            return;
        }

        try {
            setSaving(true);
            await api.patch(`/payments/${selectedPayment.id}`, {
                amount: Number(editForm.amount),
                purpose: editForm.purpose,
                method: editForm.method,
                date: editForm.date ? new Date(editForm.date).toISOString() : undefined,
                notes: editForm.notes || undefined,
                reason: editForm.reason,
                details: editForm.details || undefined,
            });
            toast.success("Paiement modifie.");
            setIsEditOpen(false);
            setSelectedPayment(null);
            await fetchData();
        } catch (error: any) {
            toast.error(error.response?.data?.message || "Erreur lors de la modification du paiement.");
        } finally {
            setSaving(false);
        }
    };

    const openDeleteDialog = (payment: Payment) => {
        setSelectedPayment(payment);
        setDeleteForm({
            reason: "",
            details: "",
            receiptConfirmation: "",
            finalConfirmation: "",
        });
        setIsDeleteOpen(true);
    };

    const canSubmitDelete = selectedPayment
        && deleteForm.reason.trim().length >= 3
        && deleteForm.details.trim().length >= 50
        && deleteForm.receiptConfirmation.trim() === selectedPayment.receiptNumber
        && deleteForm.finalConfirmation.trim() === "SUPPRIMER DEFINITIVEMENT";

    const handleDeletePayment = async () => {
        if (!selectedPayment || !canSubmitDelete) {
            toast.error("Completez toutes les confirmations avant suppression.");
            return;
        }

        try {
            setSaving(true);
            await api.delete(`/payments/${selectedPayment.id}`, {
                data: {
                    reason: deleteForm.reason,
                    details: deleteForm.details,
                },
            });
            toast.success("Paiement annule.");
            setIsDeleteOpen(false);
            setSelectedPayment(null);
            await fetchData();
        } catch (error: any) {
            toast.error(error.response?.data?.message || "Erreur lors de l'annulation du paiement.");
        } finally {
            setSaving(false);
        }
    };

    return (
        <div className="p-6 space-y-6">
            <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
                <div>
                    <h1 className="text-2xl font-bold text-slate-900">Paiements</h1>
                    <p className="text-sm text-slate-500">
                        Edition et suppression reservees aux admins pendant 24h apres creation.
                    </p>
                </div>
                <div className="flex items-center gap-2">
                    <Button variant="outline" onClick={handleExportCsv}>
                        <Download className="mr-2 h-4 w-4" /> Exporter CSV
                    </Button>
                    {canCreatePayment && (
                        <Button className="bg-indigo-600 hover:bg-indigo-700" onClick={() => setIsCreateOpen(true)}>
                            <Plus className="mr-2 h-4 w-4" /> Nouveau paiement
                        </Button>
                    )}
                </div>
            </div>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                <Card>
                    <CardHeader className="flex flex-row items-center justify-between pb-2">
                        <CardTitle className="text-sm font-medium text-slate-500">Revenu du mois</CardTitle>
                        <TrendingUp className="h-4 w-4 text-emerald-500" />
                    </CardHeader>
                    <CardContent>
                        <div className="text-2xl font-bold text-slate-900">
                            {loading ? <Skeleton className="h-8 w-28" /> : `${stats?.revenueMonth.toLocaleString()} FCFA`}
                        </div>
                        <p className="mt-1 text-xs text-slate-400">Paiements completes sur le mois en cours</p>
                    </CardContent>
                </Card>
                <Card>
                    <CardHeader className="flex flex-row items-center justify-between pb-2">
                        <CardTitle className="text-sm font-medium text-slate-500">Eleves actifs</CardTitle>
                        <Users className="h-4 w-4 text-indigo-500" />
                    </CardHeader>
                    <CardContent>
                        <div className="text-2xl font-bold text-slate-900">
                            {loading ? <Skeleton className="h-8 w-16" /> : stats?.activeStudents}
                        </div>
                        <p className="mt-1 text-xs text-slate-400">Eleves actuellement en activite</p>
                    </CardContent>
                </Card>
                <Card>
                    <CardHeader className="flex flex-row items-center justify-between pb-2">
                        <CardTitle className="text-sm font-medium text-slate-500">Operations</CardTitle>
                        <Wallet className="h-4 w-4 text-amber-500" />
                    </CardHeader>
                    <CardContent>
                        <div className="text-2xl font-bold text-slate-900">
                            {loading ? <Skeleton className="h-8 w-16" /> : payments.length}
                        </div>
                        <p className="mt-1 text-xs text-slate-400">Inclut les paiements annules pour tracabilite</p>
                    </CardContent>
                </Card>
            </div>

            <div className="overflow-hidden rounded-xl border bg-white shadow-sm">
                <div className="flex flex-col gap-3 border-b bg-slate-50/60 p-4 md:flex-row md:items-center md:justify-between">
                    <div className="relative w-full md:w-96">
                        <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                        <Input
                            value={search}
                            onChange={(event) => setSearch(event.target.value)}
                            className="pl-10"
                            placeholder="Rechercher par recu, eleve, session, montant..."
                        />
                    </div>
                    <div className="text-xs text-slate-500">
                        {filteredPayments.length} paiement(s)
                    </div>
                </div>

                <div className="overflow-x-auto">
                    <Table>
                        <TableHeader>
                            <TableRow className="bg-slate-50/40">
                                <TableHead>Date</TableHead>
                                <TableHead>Recu</TableHead>
                                <TableHead>Eleve</TableHead>
                                <TableHead>Inscription</TableHead>
                                <TableHead>Methode</TableHead>
                                <TableHead>Statut</TableHead>
                                <TableHead className="text-right">Montant</TableHead>
                                <TableHead className="w-[64px] text-right">Actions</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {loading ? (
                                Array.from({ length: 5 }).map((_, index) => (
                                    <TableRow key={index}>
                                        <TableCell><Skeleton className="h-6 w-24" /></TableCell>
                                        <TableCell><Skeleton className="h-6 w-36" /></TableCell>
                                        <TableCell><Skeleton className="h-6 w-40" /></TableCell>
                                        <TableCell><Skeleton className="h-6 w-36" /></TableCell>
                                        <TableCell><Skeleton className="h-6 w-24" /></TableCell>
                                        <TableCell><Skeleton className="h-6 w-24" /></TableCell>
                                        <TableCell><Skeleton className="ml-auto h-6 w-24" /></TableCell>
                                        <TableCell><Skeleton className="ml-auto h-8 w-8 rounded-full" /></TableCell>
                                    </TableRow>
                                ))
                            ) : filteredPayments.length === 0 ? (
                                <TableRow>
                                    <TableCell colSpan={8} className="h-48 text-center">
                                        <div className="flex flex-col items-center justify-center gap-3 text-slate-500">
                                            <CreditCard className="h-10 w-10 opacity-20" />
                                            <p>Aucun paiement trouve.</p>
                                        </div>
                                    </TableCell>
                                </TableRow>
                            ) : (
                                filteredPayments.map((payment) => (
                                    <TableRow key={payment.id} className="hover:bg-slate-50/60">
                                        <TableCell className="text-sm text-slate-500">
                                            <div className="flex items-center gap-2">
                                                <Calendar className="h-3.5 w-3.5 opacity-60" />
                                                {new Date(payment.date).toLocaleDateString()}
                                            </div>
                                        </TableCell>
                                        <TableCell>
                                            <div className="flex flex-col">
                                                <span className="font-medium text-slate-900">{payment.receiptNumber}</span>
                                                {payment.receiptVersion > 1 && (
                                                    <span className="text-xs text-slate-500">Revision {payment.receiptVersion - 1}</span>
                                                )}
                                            </div>
                                        </TableCell>
                                        <TableCell>
                                            <div className="flex flex-col">
                                                <span className="font-medium text-slate-900">{payment.student.name}</span>
                                                <span className="text-xs text-slate-500">{payment.student.email || "Pas d'email"}</span>
                                            </div>
                                        </TableCell>
                                        <TableCell>
                                            {payment.enrollment ? (
                                                <div className="flex flex-col text-sm">
                                                    <span className="font-medium text-slate-800">
                                                        {payment.enrollment.language} {payment.enrollment.level}
                                                    </span>
                                                    <span className="text-xs text-slate-500">
                                                        {payment.enrollment.sessionName || "Sans session"}
                                                    </span>
                                                </div>
                                            ) : (
                                                <span className="text-sm text-slate-400">Paiement libre</span>
                                            )}
                                        </TableCell>
                                        <TableCell className="text-sm text-slate-700">
                                            {formatPaymentMethod(payment.method)}
                                        </TableCell>
                                        <TableCell>
                                            <Badge className={PAYMENT_STATUS_STYLES[payment.status] || "bg-slate-100 text-slate-700"}>
                                                {formatStatus(payment.status)}
                                            </Badge>
                                        </TableCell>
                                        <TableCell className="text-right font-semibold text-slate-900">
                                            {payment.amount.toLocaleString()} FCFA
                                        </TableCell>
                                        <TableCell className="text-right">
                                            <div className="flex items-center justify-end gap-1">
                                                <Button
                                                    variant="ghost"
                                                    size="icon"
                                                    className="h-8 w-8 text-indigo-600"
                                                    onClick={() => handleDownloadReceipt(payment)}
                                                    title="Telecharger le recu"
                                                >
                                                    <Download className="h-4 w-4" />
                                                </Button>
                                                {canManagePayments && (
                                                    <DropdownMenu>
                                                        <DropdownMenuTrigger asChild>
                                                            <Button variant="ghost" size="icon" className="h-8 w-8">
                                                                <MoreVertical className="h-4 w-4" />
                                                            </Button>
                                                        </DropdownMenuTrigger>
                                                        <DropdownMenuContent align="end" className="w-56">
                                                            <DropdownMenuItem onClick={() => handleDownloadReceipt(payment)}>
                                                                <Download className="mr-2 h-4 w-4" /> Telecharger le recu
                                                            </DropdownMenuItem>
                                                            <DropdownMenuItem
                                                                onClick={() => openEditDialog(payment)}
                                                                disabled={!payment.canEdit}
                                                            >
                                                                <Pencil className="mr-2 h-4 w-4" /> Modifier le paiement
                                                            </DropdownMenuItem>
                                                            <DropdownMenuItem
                                                                onClick={() => openDeleteDialog(payment)}
                                                                disabled={!payment.canDelete}
                                                                className="text-red-600 focus:text-red-600"
                                                            >
                                                                <Trash2 className="mr-2 h-4 w-4" /> Annuler le paiement
                                                            </DropdownMenuItem>
                                                        </DropdownMenuContent>
                                                    </DropdownMenu>
                                                )}
                                            </div>
                                        </TableCell>
                                    </TableRow>
                                ))
                            )}
                        </TableBody>
                    </Table>
                </div>
            </div>

            <Dialog open={isCreateOpen} onOpenChange={setIsCreateOpen}>
                <DialogContent className="sm:max-w-[420px]">
                    <DialogHeader>
                        <DialogTitle>Enregistrer un paiement</DialogTitle>
                    </DialogHeader>
                    <div className="grid gap-4 py-4">
                        <div className="grid gap-2">
                            <Label>Eleve *</Label>
                            <Select
                                value={newPayment.studentId}
                                onValueChange={(value) => setNewPayment((current) => ({ ...current, studentId: value }))}
                            >
                                <SelectTrigger>
                                    <SelectValue placeholder="Selectionner un eleve" />
                                </SelectTrigger>
                                <SelectContent>
                                    {students.map((student) => (
                                        <SelectItem key={student.id} value={student.id}>{student.name}</SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </div>
                        <div className="grid gap-2">
                            <Label>Montant (FCFA) *</Label>
                            <Input
                                type="number"
                                min="100"
                                value={newPayment.amount}
                                onChange={(event) => setNewPayment((current) => ({ ...current, amount: event.target.value }))}
                            />
                        </div>
                        <div className="grid gap-2">
                            <Label>Motif</Label>
                            <Input
                                value={newPayment.purpose}
                                onChange={(event) => setNewPayment((current) => ({ ...current, purpose: event.target.value }))}
                            />
                        </div>
                        <div className="grid gap-2">
                            <Label>Methode</Label>
                            <Select
                                value={newPayment.method}
                                onValueChange={(value) => setNewPayment((current) => ({ ...current, method: value }))}
                            >
                                <SelectTrigger>
                                    <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                    {PAYMENT_METHODS.map((method) => (
                                        <SelectItem key={method.value} value={method.value}>{method.label}</SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </div>
                    </div>
                    <DialogFooter>
                        <Button variant="outline" onClick={() => setIsCreateOpen(false)}>Annuler</Button>
                        <Button onClick={handleCreatePayment} disabled={saving} className="bg-indigo-600 hover:bg-indigo-700">
                            {saving ? "Enregistrement..." : "Confirmer"}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            <Dialog open={isEditOpen} onOpenChange={setIsEditOpen}>
                <DialogContent className="sm:max-w-[560px]">
                    <DialogHeader>
                        <DialogTitle>Modifier un paiement</DialogTitle>
                    </DialogHeader>
                    {selectedPayment && (
                        <div className="space-y-4 py-4">
                            <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
                                Modification reservee aux admins et uniquement dans les 24h suivant la creation.
                                Echeance actuelle: {new Date(selectedPayment.editableUntil).toLocaleString()}.
                            </div>
                            <div className="grid gap-4 md:grid-cols-2">
                                <div className="grid gap-2">
                                    <Label>Montant *</Label>
                                    <Input
                                        type="number"
                                        min="100"
                                        value={editForm.amount}
                                        onChange={(event) => setEditForm((current) => ({ ...current, amount: event.target.value }))}
                                    />
                                </div>
                                <div className="grid gap-2">
                                    <Label>Methode *</Label>
                                    <Select
                                        value={editForm.method}
                                        onValueChange={(value) => setEditForm((current) => ({ ...current, method: value }))}
                                    >
                                        <SelectTrigger>
                                            <SelectValue />
                                        </SelectTrigger>
                                        <SelectContent>
                                            {PAYMENT_METHODS.map((method) => (
                                                <SelectItem key={method.value} value={method.value}>{method.label}</SelectItem>
                                            ))}
                                        </SelectContent>
                                    </Select>
                                </div>
                                <div className="grid gap-2">
                                    <Label>Date *</Label>
                                    <Input
                                        type="date"
                                        value={editForm.date}
                                        onChange={(event) => setEditForm((current) => ({ ...current, date: event.target.value }))}
                                    />
                                </div>
                                <div className="grid gap-2">
                                    <Label>Motif *</Label>
                                    <Input
                                        value={editForm.purpose}
                                        onChange={(event) => setEditForm((current) => ({ ...current, purpose: event.target.value }))}
                                    />
                                </div>
                            </div>
                            <div className="grid gap-2">
                                <Label>Note</Label>
                                <Textarea
                                    value={editForm.notes}
                                    onChange={(event) => setEditForm((current) => ({ ...current, notes: event.target.value }))}
                                    placeholder="Commentaire optionnel"
                                />
                            </div>
                            <div className="grid gap-2">
                                <Label>Raison de modification *</Label>
                                <Input
                                    value={editForm.reason}
                                    onChange={(event) => setEditForm((current) => ({ ...current, reason: event.target.value }))}
                                    placeholder="Ex: erreur de montant saisi"
                                />
                            </div>
                            <div className="grid gap-2">
                                <Label>Details</Label>
                                <Textarea
                                    value={editForm.details}
                                    onChange={(event) => setEditForm((current) => ({ ...current, details: event.target.value }))}
                                    placeholder="Expliquez le correctif applique"
                                />
                            </div>
                        </div>
                    )}
                    <DialogFooter>
                        <Button variant="outline" onClick={() => setIsEditOpen(false)}>Annuler</Button>
                        <Button onClick={handleEditPayment} disabled={saving} className="bg-indigo-600 hover:bg-indigo-700">
                            {saving ? "Enregistrement..." : "Confirmer la modification"}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            <Dialog open={isDeleteOpen} onOpenChange={setIsDeleteOpen}>
                <DialogContent className="sm:max-w-[640px]">
                    <DialogHeader>
                        <DialogTitle>Annuler un paiement</DialogTitle>
                    </DialogHeader>
                    {selectedPayment && (
                        <div className="space-y-4 py-4">
                            <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800">
                                <div className="mb-2 flex items-center gap-2 font-semibold">
                                    <AlertTriangle className="h-4 w-4" /> Action sensible et irreversible
                                </div>
                                <p>Le paiement passera en statut CANCELLED. Le recu sera conserve pour tracabilite.</p>
                            </div>
                            <div className="grid gap-4 rounded-lg border p-4 text-sm md:grid-cols-2">
                                <div>
                                    <div className="text-slate-500">Recu</div>
                                    <div className="font-semibold text-slate-900">{selectedPayment.receiptNumber}</div>
                                </div>
                                <div>
                                    <div className="text-slate-500">Montant</div>
                                    <div className="font-semibold text-slate-900">{selectedPayment.amount.toLocaleString()} FCFA</div>
                                </div>
                                <div>
                                    <div className="text-slate-500">Eleve</div>
                                    <div className="font-semibold text-slate-900">{selectedPayment.student.name}</div>
                                </div>
                                <div>
                                    <div className="text-slate-500">Echeance admin</div>
                                    <div className="font-semibold text-slate-900">{new Date(selectedPayment.editableUntil).toLocaleString()}</div>
                                </div>
                            </div>
                            <div className="grid gap-2">
                                <Label>Raison *</Label>
                                <Input
                                    value={deleteForm.reason}
                                    onChange={(event) => setDeleteForm((current) => ({ ...current, reason: event.target.value }))}
                                    placeholder="Ex: doublon paiement"
                                />
                            </div>
                            <div className="grid gap-2">
                                <Label>Precisions detaillees *</Label>
                                <Textarea
                                    value={deleteForm.details}
                                    onChange={(event) => setDeleteForm((current) => ({ ...current, details: event.target.value }))}
                                    placeholder="Minimum 50 caracteres"
                                />
                            </div>
                            <div className="grid gap-4 md:grid-cols-2">
                                <div className="grid gap-2">
                                    <Label>Tapez le numero du recu *</Label>
                                    <Input
                                        value={deleteForm.receiptConfirmation}
                                        onChange={(event) => setDeleteForm((current) => ({ ...current, receiptConfirmation: event.target.value }))}
                                        placeholder={selectedPayment.receiptNumber}
                                    />
                                </div>
                                <div className="grid gap-2">
                                    <Label>Tapez SUPPRIMER DEFINITIVEMENT *</Label>
                                    <Input
                                        value={deleteForm.finalConfirmation}
                                        onChange={(event) => setDeleteForm((current) => ({ ...current, finalConfirmation: event.target.value }))}
                                        placeholder="SUPPRIMER DEFINITIVEMENT"
                                    />
                                </div>
                            </div>
                        </div>
                    )}
                    <DialogFooter>
                        <Button variant="outline" onClick={() => setIsDeleteOpen(false)}>Annuler</Button>
                        <Button
                            onClick={handleDeletePayment}
                            disabled={saving || !canSubmitDelete}
                            className="bg-red-600 hover:bg-red-700"
                        >
                            {saving ? "Annulation..." : "Annuler le paiement"}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </div>
    );
}
