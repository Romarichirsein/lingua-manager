"use client";

import { useState, useEffect } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
    LayoutGrid,
    List as ListIcon,
    Search,
    Plus,
    MoreVertical,
    Calendar,
    GraduationCap,
    Clock,
    CheckCircle2,
    XCircle,
    AlertCircle,
    User,
    Wallet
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
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import api from "@/lib/api";
import { useAuthStore } from "@/hooks/use-auth-store";
import { Card, CardContent } from "@/components/ui/card";
import Link from "next/link";
import { Progress } from "@/components/ui/progress";
import { EnrollmentWizard } from "@/components/dashboard/enrollment-wizard";
import { toast } from "sonner";

interface Enrollment {
    id: string;
    studentId: string;
    student: { name: string; email?: string; phone?: string; avatarUrl?: string };
    sessionId?: string;
    session?: { name: string };
    language: string;
    level: string;
    status: "EN_COURS" | "TERMINE" | "SUSPENDU" | "ANNULE";
    registrationDate: string;
    startDate?: string;
    endDate?: string;
    price: number;
    totalPaid: number;
    balance: number;
}

export default function EnrollmentsPage() {
    const { user } = useAuthStore();
    const router = useRouter();
    const pathname = usePathname();
    const searchParams = useSearchParams();
    const [enrollments, setEnrollments] = useState<Enrollment[]>([]);
    const [loading, setLoading] = useState(true);
    const [search, setSearch] = useState("");
    const [viewMode, setViewMode] = useState<"grid" | "table">("grid");
    const [isWizardOpen, setIsWizardOpen] = useState(false);

    const isEditor = user?.role === "SCHOOL_ADMIN" || user?.role === "SECRETARY";

    useEffect(() => {
        if (!isEditor || searchParams.get("action") !== "create") {
            return;
        }

        setIsWizardOpen(true);
        const nextParams = new URLSearchParams(searchParams.toString());
        nextParams.delete("action");
        router.replace(nextParams.size ? `${pathname}?${nextParams.toString()}` : pathname);
    }, [isEditor, pathname, router, searchParams]);

    const fetchEnrollments = async () => {
        try {
            setLoading(true);
            const params = new URLSearchParams();
            if (search) params.append("search", search);
            
            const response = await api.get(`/enrollments?${params.toString()}`);
            setEnrollments(response.data);
        } catch (error) {
            console.error("Erreur lors de la récupération des inscriptions:", error);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        const timer = setTimeout(() => {
            fetchEnrollments();
        }, 300);
        return () => clearTimeout(timer);
    }, [search]);

    const handleStatusAction = async (
        enrollment: Enrollment,
        action: "suspend" | "reactivate" | "complete" | "cancel",
    ) => {
        const labels = {
            suspend: "suspendre",
            reactivate: "reactiver",
            complete: "terminer",
            cancel: "annuler",
        };

        const confirmed = window.confirm(
            `Voulez-vous ${labels[action]} l'inscription ${enrollment.language} ${enrollment.level} de ${enrollment.student?.name || "cet eleve"} ?`,
        );

        if (!confirmed) {
            return;
        }

        const body: Record<string, unknown> = {};

        if (action === "suspend") {
            const reason = window.prompt("Raison de suspension (optionnel) :", "");
            if (reason) body.reason = reason;
        }

        if (action === "cancel") {
            const reason = window.prompt("Raison d'annulation (optionnel) :", "");
            if (reason) body.reason = reason;
            if (enrollment.totalPaid > 0) {
                const refund = window.prompt(
                    `Montant de remboursement (0 a ${enrollment.totalPaid}) :`,
                    "0",
                );
                if (refund === null) {
                    return;
                }
                body.refundAmount = Number(refund || 0);
            }
        }

        try {
            await api.patch(`/enrollments/${enrollment.id}/${action}`, body);
            toast.success("Statut de l'inscription mis a jour.");
            fetchEnrollments();
        } catch (error: any) {
            toast.error(
                error?.response?.data?.message ||
                    "Impossible de mettre a jour cette inscription.",
            );
        }
    };

    const getStatusBadge = (status: string) => {
        switch (status) {
            case "EN_COURS": return <Badge className="bg-emerald-100 text-emerald-700 hover:bg-emerald-200 border-none">En cours</Badge>;
            case "TERMINE": return <Badge className="bg-blue-100 text-blue-700 hover:bg-blue-200 border-none">Terminé</Badge>;
            case "SUSPENDU": return <Badge className="bg-amber-100 text-amber-700 hover:bg-amber-200 border-none">Suspendu</Badge>;
            case "ANNULE": return <Badge className="bg-red-100 text-red-700 hover:bg-red-200 border-none">Annulé</Badge>;
            default: return <Badge variant="outline">{status}</Badge>;
        }
    };

    return (
        <div className="p-6 space-y-6 animate-in fade-in duration-500">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div>
                    <h1 className="text-3xl font-bold text-slate-900">Inscriptions</h1>
                    <p className="text-slate-500">Gérez les inscriptions aux cours et suivez les paiements.</p>
                </div>
                <div className="flex items-center gap-3">
                    <Button asChild variant="outline">
                        <Link href="/dashboard/enrollments/calendar">
                            <Calendar className="mr-2 h-4 w-4" /> Calendrier
                        </Link>
                    </Button>
                    <div className="flex bg-slate-100 p-1 rounded-lg border border-slate-200">
                        <button 
                            className={`p-2 rounded-md flex items-center justify-center transition-all ${viewMode === 'grid' ? 'bg-white shadow-sm text-indigo-600' : 'text-slate-500 hover:text-slate-700'}`}
                            onClick={() => setViewMode('grid')}
                        >
                            <LayoutGrid size={16} />
                        </button>
                        <button 
                            className={`p-2 rounded-md flex items-center justify-center transition-all ${viewMode === 'table' ? 'bg-white shadow-sm text-indigo-600' : 'text-slate-500 hover:text-slate-700'}`}
                            onClick={() => setViewMode('table')}
                        >
                            <ListIcon size={16} />
                        </button>
                    </div>
                    {isEditor && (
                        <Button 
                            className="bg-indigo-600 hover:bg-indigo-700 shadow-sm shadow-indigo-100"
                            onClick={() => setIsWizardOpen(true)}
                        >
                            <Plus className="mr-2 h-5 w-5" /> Nouvelle Inscription
                        </Button>
                    )}
                </div>
            </div>

            <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm flex flex-col sm:flex-row gap-4 justify-between items-center">
                <div className="relative w-full sm:max-w-md">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                    <Input
                        placeholder="Rechercher une inscription (Étudiant, Langue...)"
                        className="pl-10 h-11 bg-slate-50 border-slate-200"
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                    />
                </div>
                <div className="flex items-center gap-2 w-full sm:w-auto overflow-x-auto pb-2 sm:pb-0">
                    <Badge variant="outline" className="px-3 py-1.5 h-auto text-xs whitespace-nowrap bg-indigo-50 border-indigo-100 text-indigo-700">Toutes ({(enrollments || []).length})</Badge>
                    <Badge variant="outline" className="px-3 py-1.5 h-auto text-xs whitespace-nowrap border-slate-200 text-slate-600 hover:bg-slate-50 cursor-pointer">En cours</Badge>
                    <Badge variant="outline" className="px-3 py-1.5 h-auto text-xs whitespace-nowrap border-slate-200 text-slate-600 hover:bg-slate-50 cursor-pointer">Terminées</Badge>
                </div>
            </div>

            {loading ? (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                    {Array.from({ length: 6 }).map((_, i) => (
                        <Card key={i} className="overflow-hidden border-slate-200 shadow-sm h-48">
                            <Skeleton className="h-full w-full" />
                        </Card>
                    ))}
                </div>
            ) : enrollments.length === 0 ? (
                <div className="bg-white rounded-xl border border-slate-200 p-12 text-center shadow-sm">
                    <div className="h-20 w-20 bg-slate-50 rounded-full flex items-center justify-center mx-auto mb-4 border border-slate-100">
                        <GraduationCap className="h-10 w-10 text-slate-300" />
                    </div>
                    <h3 className="text-xl font-bold text-slate-800 mb-2">Aucune inscription trouvée</h3>
                    <p className="text-slate-500 max-w-sm mx-auto mb-6">
                        {search ? "Essayez de modifier vos critères de recherche." : "Vous n'avez pas encore d'inscriptions. Créez-en une pour commencer."}
                    </p>
                    {isEditor && (
                        <Button 
                            className="bg-indigo-600 hover:bg-indigo-700 shadow-sm shadow-indigo-100"
                            onClick={() => setIsWizardOpen(true)}
                        >
                            <Plus className="mr-2 h-4 w-4" /> Nouvelle Inscription
                        </Button>
                    )}
                </div>
            ) : viewMode === 'grid' ? (
                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
                    {enrollments.map((enrollment) => {
                        const paidPercent = Math.min(100, Math.max(0, (enrollment.totalPaid / enrollment.price) * 100)) || 0;
                        const fullyPaid = paidPercent >= 100;
                        
                        return (
                            <Card key={enrollment.id} className="overflow-hidden border-slate-200 hover:border-indigo-200 hover:shadow-md transition-all group">
                                <div className="p-1.5 bg-slate-50/50 border-b border-slate-100 flex justify-between items-center px-4">
                                    <div className="flex items-center gap-1.5 opacity-80">
                                        <Calendar className="h-3 w-3 text-slate-400" />
                                        <span className="text-[10px] font-medium text-slate-500 uppercase tracking-wider">
                                            Inscrit le {new Date(enrollment.registrationDate).toLocaleDateString()}
                                        </span>
                                    </div>
                                    {getStatusBadge(enrollment.status)}
                                </div>
                                <CardContent className="p-5">
                                    <div className="flex justify-between items-start mb-4">
                                        <div className="flex gap-3 items-center">
                                            <div className="h-10 w-10 rounded-full bg-indigo-50 flex items-center justify-center text-indigo-600 font-bold border border-indigo-100">
                                                {enrollment.student?.name?.substring(0, 2) || <User size={18} />}
                                            </div>
                                            <div>
                                                <Link href={`/dashboard/enrollments/${enrollment.id}`} className="font-bold text-slate-900 hover:text-indigo-600 transition-colors line-clamp-1 text-lg">
                                                    {enrollment.student?.name || "Étudiant inconnu"}
                                                </Link>
                                                <div className="flex items-center gap-2 mt-0.5">
                                                    <span className="text-xs font-medium bg-slate-100 text-slate-600 px-1.5 py-0.5 rounded">{enrollment.language}</span>
                                                    <span className="text-xs font-medium text-indigo-600 bg-indigo-50 px-1.5 py-0.5 rounded">{enrollment.level}</span>
                                                </div>
                                            </div>
                                        </div>
                                        <DropdownMenu>
                                            <DropdownMenuTrigger asChild>
                                                <Button variant="ghost" className="h-8 w-8 p-0 opacity-0 group-hover:opacity-100 transition-opacity">
                                                    <MoreVertical className="h-4 w-4 text-slate-400" />
                                                </Button>
                                            </DropdownMenuTrigger>
                                            <DropdownMenuContent align="end" className="w-52">
                                                <DropdownMenuItem asChild>
                                                    <Link href={`/dashboard/enrollments/${enrollment.id}`} className="w-full">Voir les détails</Link>
                                                </DropdownMenuItem>
                                                <DropdownMenuItem>Gérer les paiements</DropdownMenuItem>
                                                {enrollment.status === "EN_COURS" && (
                                                    <>
                                                        <DropdownMenuItem className="text-amber-600" onClick={() => handleStatusAction(enrollment, "suspend")}>Suspendre</DropdownMenuItem>
                                                        <DropdownMenuItem className="text-emerald-700" onClick={() => handleStatusAction(enrollment, "complete")}>Marquer terminée</DropdownMenuItem>
                                                        <DropdownMenuItem className="text-red-600" onClick={() => handleStatusAction(enrollment, "cancel")}>Annuler</DropdownMenuItem>
                                                    </>
                                                )}
                                                {enrollment.status === "SUSPENDU" && (
                                                    <>
                                                        <DropdownMenuItem className="text-indigo-700" onClick={() => handleStatusAction(enrollment, "reactivate")}>Réactiver</DropdownMenuItem>
                                                        <DropdownMenuItem className="text-emerald-700" onClick={() => handleStatusAction(enrollment, "complete")}>Marquer terminée</DropdownMenuItem>
                                                        <DropdownMenuItem className="text-red-600" onClick={() => handleStatusAction(enrollment, "cancel")}>Annuler</DropdownMenuItem>
                                                    </>
                                                )}
                                            </DropdownMenuContent>
                                        </DropdownMenu>
                                    </div>
                                    
                                    {enrollment.session && (
                                        <div className="flex items-center gap-2 mb-4 p-2 bg-slate-50 rounded-lg border border-slate-100">
                                            <Clock className="h-4 w-4 text-slate-400" />
                                            <span className="text-xs font-semibold text-slate-700 truncate">{enrollment.session.name}</span>
                                        </div>
                                    )}

                                    <div className="space-y-2 mt-5">
                                        <div className="flex justify-between items-end">
                                            <div>
                                                <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">Paiement</p>
                                                <div className="flex items-center gap-1.5">
                                                    {fullyPaid ? (
                                                        <CheckCircle2 className="h-4 w-4 text-emerald-500" />
                                                    ) : (
                                                        <Wallet className="h-4 w-4 text-amber-500" />
                                                    )}
                                                    <span className="text-sm font-bold text-slate-900">
                                                        {enrollment.totalPaid.toLocaleString()} F
                                                    </span>
                                                    <span className="text-xs text-slate-400">/ {enrollment.price.toLocaleString()} F</span>
                                                </div>
                                            </div>
                                            {!fullyPaid && enrollment.balance > 0 && (
                                                <div className="text-right">
                                                    <span className="text-xs font-bold text-red-600 bg-red-50 px-2 py-0.5 rounded-full border border-red-100">
                                                        Reste {enrollment.balance.toLocaleString()} F
                                                    </span>
                                                </div>
                                            )}
                                        </div>
                                        <Progress value={paidPercent} className="h-1.5 bg-slate-100" />
                                    </div>
                                </CardContent>
                            </Card>
                        );
                    })}
                </div>
            ) : (
                <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
                    <Table>
                        <TableHeader className="bg-slate-50/50">
                            <TableRow>
                                <TableHead className="font-bold text-slate-400 text-[11px] uppercase">Étudiant</TableHead>
                                <TableHead className="font-bold text-slate-400 text-[11px] uppercase">Cours</TableHead>
                                <TableHead className="font-bold text-slate-400 text-[11px] uppercase">Session</TableHead>
                                <TableHead className="font-bold text-slate-400 text-[11px] uppercase">Statut</TableHead>
                                <TableHead className="font-bold text-slate-400 text-[11px] uppercase">Paiement</TableHead>
                                <TableHead className="text-right"></TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {enrollments.map((enrollment) => {
                                const paidPercent = Math.min(100, Math.max(0, (enrollment.totalPaid / enrollment.price) * 100)) || 0;
                                const fullyPaid = paidPercent >= 100;
                                
                                return (
                                    <TableRow key={enrollment.id} className="hover:bg-slate-50/50">
                                        <TableCell>
                                            <div className="flex items-center gap-3">
                                                <div className="h-8 w-8 rounded-full bg-slate-100 flex items-center justify-center text-slate-500 font-bold text-[10px] uppercase">
                                                    {enrollment.student?.name?.substring(0, 2) || "?"}
                                                </div>
                                                <Link href={`/dashboard/students/${enrollment.studentId}`} className="font-bold text-slate-900 hover:text-indigo-600">
                                                    {enrollment.student?.name}
                                                </Link>
                                            </div>
                                        </TableCell>
                                        <TableCell>
                                            <Badge variant="outline" className="bg-slate-50 text-slate-700 font-medium">
                                                {enrollment.language} • {enrollment.level}
                                            </Badge>
                                        </TableCell>
                                        <TableCell>
                                            <span className="text-xs text-slate-600">{enrollment.session?.name || "Non assignée"}</span>
                                        </TableCell>
                                        <TableCell>
                                            {getStatusBadge(enrollment.status)}
                                        </TableCell>
                                        <TableCell>
                                            <div className="flex items-center gap-2">
                                                <Progress value={paidPercent} className="w-16 h-1.5" />
                                                <span className={`text-[11px] font-bold ${fullyPaid ? 'text-emerald-600' : 'text-amber-600'}`}>
                                                    {Math.round(paidPercent)}%
                                                </span>
                                            </div>
                                        </TableCell>
                                        <TableCell className="text-right">
                                            <Button variant="ghost" size="icon" className="h-8 w-8">
                                                <MoreVertical className="h-4 w-4 text-slate-400" />
                                            </Button>
                                        </TableCell>
                                    </TableRow>
                                )
                            })}
                        </TableBody>
                    </Table>
                </div>
            )}

            <EnrollmentWizard 
                open={isWizardOpen} 
                onOpenChange={setIsWizardOpen} 
                onSuccess={fetchEnrollments}
            />
        </div>
    );
}
