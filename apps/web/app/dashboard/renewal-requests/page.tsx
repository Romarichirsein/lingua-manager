"use client";

import { useState, useEffect } from "react";
import api from "@/lib/api";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow
} from "@/components/ui/table";
import {
    Check,
    X,
    Clock,
    School,
    CreditCard,
    AlertCircle
} from "lucide-react";

interface Plan {
    id: string;
    name: string;
    price: number;
}

interface SchoolData {
    id: string;
    name: string;
}

interface RenewalRequest {
    id: string;
    schoolId: string;
    planId: string;
    status: "PENDING" | "APPROVED" | "REJECTED";
    notes: string | null;
    createdAt: string;
    school: SchoolData;
    plan: Plan;
}

export default function RenewalRequestsPage() {
    const [requests, setRequests] = useState<RenewalRequest[]>([]);
    const [loading, setLoading] = useState(true);
    const [filter, setFilter] = useState<"ALL" | "PENDING" | "APPROVED" | "REJECTED">("ALL");

    const fetchRequests = async () => {
        try {
            setLoading(true);
            const response = await api.get("/subscriptions/requests");
            setRequests(response.data);
        } catch (error) {
            console.error("Failed to fetch renewal requests", error);
            alert("Erreur lors de la récupération des demandes");
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchRequests();
    }, []);

    const filteredRequests = requests.filter(req => {
        if (filter === "ALL") return true;
        return req.status === filter;
    });

    const handleAction = async (id: string, action: "approve" | "reject") => {
        try {
            await api.post(`/subscriptions/requests/${id}/${action}`);
            toast.success(action === "approve" ? "Demande approuvée avec succès" : "Demande rejetée");
            fetchRequests();
        } catch (error) {
            console.error(`Failed to ${action} request`, error);
            toast.error(`Erreur lors de l'action : ${action}`);
        }
    };

    const getStatusBadge = (status: string) => {
        switch (status) {
            case "PENDING":
                return <Badge variant="outline" className="bg-yellow-50 text-yellow-700 border-yellow-200">En attente</Badge>;
            case "APPROVED":
                return <Badge variant="success">Approuvé</Badge>;
            case "REJECTED":
                return <Badge variant="destructive">Rejeté</Badge>;
            default:
                return <Badge variant="secondary">{status}</Badge>;
        }
    };

    return (
        <div className="space-y-6">
            <div>
                <h2 className="text-3xl font-bold text-slate-900 font-heading">Demandes de Renouvellement</h2>
                <p className="text-slate-500 mt-1">Gérez les demandes d'abonnement et de renouvellement des écoles.</p>
            </div>

            <Card className="shadow-sm border-slate-200">
                <CardHeader className="pb-3 border-b border-slate-100 flex flex-row items-center justify-between space-y-0">
                    <CardTitle className="text-lg font-semibold">Toutes les demandes</CardTitle>
                    <div className="flex gap-2">
                        {(["ALL", "PENDING", "APPROVED", "REJECTED"] as const).map((f) => (
                            <Button
                                key={f}
                                size="sm"
                                variant={filter === f ? "default" : "outline"}
                                className={filter === f ? "bg-slate-900" : "text-slate-600"}
                                onClick={() => setFilter(f)}
                            >
                                {f === "ALL" ? "Tout" : f === "PENDING" ? "En attente" : f === "APPROVED" ? "Approuvé" : "Rejeté"}
                            </Button>
                        ))}
                    </div>
                </CardHeader>
                <CardContent className="p-0">
                    <Table>
                        <TableHeader className="bg-slate-50/50">
                            <TableRow className="hover:bg-transparent">
                                <TableHead className="font-medium text-slate-700 py-4">École</TableHead>
                                <TableHead className="font-medium text-slate-700">Plan Demandé</TableHead>
                                <TableHead className="font-medium text-slate-700">Date de Demande</TableHead>
                                <TableHead className="font-medium text-slate-700">Statut</TableHead>
                                <TableHead className="font-medium text-slate-700">Notes</TableHead>
                                <TableHead className="text-right">Actions</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {loading ? (
                                <TableRow>
                                    <TableCell colSpan={6} className="text-center py-12 text-slate-400 italic">
                                        Chargement des demandes...
                                    </TableCell>
                                </TableRow>
                            ) : requests.length === 0 ? (
                                <TableRow>
                                    <TableCell colSpan={6} className="text-center py-12 text-slate-400">
                                        <div className="flex flex-col items-center gap-2">
                                            <AlertCircle size={32} className="text-slate-300" />
                                            <span>Aucune demande {filter !== "ALL" ? `"${filter.toLowerCase()}"` : ""} pour le moment.</span>
                                        </div>
                                    </TableCell>
                                </TableRow>
                            ) : (
                                filteredRequests.map((request) => (
                                    <TableRow key={request.id} className="hover:bg-slate-50/30 transition-colors">
                                        <TableCell className="py-4">
                                            <div className="flex items-center gap-3">
                                                <div className="w-8 h-8 rounded bg-slate-100 flex items-center justify-center text-slate-600">
                                                    <School size={16} />
                                                </div>
                                                <span className="font-medium text-slate-900">{request.school.name}</span>
                                            </div>
                                        </TableCell>
                                        <TableCell>
                                            <div className="flex items-center gap-2 text-indigo-600 font-medium">
                                                <CreditCard size={14} />
                                                {request.plan.name}
                                            </div>
                                        </TableCell>
                                        <TableCell className="text-slate-500 text-sm">
                                            <div className="flex items-center gap-1.5">
                                                <Clock size={14} />
                                                {new Date(request.createdAt).toLocaleDateString()}
                                            </div>
                                        </TableCell>
                                        <TableCell>
                                            {getStatusBadge(request.status)}
                                        </TableCell>
                                        <TableCell className="max-w-xs truncate text-sm text-slate-500">
                                            {request.notes || "—"}
                                        </TableCell>
                                        <TableCell className="text-right">
                                            {request.status === "PENDING" && (
                                                <div className="flex items-center justify-end gap-2">
                                                    <Button
                                                        size="sm"
                                                        variant="outline"
                                                        className="text-green-600 border-green-200 hover:bg-green-50 hover:text-green-700 transition-colors h-8"
                                                        onClick={() => handleAction(request.id, "approve")}
                                                    >
                                                        <Check size={14} className="mr-1" /> Accepter
                                                    </Button>
                                                    <Button
                                                        size="sm"
                                                        variant="outline"
                                                        className="text-red-600 border-red-200 hover:bg-red-50 hover:text-red-700 transition-colors h-8"
                                                        onClick={() => handleAction(request.id, "reject")}
                                                    >
                                                        <X size={14} className="mr-1" /> Rejeter
                                                    </Button>
                                                </div>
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
    );
}
