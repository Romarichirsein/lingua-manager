"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useAuthStore } from "@/hooks/use-auth-store";
import api from "@/lib/api";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import {
    Dialog,
    DialogContent,
    DialogFooter,
    DialogHeader,
    DialogTitle,
    DialogDescription,
} from "@/components/ui/dialog";
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
    ArrowRight,
    CalendarRange,
    Clock3,
    Layers3,
    Plus,
    Edit,
    Trash2,
    MoreVertical,
    Loader2,
    GraduationCap,
    CheckCircle,
    Archive,
} from "lucide-react";

interface Session {
    id: string;
    name: string;
    startDate: string;
    endDate: string;
    _count?: {
        enrollments: number;
    };
}

interface SessionForm {
    name: string;
    startDate: string;
    endDate: string;
}

const emptyForm: SessionForm = { name: "", startDate: "", endDate: "" };

export default function SessionsPage() {
    const { user } = useAuthStore();
    const canEdit = user?.role === "SCHOOL_ADMIN" || user?.role === "SECRETARY";

    const [sessions, setSessions] = useState<Session[]>([]);
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [dialogOpen, setDialogOpen] = useState(false);
    const [editingSession, setEditingSession] = useState<Session | null>(null);
    const [form, setForm] = useState<SessionForm>(emptyForm);

    const activeSessions = sessions.filter(s => new Date(s.endDate) >= new Date());
    const pastSessions = sessions.filter(s => new Date(s.endDate) < new Date());
    const totalEnrollments = sessions.reduce((acc, s) => acc + (s._count?.enrollments || 0), 0);

    const fetchSessions = async () => {
        try {
            setLoading(true);
            const response = await api.get("/sessions");
            setSessions(response.data);
        } catch (error) {
            toast.error("Impossible de charger les sessions.");
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchSessions();
    }, []);

    const openCreateDialog = () => {
        setEditingSession(null);
        setForm(emptyForm);
        setDialogOpen(true);
    };

    const openEditDialog = (session: Session) => {
        setEditingSession(session);
        setForm({
            name: session.name,
            startDate: session.startDate.split("T")[0],
            endDate: session.endDate.split("T")[0],
        });
        setDialogOpen(true);
    };

    const handleSave = async () => {
        if (!form.name.trim() || !form.startDate || !form.endDate) {
            toast.error("Tous les champs sont requis.");
            return;
        }
        if (new Date(form.endDate) <= new Date(form.startDate)) {
            toast.error("La date de fin doit être après la date de début.");
            return;
        }

        try {
            setSaving(true);
            if (editingSession) {
                await api.patch(`/sessions/${editingSession.id}`, form);
                toast.success("Session mise à jour.");
            } else {
                await api.post("/sessions", form);
                toast.success("Session créée avec succès !");
            }
            setDialogOpen(false);
            fetchSessions();
        } catch (error: any) {
            toast.error(error?.response?.data?.message || "Erreur lors de l'enregistrement.");
        } finally {
            setSaving(false);
        }
    };

    const handleDelete = async (session: Session) => {
        if (session._count && session._count.enrollments > 0) {
            toast.error(`Impossible de supprimer: ${session._count.enrollments} inscription(s) liée(s).`);
            return;
        }
        if (!window.confirm(`Supprimer la session "${session.name}" ?`)) return;

        try {
            await api.delete(`/sessions/${session.id}`);
            toast.success("Session supprimée.");
            fetchSessions();
        } catch (error: any) {
            toast.error(error?.response?.data?.message || "Suppression impossible.");
        }
    };

    const getSessionStatus = (session: Session) => {
        const now = new Date();
        const start = new Date(session.startDate);
        const end = new Date(session.endDate);
        if (now < start) return { label: "À venir", cls: "bg-blue-100 text-blue-700" };
        if (now > end) return { label: "Terminée", cls: "bg-slate-100 text-slate-500" };
        return { label: "En cours", cls: "bg-emerald-100 text-emerald-700" };
    };

    if (loading) {
        return (
            <div className="space-y-6 p-6">
                <div className="flex justify-between items-center">
                    <Skeleton className="h-9 w-48" />
                    <Skeleton className="h-10 w-40" />
                </div>
                <div className="grid grid-cols-3 gap-4">
                    {Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-24" />)}
                </div>
                <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
                    {Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-44" />)}
                </div>
            </div>
        );
    }

    return (
        <div className="space-y-6 p-6 animate-in fade-in slide-in-from-bottom-2 duration-500">
            {/* Header */}
            <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
                <div>
                    <h1 className="text-2xl font-bold text-slate-900">Sessions Académiques</h1>
                    <p className="text-sm text-slate-500">Gérez les périodes d'inscription et de cours.</p>
                </div>
                <div className="flex gap-3">
                    <Button asChild variant="outline" className="border-slate-200 text-xs font-bold">
                        <Link href="/dashboard/enrollments">
                            Voir les inscriptions <ArrowRight className="ml-2 h-4 w-4" />
                        </Link>
                    </Button>
                    {canEdit && (
                        <Button onClick={openCreateDialog} className="bg-indigo-600 hover:bg-indigo-700 text-xs font-bold">
                            <Plus className="mr-2 h-4 w-4" /> Nouvelle Session
                        </Button>
                    )}
                </div>
            </div>

            {/* KPI Cards */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <KpiCard title="Sessions Actives" value={activeSessions.length} icon={CheckCircle} color="text-emerald-600" bg="bg-emerald-50" />
                <KpiCard title="Sessions Passées" value={pastSessions.length} icon={Archive} color="text-slate-500" bg="bg-slate-50" />
                <KpiCard title="Total Inscriptions" value={totalEnrollments} icon={GraduationCap} color="text-indigo-600" bg="bg-indigo-50" />
            </div>

            {/* Sessions Grid */}
            {sessions.length === 0 ? (
                <Card className="border-dashed border-slate-300 bg-slate-50">
                    <CardContent className="flex flex-col items-center p-16 text-center">
                        <div className="h-16 w-16 rounded-full bg-indigo-50 flex items-center justify-center mb-4">
                            <CalendarRange className="h-8 w-8 text-indigo-300" />
                        </div>
                        <h3 className="font-bold text-slate-900 mb-1">Aucune session configurée</h3>
                        <p className="text-sm text-slate-500 max-w-xs">Créez votre première session académique pour organiser les inscriptions et les cours.</p>
                        {canEdit && (
                            <Button className="mt-6 bg-indigo-600 hover:bg-indigo-700" onClick={openCreateDialog}>
                                <Plus className="mr-2 h-4 w-4" /> Créer une session
                            </Button>
                        )}
                    </CardContent>
                </Card>
            ) : (
                <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
                    {sessions.map((session) => {
                        const status = getSessionStatus(session);
                        const startDate = new Date(session.startDate);
                        const endDate = new Date(session.endDate);

                        return (
                            <Card key={session.id} className="border-slate-200 shadow-sm hover:shadow-md transition-shadow">
                                <CardHeader className="border-b border-slate-100 pb-3">
                                    <div className="flex items-start justify-between gap-3">
                                        <div>
                                            <CardTitle className="text-base font-bold">{session.name}</CardTitle>
                                            <CardDescription className="text-xs mt-0.5">
                                                {startDate.toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" })} → {endDate.toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" })}
                                            </CardDescription>
                                        </div>
                                        <div className="flex items-center gap-2">
                                            <Badge className={`text-[10px] font-bold border-0 ${status.cls}`}>{status.label}</Badge>
                                            {canEdit && (
                                                <DropdownMenu>
                                                    <DropdownMenuTrigger asChild>
                                                        <Button variant="ghost" size="icon" className="h-8 w-8 text-slate-400">
                                                            <MoreVertical className="h-4 w-4" />
                                                        </Button>
                                                    </DropdownMenuTrigger>
                                                    <DropdownMenuContent align="end" className="w-44">
                                                        <DropdownMenuItem onClick={() => openEditDialog(session)}>
                                                            <Edit className="mr-2 h-4 w-4" /> Modifier
                                                        </DropdownMenuItem>
                                                        <DropdownMenuItem
                                                            onClick={() => handleDelete(session)}
                                                            className="text-red-600 focus:text-red-600"
                                                        >
                                                            <Trash2 className="mr-2 h-4 w-4" /> Supprimer
                                                        </DropdownMenuItem>
                                                    </DropdownMenuContent>
                                                </DropdownMenu>
                                            )}
                                        </div>
                                    </div>
                                </CardHeader>
                                <CardContent className="p-4">
                                    <div className="grid grid-cols-3 gap-3">
                                        <StatBlock icon={Layers3} label="Inscriptions" value={session._count?.enrollments ?? 0} />
                                        <StatBlock icon={CalendarRange} label="Début" value={startDate.toLocaleDateString("fr-FR")} />
                                        <StatBlock icon={Clock3} label="Fin" value={endDate.toLocaleDateString("fr-FR")} />
                                    </div>
                                    <div className="mt-3 pt-3 border-t border-slate-100">
                                        <Button asChild variant="ghost" size="sm" className="h-7 text-[11px] font-bold text-indigo-600 hover:bg-indigo-50 px-2">
                                            <Link href={`/dashboard/enrollments?sessionId=${session.id}`}>
                                                Voir les inscriptions <ArrowRight className="ml-1.5 h-3 w-3" />
                                            </Link>
                                        </Button>
                                    </div>
                                </CardContent>
                            </Card>
                        );
                    })}
                </div>
            )}

            {/* Dialog Create/Edit */}
            <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
                <DialogContent className="sm:max-w-md">
                    <DialogHeader>
                        <DialogTitle>{editingSession ? "Modifier la session" : "Nouvelle session"}</DialogTitle>
                        <DialogDescription>
                            {editingSession ? "Mettez à jour les informations de la session." : "Définissez une période académique pour vos inscriptions."}
                        </DialogDescription>
                    </DialogHeader>
                    <div className="space-y-4 py-2">
                        <div className="space-y-2">
                            <Label htmlFor="session-name">Nom de la session</Label>
                            <Input
                                id="session-name"
                                placeholder="ex: Trimestre 1 - 2025/2026"
                                value={form.name}
                                onChange={e => setForm({ ...form, name: e.target.value })}
                            />
                        </div>
                        <div className="grid grid-cols-2 gap-4">
                            <div className="space-y-2">
                                <Label htmlFor="session-start">Date de début</Label>
                                <Input
                                    id="session-start"
                                    type="date"
                                    value={form.startDate}
                                    onChange={e => setForm({ ...form, startDate: e.target.value })}
                                />
                            </div>
                            <div className="space-y-2">
                                <Label htmlFor="session-end">Date de fin</Label>
                                <Input
                                    id="session-end"
                                    type="date"
                                    value={form.endDate}
                                    onChange={e => setForm({ ...form, endDate: e.target.value })}
                                />
                            </div>
                        </div>
                    </div>
                    <DialogFooter>
                        <Button variant="outline" onClick={() => setDialogOpen(false)} disabled={saving}>Annuler</Button>
                        <Button className="bg-indigo-600 hover:bg-indigo-700" onClick={handleSave} disabled={saving}>
                            {saving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Plus className="mr-2 h-4 w-4" />}
                            {editingSession ? "Enregistrer" : "Créer"}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </div>
    );
}

function KpiCard({ title, value, icon: Icon, color, bg }: { title: string; value: number | string; icon: any; color: string; bg: string }) {
    return (
        <Card className="border-slate-200 shadow-sm">
            <CardContent className="flex items-center justify-between p-5">
                <div>
                    <p className="text-xs font-bold uppercase tracking-wider text-slate-400">{title}</p>
                    <p className="mt-1 text-2xl font-bold text-slate-900">{value}</p>
                </div>
                <div className={`h-12 w-12 rounded-xl ${bg} ${color} flex items-center justify-center`}>
                    <Icon className="h-6 w-6" />
                </div>
            </CardContent>
        </Card>
    );
}

function StatBlock({ icon: Icon, label, value }: { icon: any; label: string; value: string | number }) {
    return (
        <div className="rounded-xl bg-slate-50 p-3">
            <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wide text-slate-400 mb-2">
                <Icon className="h-3.5 w-3.5" />
                {label}
            </div>
            <div className="text-sm font-bold text-slate-900">{value}</div>
        </div>
    );
}
