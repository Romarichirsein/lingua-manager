"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import api from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { ArrowLeft, CheckCircle2, Clock, AlertCircle, RefreshCcw } from "lucide-react";

interface TransactionDetail {
    id: string;
    amount: number;
    currency: string;
    method: string;
    reference?: string;
    externalId?: string;
    status: string;
    notes?: string;
    providerStatus?: string;
    providerMessage?: string;
    webhookPayload?: string;
    webhookReceivedAt?: string;
    fees?: number;
    netAmount?: number;
    createdAt: string;
    updatedAt: string;
    school?: { id: string; name: string };
    plan?: { id: string; name: string };
}

export default function TransactionDetailPage() {
    const { id } = useParams();
    const router = useRouter();
    const [loading, setLoading] = useState(true);
    const [transaction, setTransaction] = useState<TransactionDetail | null>(null);

    const fetchTransaction = async () => {
        try {
            setLoading(true);
            const res = await api.get(`/transactions/${id}`);
            setTransaction(res.data);
        } catch (error) {
            alert("Transaction introuvable.");
            router.push("/dashboard/transactions");
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        if (id) fetchTransaction();
    }, [id]);

    const confirmTransaction = async () => {
        if (!transaction) return;
        if (!confirm("Confirmer cette transaction ?")) return;
        try {
            await api.patch(`/transactions/${transaction.id}/confirm`);
            fetchTransaction();
        } catch (error: any) {
            alert(error?.response?.data?.message || "Confirmation impossible.");
        }
    };

    const statusBadge = (status: string) => {
        if (status === "SUCCESS") {
            return <Badge variant="outline" className="bg-emerald-100 text-emerald-700 border-0 gap-1"><CheckCircle2 size={12} /> SUCCESS</Badge>;
        }
        if (status === "PENDING") {
            return <Badge variant="outline" className="bg-amber-100 text-amber-700 border-0 gap-1"><Clock size={12} /> PENDING</Badge>;
        }
        if (status === "FAILED") {
            return <Badge variant="outline" className="bg-red-100 text-red-700 border-0 gap-1"><AlertCircle size={12} /> FAILED</Badge>;
        }
        return <Badge variant="secondary">{status}</Badge>;
    };

    return (
        <div className="p-6 space-y-6">
            <div className="flex items-center justify-between">
                <Button variant="ghost" className="gap-2" onClick={() => router.push("/dashboard/transactions")}>
                    <ArrowLeft size={16} /> Retour transactions
                </Button>
                {transaction?.status === "PENDING" && (
                    <Button className="bg-emerald-600 hover:bg-emerald-700" onClick={confirmTransaction}>
                        Confirmer transaction
                    </Button>
                )}
            </div>

            {loading || !transaction ? (
                <Card>
                    <CardContent className="py-12 text-center text-slate-400 italic">Chargement...</CardContent>
                </Card>
            ) : (
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                    <Card className="lg:col-span-2">
                        <CardHeader className="flex flex-row items-start justify-between">
                            <div>
                                <CardTitle>Transaction {transaction.reference || transaction.id.slice(0, 8)}</CardTitle>
                                <CardDescription>{new Date(transaction.createdAt).toLocaleString()}</CardDescription>
                            </div>
                            {statusBadge(transaction.status)}
                        </CardHeader>
                        <CardContent className="space-y-4 text-sm">
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                                <div className="p-3 rounded-lg border bg-slate-50">
                                    <p className="text-[10px] uppercase tracking-wider text-slate-500 font-bold">Ecole</p>
                                    <p className="font-semibold mt-1">{transaction.school?.name || "N/A"}</p>
                                </div>
                                <div className="p-3 rounded-lg border bg-slate-50">
                                    <p className="text-[10px] uppercase tracking-wider text-slate-500 font-bold">Plan</p>
                                    <p className="font-semibold mt-1">{transaction.plan?.name || "N/A"}</p>
                                </div>
                                <div className="p-3 rounded-lg border bg-slate-50">
                                    <p className="text-[10px] uppercase tracking-wider text-slate-500 font-bold">Montant</p>
                                    <p className="font-semibold mt-1">{(transaction.amount || 0).toLocaleString("fr-CM")} {transaction.currency || "FCFA"}</p>
                                </div>
                                <div className="p-3 rounded-lg border bg-slate-50">
                                    <p className="text-[10px] uppercase tracking-wider text-slate-500 font-bold">Methode</p>
                                    <p className="font-semibold mt-1">{transaction.method || "N/A"}</p>
                                </div>
                                <div className="p-3 rounded-lg border bg-slate-50">
                                    <p className="text-[10px] uppercase tracking-wider text-slate-500 font-bold">Reference</p>
                                    <p className="font-semibold mt-1 font-mono text-xs">{transaction.reference || "-"}</p>
                                </div>
                                <div className="p-3 rounded-lg border bg-slate-50">
                                    <p className="text-[10px] uppercase tracking-wider text-slate-500 font-bold">ID Externe</p>
                                    <p className="font-semibold mt-1 font-mono text-xs">{transaction.externalId || "-"}</p>
                                </div>
                            </div>

                            {transaction.providerMessage && (
                                <div className="p-3 rounded-lg border bg-blue-50 text-blue-900">
                                    <p className="text-[10px] uppercase tracking-wider font-bold">Provider Message</p>
                                    <p className="text-sm mt-1">{transaction.providerMessage}</p>
                                </div>
                            )}
                        </CardContent>
                    </Card>

                    <Card>
                        <CardHeader>
                            <CardTitle>Actions</CardTitle>
                        </CardHeader>
                        <CardContent className="space-y-3 text-sm">
                            <Button variant="outline" className="w-full gap-2" onClick={fetchTransaction}>
                                <RefreshCcw size={14} /> Recharger
                            </Button>
                            {transaction.school?.id && (
                                <Button variant="outline" className="w-full" onClick={() => router.push(`/dashboard/schools/${transaction.school?.id}`)}>
                                    Voir ecole
                                </Button>
                            )}
                        </CardContent>
                    </Card>
                </div>
            )}
        </div>
    );
}



