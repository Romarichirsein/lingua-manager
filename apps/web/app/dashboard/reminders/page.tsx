"use client";

import { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import api from "@/lib/api";
import { useAuthStore } from "@/hooks/use-auth-store";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from "@/components/ui/table";
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select";
import {
    AlertCircle,
    Bell,
    CheckCircle2,
    Mail,
    MessageSquare,
    Phone,
    RefreshCcw,
    Search,
    Loader2,
    ArrowRight,
    Users,
    TrendingDown,
    Send,
} from "lucide-react";

interface DebtorStudent {
    id: string;
    name: string;
    phone: string | null;
    email: string | null;
    teacher: string | null;
    totalBalance: number;
    enrollments: {
        id: string;
        language: string;
        level: string;
        balance: number;
    }[];
}

export default function RemindersPage() {
    const { user } = useAuthStore();
    const [students, setStudents] = useState<DebtorStudent[]>([]);
    const [loading, setLoading] = useState(true);
    const [search, setSearch] = useState("");
    const [sort, setSort] = useState<"amount_desc" | "name_asc">("amount_desc");
    const [selected, setSelected] = useState<Set<string>>(new Set());

    const fetchDebtors = useCallback(async () => {
        try {
            setLoading(true);
            const response = await api.get("/students", { params: { status: "ACTIVE" } });
            const all = response.data || [];

            // Filter students with unpaid balance
            const debtors: DebtorStudent[] = all
                .filter((s: any) => {
                    const balance = (s.enrollments || []).reduce((acc: number, e: any) => acc + (e.balance || 0), 0);
                    return balance > 0;
                })
                .map((s: any) => ({
                    id: s.id,
                    name: s.name,
                    phone: s.phone || null,
                    email: s.email || null,
                    teacher: s.teacher || null,
                    totalBalance: (s.enrollments || []).reduce((acc: number, e: any) => acc + (e.balance || 0), 0),
                    enrollments: (s.enrollments || []).filter((e: any) => e.balance > 0).map((e: any) => ({
                        id: e.id,
                        language: e.language,
                        level: e.level,
                        balance: e.balance,
                    })),
                }));

            setStudents(debtors);
        } catch (error) {
            toast.error("Impossible de charger les données.");
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        fetchDebtors();
    }, [fetchDebtors]);

    const filteredStudents = students
        .filter(s => {
            const term = search.toLowerCase();
            return s.name.toLowerCase().includes(term) ||
                s.phone?.includes(term) ||
                s.email?.toLowerCase().includes(term) ||
                s.teacher?.toLowerCase().includes(term);
        })
        .sort((a, b) => {
            if (sort === "amount_desc") return b.totalBalance - a.totalBalance;
            return a.name.localeCompare(b.name);
        });

    const totalDebt = students.reduce((acc, s) => acc + s.totalBalance, 0);
    const avgDebt = students.length > 0 ? Math.round(totalDebt / students.length) : 0;

    const sendWhatsApp = (student: DebtorStudent) => {
        if (!student.phone) {
            toast.error("Téléphone non renseigné pour cet élève.");
            return;
        }
        const course = student.enrollments[0];
        const msg = encodeURIComponent(
            `Bonjour ${student.name},\n\nNous vous rappelons qu'un solde de *${student.totalBalance.toLocaleString()} FCFA* reste à régler pour votre formation${course ? ` (${course.language} - ${course.level})` : ''}.\n\nMerci de régulariser dans les meilleurs délais.\n\nCordialement,\n${user?.schoolName || 'Notre école'}`
        );
        const phone = student.phone.replace(/\D/g, "");
        window.open(`https://wa.me/${phone}?text=${msg}`, "_blank");
    };

    const sendEmail = (student: DebtorStudent) => {
        if (!student.email) {
            toast.error("Email non renseigné pour cet élève.");
            return;
        }
        const course = student.enrollments[0];
        const subject = encodeURIComponent(`Rappel de paiement - ${student.name}`);
        const body = encodeURIComponent(
            `Bonjour ${student.name},\n\nNous vous rappelons qu'un solde de ${student.totalBalance.toLocaleString()} FCFA reste à régler${course ? ` pour votre cours de ${course.language} (${course.level})` : ''}.\n\nMerci de régulariser votre situation dans les meilleurs délais.\n\nCordialement,\n${user?.schoolName || 'Notre École'}`
        );
        window.open(`mailto:${student.email}?subject=${subject}&body=${body}`);
    };

    const sendBulkWhatsApp = () => {
        const targets = filteredStudents.filter(s => selected.size === 0 || selected.has(s.id));
        let sent = 0;
        targets.forEach(student => {
            if (student.phone) {
                sendWhatsApp(student);
                sent++;
            }
        });
        toast.success(`${sent} relance(s) WhatsApp envoyée(s).`);
    };

    const toggleSelect = (id: string) => {
        setSelected(prev => {
            const next = new Set(prev);
            if (next.has(id)) next.delete(id);
            else next.add(id);
            return next;
        });
    };

    const toggleAll = () => {
        if (selected.size === filteredStudents.length) {
            setSelected(new Set());
        } else {
            setSelected(new Set(filteredStudents.map(s => s.id)));
        }
    };

    return (
        <div className="space-y-6 p-6 animate-in fade-in slide-in-from-bottom-2 duration-500">
            {/* Header */}
            <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
                <div>
                    <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
                        <Bell className="h-6 w-6 text-amber-500" /> Relances & Impayés
                    </h1>
                    <p className="text-sm text-slate-500">Gestion des soldes en attente et envoi de relances.</p>
                </div>
                <div className="flex gap-2">
                    <Button variant="outline" size="sm" className="border-slate-200 font-bold text-xs" onClick={fetchDebtors}>
                        <RefreshCcw className="mr-2 h-4 w-4" /> Actualiser
                    </Button>
                    {filteredStudents.some(s => s.phone) && (
                        <Button size="sm" className="bg-green-600 hover:bg-green-700 text-xs font-bold" onClick={sendBulkWhatsApp}>
                            <MessageSquare className="mr-2 h-4 w-4" />
                            {selected.size > 0 ? `Relancer (${selected.size})` : "Relancer tous"} via WhatsApp
                        </Button>
                    )}
                </div>
            </div>

            {/* KPI Cards */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <Card className="border-slate-200 shadow-sm">
                    <CardContent className="flex items-center justify-between p-5">
                        <div>
                            <p className="text-xs font-bold uppercase tracking-widest text-slate-400">Élèves débiteurs</p>
                            <p className="text-2xl font-bold text-slate-900 mt-1">{students.length}</p>
                        </div>
                        <div className="h-12 w-12 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center">
                            <Users className="h-6 w-6" />
                        </div>
                    </CardContent>
                </Card>
                <Card className="border-red-100 shadow-sm bg-red-50/20">
                    <CardContent className="flex items-center justify-between p-5">
                        <div>
                            <p className="text-xs font-bold uppercase tracking-widest text-red-400">Total Impayé</p>
                            <p className="text-2xl font-bold text-red-700 mt-1">{totalDebt.toLocaleString()} F</p>
                        </div>
                        <div className="h-12 w-12 rounded-xl bg-red-100 text-red-600 flex items-center justify-center">
                            <AlertCircle className="h-6 w-6" />
                        </div>
                    </CardContent>
                </Card>
                <Card className="border-slate-200 shadow-sm">
                    <CardContent className="flex items-center justify-between p-5">
                        <div>
                            <p className="text-xs font-bold uppercase tracking-widest text-slate-400">Solde Moyen</p>
                            <p className="text-2xl font-bold text-slate-900 mt-1">{avgDebt.toLocaleString()} F</p>
                        </div>
                        <div className="h-12 w-12 rounded-xl bg-slate-100 text-slate-500 flex items-center justify-center">
                            <TrendingDown className="h-6 w-6" />
                        </div>
                    </CardContent>
                </Card>
            </div>

            {/* Filter Bar */}
            <Card className="border-slate-200 shadow-sm">
                <CardContent className="p-4 flex flex-col md:flex-row gap-3">
                    <div className="relative flex-1">
                        <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                        <Input
                            placeholder="Rechercher par nom, téléphone, email, enseignant..."
                            className="pl-9 border-slate-200 h-9"
                            value={search}
                            onChange={e => setSearch(e.target.value)}
                        />
                    </div>
                    <Select value={sort} onValueChange={(val: any) => setSort(val)}>
                        <SelectTrigger className="w-48 h-9 border-slate-200 text-xs font-bold">
                            <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                            <SelectItem value="amount_desc">Montant (décroissant)</SelectItem>
                            <SelectItem value="name_asc">Nom (A-Z)</SelectItem>
                        </SelectContent>
                    </Select>
                </CardContent>
            </Card>

            {/* Table */}
            {loading ? (
                <Card className="border-slate-200 shadow-sm">
                    <CardContent className="flex items-center justify-center p-16 gap-3">
                        <Loader2 className="h-6 w-6 text-indigo-500 animate-spin" />
                        <span className="text-sm text-slate-400 font-medium">Chargement des données...</span>
                    </CardContent>
                </Card>
            ) : students.length === 0 ? (
                <Card className="border-dashed border-emerald-300 bg-emerald-50/30 shadow-sm">
                    <CardContent className="flex flex-col items-center justify-center p-16 text-center">
                        <CheckCircle2 className="h-16 w-16 text-emerald-300 mb-4" />
                        <h3 className="font-bold text-slate-900 text-lg">Aucun impayé !</h3>
                        <p className="text-sm text-slate-500 mt-1">Tous les élèves sont à jour dans leurs paiements.</p>
                    </CardContent>
                </Card>
            ) : (
                <Card className="border-slate-200 shadow-sm overflow-hidden">
                    <CardHeader className="flex flex-row items-center justify-between border-b border-slate-50 py-3 px-6 bg-slate-50/30">
                        <CardTitle className="text-sm font-bold">{filteredStudents.length} élève(s) avec solde impayé</CardTitle>
                        {selected.size > 0 && (
                            <div className="flex items-center gap-2 bg-indigo-50 rounded-lg px-3 py-1.5 text-xs font-bold text-indigo-700">
                                <Send size={12} /> {selected.size} sélectionné(s)
                            </div>
                        )}
                    </CardHeader>
                    <Table>
                        <TableHeader>
                            <TableRow className="bg-slate-50/50 border-b border-slate-100 h-11">
                                <TableHead className="pl-6 w-12">
                                    <Checkbox
                                        checked={selected.size === filteredStudents.length && filteredStudents.length > 0}
                                        onCheckedChange={toggleAll}
                                    />
                                </TableHead>
                                <TableHead className="font-bold text-[10px] uppercase text-slate-400">Élève</TableHead>
                                <TableHead className="font-bold text-[10px] uppercase text-slate-400">Contact</TableHead>
                                <TableHead className="font-bold text-[10px] uppercase text-slate-400">Cours Concerné(s)</TableHead>
                                <TableHead className="font-bold text-[10px] uppercase text-slate-400 text-right">Solde</TableHead>
                                <TableHead className="font-bold text-[10px] uppercase text-slate-400 text-right pr-6">Actions</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {filteredStudents.map(student => (
                                <TableRow key={student.id} className={`group hover:bg-slate-50 transition-colors ${selected.has(student.id) ? "bg-indigo-50/30" : ""}`}>
                                    <TableCell className="pl-6">
                                        <Checkbox
                                            checked={selected.has(student.id)}
                                            onCheckedChange={() => toggleSelect(student.id)}
                                        />
                                    </TableCell>
                                    <TableCell className="py-4">
                                        <div className="flex flex-col">
                                            <Link href={`/dashboard/students/${student.id}`} className="text-sm font-bold text-slate-900 hover:text-indigo-600 transition-colors">
                                                {student.name}
                                            </Link>
                                            {student.teacher && (
                                                <span className="text-[10px] text-slate-400 font-medium">{student.teacher}</span>
                                            )}
                                        </div>
                                    </TableCell>
                                    <TableCell>
                                        <div className="flex flex-col gap-0.5">
                                            {student.phone && (
                                                <span className="text-xs font-medium text-slate-600 flex items-center gap-1">
                                                    <Phone size={10} /> {student.phone}
                                                </span>
                                            )}
                                            {student.email && (
                                                <span className="text-xs font-medium text-slate-500 flex items-center gap-1">
                                                    <Mail size={10} /> {student.email}
                                                </span>
                                            )}
                                            {!student.phone && !student.email && (
                                                <span className="text-xs text-slate-300 italic">Aucun contact</span>
                                            )}
                                        </div>
                                    </TableCell>
                                    <TableCell>
                                        <div className="flex flex-wrap gap-1">
                                            {student.enrollments.slice(0, 2).map(e => (
                                                <Badge key={e.id} variant="outline" className="text-[9px] font-bold border-red-200 bg-red-50 text-red-700">
                                                    {e.language} {e.level} · {e.balance.toLocaleString()} F
                                                </Badge>
                                            ))}
                                            {student.enrollments.length > 2 && (
                                                <Badge variant="outline" className="text-[9px] border-slate-200">+{student.enrollments.length - 2}</Badge>
                                            )}
                                        </div>
                                    </TableCell>
                                    <TableCell className="text-right">
                                        <span className="text-sm font-bold text-red-600">{student.totalBalance.toLocaleString()} F</span>
                                    </TableCell>
                                    <TableCell className="text-right pr-6">
                                        <div className="flex items-center justify-end gap-1 opacity-100 md:opacity-0 group-hover:opacity-100 transition-opacity">
                                            {student.phone && (
                                                <Button
                                                    variant="ghost"
                                                    size="sm"
                                                    className="h-8 px-2 text-xs font-bold text-green-700 hover:bg-green-50 hover:text-green-800"
                                                    onClick={() => sendWhatsApp(student)}
                                                    title="Relancer par WhatsApp"
                                                >
                                                    <MessageSquare size={14} className="mr-1" /> WA
                                                </Button>
                                            )}
                                            {student.email && (
                                                <Button
                                                    variant="ghost"
                                                    size="sm"
                                                    className="h-8 px-2 text-xs font-bold text-indigo-700 hover:bg-indigo-50"
                                                    onClick={() => sendEmail(student)}
                                                    title="Envoyer un email"
                                                >
                                                    <Mail size={14} className="mr-1" /> Email
                                                </Button>
                                            )}
                                            <Button
                                                variant="ghost"
                                                size="sm"
                                                className="h-8 px-2 text-xs font-bold text-slate-500 hover:bg-slate-100"
                                                asChild
                                            >
                                                <Link href={`/dashboard/students/${student.id}`}>
                                                    <ArrowRight size={14} />
                                                </Link>
                                            </Button>
                                        </div>
                                    </TableCell>
                                </TableRow>
                            ))}
                        </TableBody>
                    </Table>
                </Card>
            )}
        </div>
    );
}
