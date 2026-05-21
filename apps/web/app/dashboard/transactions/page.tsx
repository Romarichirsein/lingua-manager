"use client";

import { useState, useEffect } from "react";
import api from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow
} from "@/components/ui/table";
import {
    Search,
    Filter,
    ArrowUpRight,
    CheckCircle2,
    Clock,
    AlertCircle,
    Download,
    Eye,
    Check,
    School,
    Users
} from "lucide-react";
import Link from "next/link";
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
    DialogDescription,
    DialogFooter
} from "@/components/ui/dialog";

interface Transaction {
    id: string;
    amount: number;
    currency: string;
    method: string;
    reference: string;
    externalId: string;
    status: string;
    createdAt: string;
    providerStatus?: string;
    providerMessage?: string;
    webhookPayload?: string;
    fees?: number;
    netAmount?: number;
    school: {
        id: string;
        name: string;
    };
    plan: {
        id: string;
        name: string;
    };
}

export default function TransactionsPage() {
    const [transactions, setTransactions] = useState<Transaction[]>([]);
    const [stats, setStats] = useState({
        totalRevenue: 0,
        monthlyRevenue: 0,
        pendingTransactions: 0,
        failedTransactions: 0
    });
    const [loading, setLoading] = useState(true);
    const [searchTerm, setSearchTerm] = useState("");
    const [statusFilter, setStatusFilter] = useState("all");
    const [selectedTransaction, setSelectedTransaction] = useState<Transaction | null>(null);
    const [detailLoading, setDetailLoading] = useState(false);

    useEffect(() => {
        fetchData();
    }, [statusFilter]);

    const fetchData = async () => {
        try {
            setLoading(true);
            const statusParam = statusFilter !== "all" ? `&status=${statusFilter}` : "";
            const [transRes, statsRes] = await Promise.all([
                api.get(`/transactions?search=${searchTerm}${statusParam}`),
                api.get("/transactions/stats")
            ]);
            setTransactions(transRes.data.items);
            setStats(statsRes.data);
        } catch (error) {
            console.error("Error fetching transactions", error);
        } finally {
            setLoading(false);
        }
    };

    const handleConfirm = async (id: string) => {
        if (!confirm("Confirmer la réception de ce paiement ?")) return;
        try {
            await api.patch(`/transactions/${id}/confirm`);
            alert("Transaction confirmée");
            fetchData();
            if (selectedTransaction?.id === id) fetchDetail(id);
        } catch (error) {
            alert("Erreur lors de la confirmation");
        }
    };

    const fetchDetail = async (id: string) => {
        try {
            setDetailLoading(true);
            const res = await api.get(`/transactions/${id}`);
            setSelectedTransaction(res.data);
        } catch (error) {
            console.error("Error fetching detail", error);
        } finally {
            setDetailLoading(false);
        }
    };

    const handleExportCSV = async () => {
        try {
            const res = await api.get("/exports/transactions/csv", { responseType: "blob" });
            const url = window.URL.createObjectURL(new Blob([res.data]));
            const link = document.createElement("a");
            link.href = url;
            link.setAttribute("download", `transactions_${new Date().toISOString().split("T")[0]}.csv`);
            document.body.appendChild(link);
            link.click();
            link.remove();
        } catch (e) {
            console.error("Export failed", e);
        }
    };

    const handleExportPDF = async () => {
        try {
            const res = await api.get("/exports/revenue/pdf", { responseType: "blob" });
            const url = window.URL.createObjectURL(new Blob([res.data]));
            const link = document.createElement("a");
            link.href = url;
            link.setAttribute("download", `rapport_revenus_${new Date().toISOString().split("T")[0]}.pdf`);
            document.body.appendChild(link);
            link.click();
            link.remove();
        } catch (e) {
            console.error("Export failed", e);
        }
    };

    const formatCurrency = (amount: number) => {
        return amount.toLocaleString('fr-CM') + ' FCFA';
    };

    const getStatusBadge = (status: string) => {
        switch (status) {
            case 'SUCCESS':
                return <Badge variant="outline" className="bg-emerald-100 text-emerald-700 border-0 gap-1"><CheckCircle2 size={12} /> Payé</Badge>;
            case 'PENDING':
                return <Badge variant="outline" className="bg-amber-100 text-amber-700 border-0 gap-1"><Clock size={12} /> En attente</Badge>;
            case 'FAILED':
                return <Badge variant="destructive" className="gap-1"><AlertCircle size={12} /> Échoué</Badge>;
            case 'CANCELLED':
                return <Badge variant="secondary">Annulé</Badge>;
            default:
                return <Badge variant="secondary">{status}</Badge>;
        }
    };

    return (
        <div className="p-6 space-y-6">
            <div className="flex justify-between items-center">
                <div>
                    <h1 className="text-3xl font-bold tracking-tight">Transactions</h1>
                    <p className="text-slate-500">Historique global des paiements et abonnements.</p>
                </div>
                <div className="flex gap-2">
                    <Button variant="outline" className="gap-2" onClick={handleExportCSV}>
                        <Download size={16} /> CSV
                    </Button>
                    <Button className="bg-indigo-600 hover:bg-indigo-700 gap-2" onClick={handleExportPDF}>
                        <Download size={16} /> Rapport PDF
                    </Button>
                </div>
            </div>

            {/* Stats Cards */}
            <div className="grid gap-4 md:grid-cols-3">
                <Card>
                    <CardHeader className="flex flex-row items-center justify-between pb-2 space-y-0">
                        <CardTitle className="text-sm font-medium text-slate-500">Chiffre d'affaires Total</CardTitle>
                    </CardHeader>
                    <CardContent>
                        <div className="text-2xl font-bold">{formatCurrency(stats.totalRevenue)}</div>
                    </CardContent>
                </Card>
                <Card>
                    <CardHeader className="flex flex-row items-center justify-between pb-2 space-y-0">
                        <CardTitle className="text-sm font-medium text-slate-500">Revenus du mois</CardTitle>
                    </CardHeader>
                    <CardContent>
                        <div className="text-2xl font-bold text-emerald-600">{formatCurrency((stats as any).monthlyRevenue ?? 0)}</div>
                    </CardContent>
                </Card>
                <Card>
                    <CardHeader className="flex flex-row items-center justify-between pb-2 space-y-0">
                        <CardTitle className="text-sm font-medium text-slate-500">Paiements en attente</CardTitle>
                    </CardHeader>
                    <CardContent>
                        <div className="text-2xl font-bold text-amber-600">{stats.pendingTransactions}</div>
                    </CardContent>
                </Card>
                <Card>
                    <CardHeader className="flex flex-row items-center justify-between pb-2 space-y-0">
                        <CardTitle className="text-sm font-medium text-slate-500">Échecs (Transactions)</CardTitle>
                    </CardHeader>
                    <CardContent>
                        <div className="text-2xl font-bold text-red-600">{stats.failedTransactions}</div>
                    </CardContent>
                </Card>
            </div>

            {/* Filters */}
            <Card>
                <CardContent className="p-4">
                    <div className="flex flex-col md:flex-row gap-4 items-center">
                        <div className="relative flex-1">
                            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-500" />
                            <Input
                                placeholder="Rechercher par école, référence..."
                                className="pl-10"
                                value={searchTerm}
                                onChange={(e) => setSearchTerm(e.target.value)}
                                onKeyDown={(e) => e.key === 'Enter' && fetchData()}
                            />
                        </div>
                        <select
                            className="bg-white border rounded-md px-3 py-2 text-sm min-w-[150px]"
                            value={statusFilter}
                            onChange={(e) => setStatusFilter(e.target.value)}
                        >
                            <option value="all">Tous les statuts</option>
                            <option value="SUCCESS">Payé</option>
                            <option value="PENDING">En attente</option>
                            <option value="FAILED">Échec</option>
                            <option value="CANCELLED">Annulé</option>
                        </select>
                        <Button onClick={fetchData} className="bg-indigo-600">
                            Rechercher
                        </Button>
                    </div>
                </CardContent>
            </Card>

            {/* Transactions Table */}
            <Card>
                <CardContent className="p-0">
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead>Date</TableHead>
                                <TableHead>École</TableHead>
                                <TableHead>Plan</TableHead>
                                <TableHead>Montant</TableHead>
                                <TableHead>Moyen</TableHead>
                                <TableHead>Référence</TableHead>
                                <TableHead>Statut</TableHead>
                                <TableHead className="text-right">Actions</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {loading ? (
                                <TableRow>
                                    <TableCell colSpan={8} className="text-center py-8 text-slate-400 italic">Chargement des transactions...</TableCell>
                                </TableRow>
                            ) : transactions.length === 0 ? (
                                <TableRow>
                                    <TableCell colSpan={8} className="text-center py-8 text-slate-400 italic">Aucune transaction trouvée.</TableCell>
                                </TableRow>
                            ) : (
                                transactions.map((t) => (
                                    <TableRow key={t.id}>
                                        <TableCell className="text-xs text-nowrap">
                                            {new Date(t.createdAt).toLocaleDateString()}<br />
                                            <span className="text-slate-400">{new Date(t.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                                        </TableCell>
                                        <TableCell className="font-medium text-indigo-600">
                                            <Link href={`/dashboard/schools/${t.school.id}`} className="hover:underline">
                                                {t.school.name}
                                            </Link>
                                        </TableCell>
                                        <TableCell className="text-xs">{t.plan?.name || "N/A"}</TableCell>
                                        <TableCell className="font-bold">{formatCurrency(t.amount)}</TableCell>
                                        <TableCell>
                                            <Badge variant="outline" className="text-[10px]">{t.method}</Badge>
                                        </TableCell>
                                        <TableCell className="text-xs font-mono text-slate-500">{t.reference || "N/A"}</TableCell>
                                        <TableCell>{getStatusBadge(t.status)}</TableCell>
                                        <TableCell className="text-right space-x-2 text-nowrap">
                                            {t.status === 'PENDING' && (
                                                <Button
                                                    size="sm"
                                                    className="h-8 bg-emerald-600 hover:bg-emerald-700 gap-1 px-2"
                                                    onClick={() => handleConfirm(t.id)}
                                                >
                                                    <Check size={14} /> Confirmer
                                                </Button>
                                            )}
                                            <Button
                                                variant="outline"
                                                size="sm"
                                                className="h-8 px-2"
                                                onClick={() => fetchDetail(t.id)}
                                            >
                                                <Eye size={14} className="mr-1" /> Détails
                                            </Button>
                                            <Link href={`/dashboard/schools/${t.school.id}`}>
                                                <Button variant="ghost" size="sm" className="h-8 px-2 text-indigo-600">
                                                    <School size={14} className="mr-1" /> École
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

            {/* Detail Modal */}
            <Dialog open={!!selectedTransaction} onOpenChange={(o) => !o && setSelectedTransaction(null)}>
                <DialogContent className="sm:max-w-[600px] max-h-[85vh] overflow-y-auto">
                    <DialogHeader>
                        <DialogTitle>Détail de la Transaction</DialogTitle>
                        <DialogDescription>Informations complètes sur le paiement.</DialogDescription>
                    </DialogHeader>

                    {detailLoading ? (
                        <div className="py-10 text-center text-slate-400 italic">Chargement...</div>
                    ) : selectedTransaction && (
                        <div className="space-y-4 py-2 text-sm">
                            <div className="grid grid-cols-2 gap-4 border-b pb-4">
                                <div>
                                    <p className="text-slate-500 text-[10px] uppercase font-bold tracking-wider">Statut</p>
                                    <div className="mt-1">{getStatusBadge(selectedTransaction.status)}</div>
                                </div>
                                <div>
                                    <p className="text-slate-500 text-[10px] uppercase font-bold tracking-wider">Montant</p>
                                    <p className="text-lg font-bold text-slate-900 mt-1">{formatCurrency(selectedTransaction.amount)}</p>
                                </div>
                            </div>

                            <div className="grid grid-cols-2 gap-4">
                                <div>
                                    <p className="text-slate-500 text-[10px] uppercase font-bold tracking-wider">École</p>
                                    <p className="font-medium mt-1">{selectedTransaction.school?.name}</p>
                                </div>
                                <div>
                                    <p className="text-slate-500 text-[10px] uppercase font-bold tracking-wider">Plan</p>
                                    <p className="font-medium mt-1">{selectedTransaction.plan?.name || "N/A"}</p>
                                </div>
                                <div>
                                    <p className="text-slate-500 text-[10px] uppercase font-bold tracking-wider">Moyen de paiement</p>
                                    <Badge variant="outline" className="mt-1">{selectedTransaction.method}</Badge>
                                </div>
                                <div>
                                    <p className="text-slate-500 text-[10px] uppercase font-bold tracking-wider">Date</p>
                                    <p className="mt-1">{new Date(selectedTransaction.createdAt).toLocaleString()}</p>
                                </div>
                            </div>

                            <div className="space-y-4 pt-4 border-t">
                                <h4 className="text-xs uppercase font-bold text-slate-500 tracking-wider">Détails Techniques & Opérateur</h4>

                                <div className="grid grid-cols-2 gap-4">
                                    <div>
                                        <p className="text-slate-500 text-[10px] uppercase font-bold tracking-wider">Référence Interne</p>
                                        <p className="font-mono bg-slate-50 p-2 rounded border text-xs mt-1 break-all">{selectedTransaction.reference || "Aucune"}</p>
                                    </div>
                                    <div>
                                        <p className="text-slate-500 text-[10px] uppercase font-bold tracking-wider">ID Transaction Externe</p>
                                        <p className="font-mono bg-slate-50 p-2 rounded border text-xs mt-1 break-all">{selectedTransaction.externalId || "N/A"}</p>
                                    </div>

                                    {selectedTransaction.fees != null && (
                                        <div>
                                            <p className="text-slate-500 text-[10px] uppercase font-bold tracking-wider">Frais de transaction</p>
                                            <p className="font-mono bg-slate-50 p-2 rounded border text-xs mt-1 text-red-600">
                                                -{formatCurrency(selectedTransaction.fees)}
                                            </p>
                                        </div>
                                    )}
                                    {selectedTransaction.netAmount != null && (
                                        <div>
                                            <p className="text-slate-500 text-[10px] uppercase font-bold tracking-wider">Montant Net</p>
                                            <p className="font-mono bg-emerald-50 p-2 rounded border-emerald-100 text-xs mt-1 text-emerald-700 font-bold">
                                                {formatCurrency(selectedTransaction.netAmount)}
                                            </p>
                                        </div>
                                    )}

                                    {selectedTransaction.providerStatus && (
                                        <div>
                                            <p className="text-slate-500 text-[10px] uppercase font-bold tracking-wider">Statut Fournisseur</p>
                                            <Badge variant="outline" className="mt-1 font-mono text-xs">{selectedTransaction.providerStatus}</Badge>
                                        </div>
                                    )}
                                    {selectedTransaction.providerMessage && (
                                        <div className="col-span-2">
                                            <p className="text-slate-500 text-[10px] uppercase font-bold tracking-wider">Message Fournisseur / Motif</p>
                                            <p className="font-mono bg-red-50 text-red-700 p-2 rounded border-red-100 text-xs mt-1">
                                                {selectedTransaction.providerMessage}
                                            </p>
                                        </div>
                                    )}
                                </div>

                                {selectedTransaction.webhookPayload && (
                                    <div className="mt-4">
                                        <p className="text-slate-500 text-[10px] uppercase font-bold tracking-wider mb-2">Logs Webhook</p>
                                        <div className="bg-slate-900 rounded-md p-3 overflow-x-auto">
                                            <pre className="text-[10px] text-emerald-400 font-mono whitespace-pre-wrap">
                                                {(() => {
                                                    try {
                                                        const parsed = JSON.parse(selectedTransaction.webhookPayload);
                                                        return JSON.stringify(parsed, null, 2);
                                                    } catch (e) {
                                                        return selectedTransaction.webhookPayload;
                                                    }
                                                })()}
                                            </pre>
                                        </div>
                                    </div>
                                )}
                            </div>

                            {(selectedTransaction as any).admin && (
                                <div className="mt-4 p-3 bg-indigo-50/50 rounded-lg border border-indigo-100 flex items-center gap-2">
                                    <Users size={16} className="text-indigo-500" />
                                    <div>
                                        <p className="text-[10px] text-indigo-600 font-bold uppercase tracking-wider">Validé manuellement par</p>
                                        <p className="text-xs font-semibold">{(selectedTransaction as any).admin.name || "Admin"} <span className="font-normal opacity-70">({(selectedTransaction as any).admin.email})</span></p>
                                    </div>
                                </div>
                            )}
                        </div>
                    )}

                    <DialogFooter>
                        {selectedTransaction?.status === 'PENDING' && (
                            <Button
                                className="bg-emerald-600 hover:bg-emerald-700 gap-2"
                                onClick={() => handleConfirm(selectedTransaction.id)}
                            >
                                <Check size={16} /> Confirmer la réception
                            </Button>
                        )}
                        <Button variant="outline" onClick={() => setSelectedTransaction(null)}>Fermer</Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </div>
    );
}





