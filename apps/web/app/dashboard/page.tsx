"use client";

import { useState, useEffect } from "react";
import { useAuthStore } from "@/hooks/use-auth-store";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle,
} from "@/components/ui/dialog";
import {
    School, Users, Activity, TrendingUp, ArrowRight, Clock,
    AlertTriangle, CheckCircle2, CreditCard, BarChart3, PieChart, LineChart,
    Bell, Calendar, Download, Zap, History, Settings, FileText, RefreshCcw
} from "lucide-react";
import api from "@/lib/api";
import Link from "next/link";
import {
    BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
    PieChart as RePieChart, Pie, Cell, Legend, LineChart as ReLineChart, Line
} from "recharts";
import {
    Table, TableBody, TableCell, TableHead, TableHeader, TableRow
} from "@/components/ui/table";
import { EnrollmentWizard } from "@/components/dashboard/enrollment-wizard";

const COLORS = ["#3b82f6", "#8b5cf6", "#6366f1", "#10b981", "#f59e0b"];

const STATUS_BADGES: Record<string, string> = {
    ACTIVE: "bg-emerald-100 text-emerald-700",
    TRIAL: "bg-amber-100 text-amber-700",
    EXPIRED: "bg-red-100 text-red-700",
    SUSPENDED: "bg-slate-200 text-slate-600",
    GRACE_PERIOD: "bg-orange-100 text-orange-700",
};

const SCHOOL_DASHBOARD_LAYOUT_DEFAULT = {
    showKpis: true,
    showFinance: true,
    showAcademic: true,
    showTeachers: true,
};

function RelativeTime({ date }: { date: string }) {
    const [timeStr, setTimeStr] = useState<string>("");

    useEffect(() => {
        const calculate = () => {
            const d = new Date(date);
            const diff = Math.floor((Date.now() - d.getTime()) / 1000);
            if (diff < 60) return `${diff}s`;
            if (diff < 3600) return `${Math.floor(diff / 60)}min`;
            if (diff < 86400) return `${Math.floor(diff / 3600)}h`;
            return `${Math.floor(diff / 86400)}j`;
        };
        setTimeStr(calculate());
        const timer = setInterval(() => setTimeStr(calculate()), 60000);
        return () => clearInterval(timer);
    }, [date]);

    return <span>{timeStr}</span>;
}

function getAlertSeverityStyles(severity?: string) {
    if (severity === "critical") {
        return "bg-red-100 text-red-700";
    }
    if (severity === "warning") {
        return "bg-amber-100 text-amber-700";
    }
    if (severity === "success") {
        return "bg-emerald-100 text-emerald-700";
    }
    return "bg-sky-100 text-sky-700";
}

function getAlertSeverityLabel(severity?: string) {
    if (severity === "critical") return "Critique";
    if (severity === "warning") return "Attention";
    if (severity === "success") return "OK";
    return "Info";
}

function KPICard({ title, value, icon: Icon, color, sub, link, stats }: any) {
    const card = (
        <Card className="hover:shadow-md transition-shadow cursor-pointer border-slate-200 overflow-hidden group">
            <CardContent className="pt-5 pb-4 relative">
                <div className="flex justify-between items-start">
                    <div className="z-10">
                        <p className="text-sm font-medium text-slate-500">{title}</p>
                        <p className="text-3xl font-bold text-slate-900 mt-1">{value ?? "—"}</p>
                        <div className="flex items-center gap-2 mt-1">
                            {sub && <p className="text-xs text-slate-400">{sub}</p>}
                            {title === "Total des écoles" && stats?.newSchoolsThisMonth > stats?.newSchoolsLastMonth && (
                                <Badge variant="outline" className="h-4 px-1 text-[10px] border-emerald-200 text-emerald-600 bg-emerald-50/50">
                                    <TrendingUp size={10} className="mr-0.5" /> +{Math.round(((stats.newSchoolsThisMonth - stats.newSchoolsLastMonth) / (stats.newSchoolsLastMonth || 1)) * 100)}%
                                </Badge>
                            )}
                        </div>
                    </div>
                    <div className={`p-2.5 rounded-xl ${color} group-hover:scale-110 transition-transform`}><Icon size={20} /></div>
                </div>
            </CardContent>
        </Card>
    );
    return link ? <Link href={link}>{card}</Link> : card;
}

export default function DashboardPage() {
    const [mounted, setMounted] = useState(false);
    const [period, setPeriod] = useState("30d");
    const [stats, setStats] = useState<any>(null);
    const [alertCenter, setAlertCenter] = useState<any>(null);
    const [loading, setLoading] = useState(true);
    const [isWizardOpen, setIsWizardOpen] = useState(false);
    const [isLayoutOpen, setIsLayoutOpen] = useState(false);
    const [schoolLayout, setSchoolLayout] = useState(SCHOOL_DASHBOARD_LAYOUT_DEFAULT);
    const [isRefreshing, setIsRefreshing] = useState(false);
    const [lastUpdated, setLastUpdated] = useState<Date | null>(null);
    const [refreshTrigger, setRefreshTrigger] = useState(0);

    const user = useAuthStore((state: any) => state.user);
    const isSchoolUser = ["SCHOOL_ADMIN", "SECRETARY", "READER"].includes(user?.role);
    const isSuperAdmin = user?.role === "SUPER_ADMIN";
    const schoolLayoutStorageKey = user?.id ? `linguamanager-school-dashboard:${user.id}` : null;

    useEffect(() => { setMounted(true); }, []);

    useEffect(() => {
        if (!mounted || !isSchoolUser || !schoolLayoutStorageKey) return;

        const savedLayout = window.localStorage.getItem(schoolLayoutStorageKey);
        if (!savedLayout) return;

        try {
            setSchoolLayout({
                ...SCHOOL_DASHBOARD_LAYOUT_DEFAULT,
                ...JSON.parse(savedLayout),
            });
        } catch {
            setSchoolLayout(SCHOOL_DASHBOARD_LAYOUT_DEFAULT);
        }
    }, [isSchoolUser, mounted, schoolLayoutStorageKey]);

    useEffect(() => {
        if (!mounted || !isSchoolUser || !schoolLayoutStorageKey) return;
        window.localStorage.setItem(schoolLayoutStorageKey, JSON.stringify(schoolLayout));
    }, [isSchoolUser, mounted, schoolLayout, schoolLayoutStorageKey]);

    useEffect(() => {
        const fetchStats = async (isManual = false) => {
            try {
                if (isManual) setIsRefreshing(true);
                else setLoading(true);
                if (isSchoolUser) {
                    const r = await api.get(`/dashboard/school/stats?period=${period}`);
                    setStats(r.data);
                    setLastUpdated(new Date(r.data?.updatedAt || Date.now()));
                } else if (isSuperAdmin) {
                    const [statsResult, alertsResult] = await Promise.allSettled([
                        api.get(`/dashboard/superadmin/stats?period=${period}`),
                        api.get("/dashboard/superadmin/alerts"),
                    ]);

                    if (statsResult.status === "fulfilled") {
                        setStats(statsResult.value.data);
                    }

                    if (alertsResult.status === "fulfilled") {
                        setAlertCenter(alertsResult.value.data);
                    }

                    if (statsResult.status === "rejected" && alertsResult.status === "rejected") {
                        throw statsResult.reason;
                    }

                    setLastUpdated(
                        new Date(
                            alertsResult.status === "fulfilled"
                                ? alertsResult.value.data?.updatedAt || Date.now()
                                : statsResult.status === "fulfilled"
                                    ? statsResult.value.data?.updatedAt || Date.now()
                                    : Date.now(),
                        ),
                    );
                }
            } catch (e) {
                console.error("Erreur stats:", e);
            } finally {
                setLoading(false);
                setIsRefreshing(false);
            }
        };
        if (mounted && user) fetchStats(refreshTrigger > 0);

        let interval: any;
        if (mounted && user && isSuperAdmin) {
            interval = setInterval(() => {
                fetchStats(false);
            }, 60000);
        }

        return () => {
            if (interval) clearInterval(interval);
        };
    }, [user, isSchoolUser, isSuperAdmin, mounted, period, refreshTrigger]);

    if (!mounted) return null;
    if (loading && !stats) {
        return (
            <div className="p-8 space-y-8">
                <Skeleton className="h-10 w-64" />
                <div className="grid gap-6 md:grid-cols-4">
                    {Array.from({ length: 8 }).map((_, i) => (
                        <Skeleton key={i} className="h-32 rounded-xl" />
                    ))}
                </div>
            </div>
        );
    }

    const handleExportPDF = async () => {
        try {
            const response = await api.get("/exports/revenue/pdf", { responseType: "blob" });
            const url = window.URL.createObjectURL(new Blob([response.data]));
            const link = document.createElement("a");
            link.href = url;
            link.setAttribute("download", `rapport_revenus_${new Date().toISOString().split('T')[0]}.pdf`);
            document.body.appendChild(link);
            link.click();
            link.remove();
        } catch (e) {
            console.error("Export PDF failed:", e);
        }
    };

    // â”€â”€â”€ SCHOOL USER VIEW â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
    if (isSchoolUser) {
        return (
            <div className="space-y-8 animate-in fade-in duration-500">
                <div className="flex flex-col md:flex-row justify-between items-start md:items-end gap-4">
                    <div>
                        <Badge variant="outline" className="mb-2 border-indigo-200 text-indigo-600 bg-indigo-50/50">
                            {stats?.kpis?.subscription?.plan} â€¢ {stats?.kpis?.subscription?.status === 'ACTIVE' ? 'Actif' : 'Essai'}
                        </Badge>
                        <h2 className="text-3xl font-bold text-slate-900">Tableau de bord École</h2>
                        <p className="text-slate-500 mt-1">Vue d'ensemble de vos activités et performances.</p>
                    </div>
                    
                    <div className="flex items-center gap-3">
                        <div className="flex bg-white border border-slate-200 rounded-lg p-1 shadow-sm">
                            {["7d", "30d", "90d", "12m"].map((p) => (
                                <button
                                    key={p}
                                    onClick={() => setPeriod(p)}
                                    className={`px-3 py-1.5 text-xs font-medium rounded-md transition-all ${period === p ? "bg-indigo-600 text-white shadow-sm" : "text-slate-500 hover:text-slate-900"}`}
                                >
                                    {p === "7d" ? "7J" : p === "30d" ? "30J" : p === "90d" ? "3M" : "12M"}
                                </button>
                            ))}
                        </div>
                        <Button variant="outline" size="icon" className="h-10 w-10 border-slate-200" onClick={() => setIsLayoutOpen(true)}>
                            <Settings size={18} className="text-slate-500" />
                        </Button>
                    </div>
                </div>

                {/* KPI Cards - 6 specific cards */}
                {schoolLayout.showKpis && (
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
                    <KPICard 
                        title="Élèves Actifs" 
                        value={stats?.kpis?.activeStudents?.value ?? 0} 
                        icon={Users} 
                        color="bg-indigo-50 text-indigo-600" 
                        sub={`${stats?.kpis?.activeStudents?.variation >= 0 ? 'â†—ï¸ +' : 'â†˜ï¸ '}${stats?.kpis?.activeStudents?.variation}% vs mois dernier`}
                        link="/dashboard/students?status=ACTIVE"
                    />
                    <KPICard 
                        title="Nlles Inscriptions" 
                        value={stats?.kpis?.newEnrollments?.value ?? 0} 
                        icon={Activity} 
                        color="bg-emerald-50 text-emerald-600" 
                        sub={`${stats?.kpis?.newEnrollments?.variation >= 0 ? 'â†—ï¸ +' : 'â†˜ï¸ '}${stats?.kpis?.newEnrollments?.variation}% vs mois dernier`}
                        link="/dashboard/enrollments"
                    />
                    <KPICard 
                        title="Revenus Encaissés" 
                        value={`${(stats?.kpis?.revenueCollected?.value ?? 0).toLocaleString()} F`} 
                        icon={CreditCard} 
                        color="bg-violet-50 text-violet-600" 
                        sub={`${stats?.kpis?.revenueCollected?.variation >= 0 ? 'â†—ï¸ +' : 'â†˜ï¸ '}${stats?.kpis?.revenueCollected?.variation}%`}
                    />
                    <KPICard 
                        title="Reste à Encaisser" 
                        value={`${(stats?.kpis?.balanceToCollect?.value ?? 0).toLocaleString()} F`} 
                        icon={AlertTriangle} 
                        color={stats?.kpis?.balanceToCollect?.value > 500000 ? "bg-red-50 text-red-600" : "bg-amber-50 text-amber-600"} 
                        sub="Total impayés"
                    />
                    <KPICard 
                        title="Abonnement" 
                        value={stats?.kpis?.subscription?.plan} 
                        icon={Zap} 
                        color="bg-rose-50 text-rose-600" 
                        sub={`${stats?.kpis?.subscription?.daysLeft} jours restants`}
                        link="/dashboard/subscription"
                    />
                    <KPICard 
                        title="Activité" 
                        value={stats?.charts?.dailyActivity?.slice(-1)[0]?.enrollments || 0} 
                        icon={LineChart} 
                        color="bg-sky-50 text-sky-600" 
                        sub="Inscriptions aujourd'hui"
                    />
                </div>
                )}

                {schoolLayout.showFinance && (
                <div className="grid gap-6 lg:grid-cols-3">
                    {/* Primary Revenue Chart */}
                    <Card className="lg:col-span-2 border-slate-200 shadow-sm overflow-hidden bg-white">
                        <CardHeader className="flex flex-row items-center justify-between pb-2 border-b border-slate-50">
                            <CardTitle className="text-base font-semibold flex items-center gap-2">
                                <BarChart3 size={18} className="text-indigo-500" /> Évolution Mensuelle des Revenus
                            </CardTitle>
                            <Button variant="ghost" size="sm" className="h-8 text-xs text-indigo-600 hover:text-indigo-700 hover:bg-indigo-50">
                                <Download size={14} className="mr-1.5" /> Exporter
                            </Button>
                        </CardHeader>
                        <CardContent className="pt-6">
                            {stats?.charts?.revenueHistory?.length > 0 ? (
                                <ResponsiveContainer width="100%" height={300}>
                                    <ReLineChart data={stats.charts.revenueHistory}>
                                        <defs>
                                            <linearGradient id="colorRevenue" x1="0" y1="0" x2="0" y2="1">
                                                <stop offset="5%" stopColor="#6366f1" stopOpacity={0.1}/>
                                                <stop offset="95%" stopColor="#6366f1" stopOpacity={0}/>
                                            </linearGradient>
                                        </defs>
                                        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                                        <XAxis 
                                            dataKey="month" 
                                            tick={{ fontSize: 11, fill: '#64748b' }} 
                                            axisLine={false}
                                            tickLine={false}
                                            dy={10}
                                        />
                                        <YAxis 
                                            tick={{ fontSize: 11, fill: '#64748b' }} 
                                            axisLine={false}
                                            tickLine={false}
                                            tickFormatter={(v) => v >= 1000 ? `${v/1000}k` : v}
                                        />
                                        <Tooltip 
                                            contentStyle={{ borderRadius: '8px', border: 'none', boxShadow: '0 4px 12px rgba(0,0,0,0.1)' }}
                                            formatter={(v: any) => [`${Number(v).toLocaleString()} F`, "Revenu"]} 
                                        />
                                        <Line 
                                            type="monotone" 
                                            dataKey="revenue" 
                                            stroke="#6366f1" 
                                            strokeWidth={3} 
                                            dot={{ r: 4, fill: '#6366f1', strokeWidth: 2, stroke: '#fff' }}
                                            activeDot={{ r: 6, strokeWidth: 0 }}
                                        />
                                    </ReLineChart>
                                </ResponsiveContainer>
                            ) : (
                                <div className="h-[300px] flex items-center justify-center text-slate-400 text-sm">Aucune donnée de revenus</div>
                            )}
                        </CardContent>
                    </Card>

                    {/* Quick Actions Panel */}
                    <Card className="border-slate-200 shadow-sm bg-white overflow-hidden">
                        <CardHeader className="pb-2 border-b border-slate-50">
                            <CardTitle className="text-base font-semibold flex items-center gap-2">
                                <Zap size={18} className="text-amber-500" /> Actions & Alertes
                            </CardTitle>
                        </CardHeader>
                        <CardContent className="p-0">
                            <div className="p-4 space-y-4">
                                {/* Alert */}
                                {stats?.kpis?.balanceToCollect?.value > 500000 && (
                                    <div className="bg-amber-50 border border-amber-200 rounded-lg p-3 flex gap-3">
                                        <AlertTriangle size={18} className="text-amber-600 shrink-0 mt-0.5" />
                                        <div>
                                            <p className="text-xs font-bold text-amber-900">Solde impayé élevé</p>
                                            <p className="text-[11px] text-amber-700 mt-0.5">Plus de 500k F sont en attente de collecte. Pensez aux rappels.</p>
                                        </div>
                                    </div>
                                )}

                                {/* Buttons */}
                                <div className="grid grid-cols-2 gap-3">
                                    <Button 
                                        variant="outline" 
                                        className="h-20 flex-col gap-2 border-slate-200 hover:border-indigo-200 hover:bg-indigo-50" 
                                        onClick={() => setIsWizardOpen(true)}
                                    >
                                        <Users size={20} className="text-indigo-600" />
                                        <span className="text-[11px] font-semibold">Nouvelle Inscription</span>
                                    </Button>
                                    <Button variant="outline" className="h-20 flex-col gap-2 border-slate-200 hover:border-emerald-200 hover:bg-emerald-50" asChild>
                                        <Link href="/dashboard/enrollments?filter=unpaid">
                                            <CreditCard size={20} className="text-emerald-600" />
                                            <span className="text-[11px] font-semibold">Encaisser Paiement</span>
                                        </Link>
                                    </Button>
                                    <Button variant="outline" className="h-20 flex-col gap-2 border-slate-200 hover:border-violet-200 hover:bg-violet-50 col-span-2" asChild>
                                        <Link href="/dashboard/reports">
                                            <FileText size={20} className="text-violet-600" />
                                            <span className="text-[11px] font-semibold">Exporter Rapports</span>
                                        </Link>
                                    </Button>
                                </div>

                                <div className="pt-2">
                                    <h4 className="text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-3">Sessions Actives</h4>
                                    <div className="space-y-3">
                                        {stats?.activeSessions?.map((session: any) => (
                                            <div key={session.id} className="flex items-center justify-between group">
                                                <div>
                                                    <p className="text-xs font-semibold text-slate-700">{session.name}</p>
                                                    <p className="text-[10px] text-slate-400">{session._count?.enrollments || 0} élèves inscrits</p>
                                                </div>
                                                <Badge variant="secondary" className="text-[10px] bg-indigo-50 text-indigo-700 border-none group-hover:bg-indigo-100 transition-colors">
                                                    En cours
                                                </Badge>
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            </div>
                            <div className="p-3 border-t bg-slate-50/50 mt-2">
                                <Button variant="link" size="sm" className="h-auto p-0 text-xs text-indigo-600 font-bold" asChild>
                                    <Link href="/dashboard/sessions">Gérer toutes les sessions <ArrowRight size={12} className="ml-1" /></Link>
                                </Button>
                            </div>
                        </CardContent>
                    </Card>
                </div>
                )}

                {schoolLayout.showAcademic && (
                <div className="grid gap-6 lg:grid-cols-3">
                    {/* Language Distribution */}
                    <Card className="border-slate-200 shadow-sm bg-white">
                        <CardHeader className="pb-2 border-b border-slate-50">
                            <CardTitle className="text-base font-semibold flex items-center gap-2">
                                <PieChart size={18} className="text-violet-500" /> Répartition par Langue
                            </CardTitle>
                        </CardHeader>
                        <CardContent className="pt-4">
                            {stats?.charts?.languageDistribution?.length > 0 ? (
                                <ResponsiveContainer width="100%" height={250}>
                                    <RePieChart>
                                        <Pie 
                                            data={stats.charts.languageDistribution} 
                                            cx="50%" cy="50%" 
                                            innerRadius={60} outerRadius={80} 
                                            paddingAngle={5} 
                                            dataKey="value" 
                                            nameKey="name"
                                            stroke="none"
                                        >
                                            {stats.charts.languageDistribution.map((_: any, index: number) => (
                                                <Cell key={index} fill={COLORS[index % COLORS.length]} />
                                            ))}
                                        </Pie>
                                        <Legend verticalAlign="bottom" height={36} iconType="circle" />
                                        <Tooltip />
                                    </RePieChart>
                                </ResponsiveContainer>
                            ) : (
                                <div className="h-[250px] flex items-center justify-center text-slate-400 text-sm">Aucune donnée</div>
                            )}
                        </CardContent>
                    </Card>

                    {/* Level Distribution */}
                    <Card className="lg:col-span-2 border-slate-200 shadow-sm bg-white">
                        <CardHeader className="pb-2 border-b border-slate-50">
                            <CardTitle className="text-base font-semibold flex items-center gap-2">
                                <BarChart3 size={18} className="text-sky-500" /> Inscriptions Mensuelles
                            </CardTitle>
                        </CardHeader>
                        <CardContent className="pt-6">
                            {stats?.charts?.enrollmentHistory?.length > 0 ? (
                                <ResponsiveContainer width="100%" height={250}>
                                    <BarChart data={stats.charts.enrollmentHistory}>
                                        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                                        <XAxis dataKey="month" tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} dy={10} />
                                        <YAxis tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} />
                                        <Tooltip cursor={{ fill: '#f8fafc' }} />
                                        <Bar dataKey="count" fill="#0ea5e9" radius={[4, 4, 0, 0]} />
                                    </BarChart>
                                </ResponsiveContainer>
                            ) : (
                                <div className="h-[250px] flex items-center justify-center text-slate-400 text-sm">Aucune donnée</div>
                            )}
                        </CardContent>
                    </Card>
                </div>
                )}

                {/* Teacher Distribution Chart */}
                {schoolLayout.showTeachers && stats?.charts?.teacherDistribution?.length > 0 && (
                    <Card className="border-slate-200 shadow-sm bg-white">
                        <CardHeader className="pb-2 border-b border-slate-50">
                            <CardTitle className="text-base font-semibold flex items-center gap-2">
                                <Users size={18} className="text-rose-500" /> Répartition par Enseignant
                            </CardTitle>
                        </CardHeader>
                        <CardContent className="pt-6">
                            <ResponsiveContainer width="100%" height={Math.max(180, stats.charts.teacherDistribution.length * 40)}>
                                <BarChart data={stats.charts.teacherDistribution} layout="vertical">
                                    <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#f1f5f9" />
                                    <XAxis type="number" tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} allowDecimals={false} />
                                    <YAxis type="category" dataKey="name" tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} width={110} />
                                    <Tooltip
                                        contentStyle={{ borderRadius: '8px', border: 'none', boxShadow: '0 4px 12px rgba(0,0,0,0.1)' }}
                                        formatter={(v: any) => [v, 'Étudiants']}
                                    />
                                    <Bar dataKey="value" fill="#f43f5e" radius={[0, 4, 4, 0]} />
                                </BarChart>
                            </ResponsiveContainer>
                        </CardContent>
                    </Card>
                )}
                
                <Dialog open={isLayoutOpen} onOpenChange={setIsLayoutOpen}>
                    <DialogContent>
                        <DialogHeader>
                            <DialogTitle>Personnaliser le dashboard</DialogTitle>
                            <DialogDescription>
                                La configuration est enregistree localement pour votre compte.
                            </DialogDescription>
                        </DialogHeader>
                        <div className="space-y-4">
                            {[
                                { key: "showKpis", label: "Afficher les KPI principaux" },
                                { key: "showFinance", label: "Afficher revenus et actions" },
                                { key: "showAcademic", label: "Afficher langues et inscriptions" },
                                { key: "showTeachers", label: "Afficher la repartition enseignants" },
                            ].map((item) => (
                                <div key={item.key} className="flex items-center justify-between rounded-lg border border-slate-200 p-4">
                                    <Label className="text-sm font-medium text-slate-800">{item.label}</Label>
                                    <Switch
                                        checked={schoolLayout[item.key as keyof typeof schoolLayout]}
                                        onCheckedChange={(checked) =>
                                            setSchoolLayout((current) => ({
                                                ...current,
                                                [item.key]: checked,
                                            }))
                                        }
                                    />
                                </div>
                            ))}
                            <div className="flex justify-end">
                                <Button variant="outline" onClick={() => setSchoolLayout(SCHOOL_DASHBOARD_LAYOUT_DEFAULT)}>
                                    Reinitialiser
                                </Button>
                            </div>
                        </div>
                    </DialogContent>
                </Dialog>

                <EnrollmentWizard 
                    open={isWizardOpen} 
                    onOpenChange={setIsWizardOpen} 
                    onSuccess={() => {
                        window.location.reload();
                    }}
                />
            </div>
        );
    }


    const alertSummary = alertCenter?.summary || {};
    const systemHealthAlert = alertCenter?.sections?.systemHealth?.[0] || null;
    const expiringSubscriptionAlerts =
        alertCenter?.sections?.subscriptions?.filter((item: any) => item?.title === "Abonnement proche de l expiration") ||
        [];
    const urgentRenewalAlerts =
        alertCenter?.sections?.subscriptions?.filter((item: any) => item?.title === "Demande de renouvellement non traitee") ||
        [];
    const supportAlertPreview = alertCenter?.sections?.support?.slice(0, 3) || [];

    // â”€â”€â”€ SUPER ADMIN VIEW â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
    return (
        <div className="space-y-8">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div>
                    <h2 className="text-3xl font-bold text-slate-900">Tableau de bord Super Admin</h2>
                    <p className="text-slate-500 mt-1">Vue d'ensemble de la plateforme LinguaManager</p>
                </div>
                <div className="flex items-center gap-3">
                    {lastUpdated && (
                        <span className="text-[10px] text-slate-400 font-medium hidden md:block">
                            Mis à jour à {lastUpdated.toLocaleTimeString()}
                        </span>
                    )}
                    <Button 
                        variant="outline" 
                        size="icon" 
                        className={`h-10 w-10 ${isRefreshing ? "animate-spin" : ""}`}
                        onClick={() => setRefreshTrigger(prev => prev + 1)}
                        disabled={isRefreshing}
                    >
                        <RefreshCcw size={16} className="text-slate-500" />
                    </Button>
                    <div className="flex bg-white border border-slate-200 rounded-lg p-1 shadow-sm h-10 items-center">
                        {["7d", "30d", "90d", "12m"].map((p) => (
                            <button
                                key={p}
                                onClick={() => setPeriod(p)}
                                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-all ${period === p ? "bg-indigo-600 text-white shadow-sm" : "text-slate-500 hover:text-slate-900"}`}
                            >
                                {p === "7d" ? "7J" : p === "30d" ? "30J" : p === "90d" ? "3M" : "12M"}
                            </button>
                        ))}
                    </div>
                    <Button variant="outline" className="gap-2 h-10" onClick={handleExportPDF}>
                        <Download size={16} /> Rapport PDF
                    </Button>
                </div>
            </div>

            {/* Quick Actions Panel */}
            <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm">
                <h3 className="text-sm font-semibold text-slate-900 mb-4 flex items-center gap-2">
                    <Zap size={16} className="text-amber-500" /> Actions Rapides
                </h3>
                <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
                    <Button variant="outline" className="flex-col h-20 gap-2 border-dashed hover:border-indigo-300 hover:bg-indigo-50" asChild>
                        <Link href="/dashboard/schools">
                            <School size={20} className="text-indigo-600" />
                            <span className="text-xs">Nouvelle École</span>
                        </Link>
                    </Button>
                    <Button variant="outline" className="flex-col h-20 gap-2 border-dashed hover:border-violet-300 hover:bg-violet-50" asChild>
                        <Link href="/dashboard/notifications">
                            <Bell size={20} className="text-violet-600" />
                            <span className="text-xs">Notification Globale</span>
                        </Link>
                    </Button>
                    <Button variant="outline" className="flex-col h-20 gap-2 border-dashed hover:border-emerald-300 hover:bg-emerald-50" asChild>
                        <Link href="/dashboard/transactions">
                            <Download size={20} className="text-emerald-600" />
                            <span className="text-xs">Export System</span>
                        </Link>
                    </Button>
                    <Button variant="outline" className="flex-col h-20 gap-2 border-dashed hover:border-amber-300 hover:bg-amber-50" asChild>
                        <Link href="/dashboard/settings">
                            <Settings size={20} className="text-amber-600" />
                            <span className="text-xs">Paramètres</span>
                        </Link>
                    </Button>
                    <Button variant="outline" className="flex-col h-20 gap-2 border-dashed hover:border-red-300 hover:bg-red-50" asChild>
                        <Link href="/dashboard/audit-logs">
                            <History size={20} className="text-red-600" />
                            <span className="text-xs">Logs Audit</span>
                        </Link>
                    </Button>
                    <Button variant="outline" className="flex-col h-20 gap-2 border-dashed hover:border-rose-300 hover:bg-rose-50" asChild>
                        <Link href="/dashboard/alerts">
                            <AlertTriangle size={20} className="text-rose-600" />
                            <span className="text-xs">Centre alertes</span>
                        </Link>
                    </Button>
                </div>
            </div>

            {/* KPI Row 1 — Schools */}
            <div>
                <h3 className="text-sm font-semibold text-slate-500 uppercase tracking-wide mb-3">Écoles</h3>
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                    <KPICard title="Total des écoles" value={stats?.totalSchools} icon={School} color="bg-indigo-50 text-indigo-600"
                        sub={`+${stats?.newSchoolsThisMonth ?? 0} ce mois`} link="/dashboard/schools" stats={stats} />
                    <KPICard title="Écoles actives" value={stats?.activeSchools} icon={CheckCircle2} color="bg-emerald-50 text-emerald-600"
                        sub={`Taux d'occupation : ${stats?.occupancyRate ?? 0}%`} link="/dashboard/schools?status=ACTIVE" stats={stats} />
                    <KPICard title="En période d'essai" value={stats?.trialSchools} icon={Calendar} color="bg-amber-50 text-amber-600"
                        sub="Essai PREMIUM 7 jours" link="/dashboard/schools?status=TRIAL" stats={stats} />
                    <KPICard title="Expirées / Suspendues" value={stats?.expiredSuspendedSchools} icon={AlertTriangle} color="bg-red-50 text-red-600"
                        link="/dashboard/schools?status=EXPIRED" stats={stats} />
                </div>
            </div>

            {/* KPI Row 2 — Finance */}
            <div>
                <h3 className="text-sm font-semibold text-slate-500 uppercase tracking-wide mb-3">Finances & Activité</h3>
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
                    <KPICard title="Chiffre d'affaires Validé" value={`${(stats?.validatedRevenue ?? 0).toLocaleString('fr-CM')} FCFA`} icon={CheckCircle2} color="bg-emerald-50 text-emerald-600" sub="Transactions confirmées" stats={stats} />
                    <KPICard title="En attente de validation" value={`${(stats?.pendingRevenue ?? 0).toLocaleString('fr-CM')} FCFA`} icon={Clock} color="bg-amber-50 text-amber-600" sub={`${stats?.pendingRequests ?? 0} demandes`} stats={stats} />
                    <KPICard title="Revenu du mois" value={`${(stats?.revenueThisMonth ?? 0).toLocaleString('fr-CM')} FCFA`} icon={CreditCard} color="bg-violet-50 text-violet-600" stats={stats} />
                    <KPICard title="Transactions Échouées" value={stats?.failedTransactions ?? 0} icon={AlertTriangle} color="bg-red-50 text-red-600" sub="Échecs de paiement" link="/dashboard/transactions?status=FAILED" stats={stats} />
                    <KPICard title="Total étudiants" value={stats?.totalStudents} icon={Users} color="bg-sky-50 text-sky-600" sub={`${stats?.activeStudents ?? 0} actifs`} stats={stats} />
                </div>
            </div>

            {/* KPI Row 3 — SaaS Metrics */}
            <div>
                <h3 className="text-sm font-semibold text-slate-500 uppercase tracking-wide mb-3">Métriques SaaS</h3>
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                    <KPICard title="MRR (Revenu Mensuel Récurrent)" value={`${(stats?.mrr ?? 0).toLocaleString('fr-CM')} FCFA`} icon={TrendingUp} color="bg-indigo-50 text-indigo-600" sub={`Variation: ${stats?.mrrVariation > 0 ? '+' : ''}${stats?.mrrVariation ?? 0}% par rapport au mois dernier`} stats={stats} />
                    <KPICard title="ARR (Revenu Annuel Récurrent)" value={`${(stats?.arr ?? 0).toLocaleString('fr-CM')} FCFA`} icon={BarChart3} color="bg-violet-50 text-violet-600" sub="Projection annuelle" stats={stats} />
                    <KPICard title="Taux de Churn (Désabonnements)" value={`${stats?.churnRate ?? 0}%`} icon={Activity} color="bg-red-50 text-red-600" sub={`${stats?.churnThisMonth ?? 0} écoles ont expiré ce mois`} stats={stats} />
                </div>
            </div>

            <div>
                <div className="flex items-center justify-between mb-3">
                    <h3 className="text-sm font-semibold text-slate-500 uppercase tracking-wide">Centre alertes</h3>
                    <Link href="/dashboard/alerts" className="text-xs font-semibold text-indigo-600 hover:text-indigo-700">
                        Voir tout
                    </Link>
                </div>
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                    <KPICard
                        title="Alertes critiques"
                        value={alertSummary?.critical ?? 0}
                        icon={AlertTriangle}
                        color="bg-red-50 text-red-600"
                        sub={`${alertSummary?.healthStatus || "UP"} cotes systeme`}
                        link="/dashboard/alerts"
                        stats={stats}
                    />
                    <KPICard
                        title="Alertes warning"
                        value={alertSummary?.warning ?? 0}
                        icon={Clock}
                        color="bg-amber-50 text-amber-600"
                        sub={`${alertSummary?.failedTaskCount ?? 0} taches a verifier`}
                        link="/dashboard/alerts"
                        stats={stats}
                    />
                    <KPICard
                        title="Support prioritaire"
                        value={alertSummary?.criticalSupportCount ?? 0}
                        icon={Bell}
                        color="bg-rose-50 text-rose-600"
                        sub="Tickets ouverts depuis plus de 3h"
                        link="/dashboard/support"
                        stats={stats}
                    />
                    <KPICard
                        title="Notif systeme"
                        value={alertSummary?.unreadNotificationCount ?? 0}
                        icon={History}
                        color="bg-sky-50 text-sky-600"
                        sub={`${alertSummary?.expiringSchoolsCount ?? 0} expirations proches`}
                        link="/dashboard/notifications"
                        stats={stats}
                    />
                </div>
            </div>

            {/* Charts */}
            <div className="grid gap-6 lg:grid-cols-3">
                <Card className="lg:col-span-2 border-slate-200 shadow-sm">
                    <CardHeader className="pb-2">
                        <CardTitle className="text-base font-semibold flex items-center gap-2">
                            <BarChart3 size={18} className="text-indigo-500" /> Revenus mensuels (12 mois)
                        </CardTitle>
                    </CardHeader>
                    <CardContent>
                        {stats?.charts?.monthlyRevenue?.length > 0 ? (
                            <ResponsiveContainer width="100%" height={220}>
                                <BarChart data={stats.charts.monthlyRevenue}>
                                    <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
                                    <XAxis dataKey="month" tick={{ fontSize: 11 }} />
                                    <YAxis tick={{ fontSize: 11 }} tickFormatter={v => v === 0 ? "0" : `${(v / 1000).toFixed(0)}k`} />
                                    <Tooltip formatter={(v: any) => [`${Number(v).toLocaleString()} FCFA`, "Revenus"]} />
                                    <Bar dataKey="revenue" fill="#6366f1" radius={[4, 4, 0, 0]} />
                                </BarChart>
                            </ResponsiveContainer>
                        ) : (
                            <div className="h-48 flex items-center justify-center text-slate-400 text-sm">Aucune donnée de revenus</div>
                        )}
                    </CardContent>
                </Card>

                <Card className="border-slate-200 shadow-sm">
                    <CardHeader className="pb-2">
                        <CardTitle className="text-base font-semibold flex items-center gap-2">
                            <PieChart size={18} className="text-violet-500" /> Répartition par plan
                        </CardTitle>
                    </CardHeader>
                    <CardContent>
                        {stats?.charts?.planDistribution?.some((p: any) => p.value > 0) ? (
                            <ResponsiveContainer width="100%" height={220}>
                                <RePieChart>
                                    <Pie data={stats.charts.planDistribution} cx="50%" cy="50%" innerRadius={50} outerRadius={80} paddingAngle={3} dataKey="value" nameKey="name">
                                        {stats.charts.planDistribution.map((_: any, index: number) => (
                                            <Cell key={index} fill={COLORS[index % COLORS.length]} />
                                        ))}
                                    </Pie>
                                    <Legend formatter={(v) => <span className="text-xs text-slate-600">{v}</span>} />
                                    <Tooltip formatter={(v: any, n: any) => [v, n]} />
                                </RePieChart>
                            </ResponsiveContainer>
                        ) : (
                            <div className="h-48 flex items-center justify-center text-slate-400 text-sm">Aucune école enregistrée</div>
                        )}
                    </CardContent>
                </Card>
            </div>

            {/* Line Chart — Signups */}
            <Card className="border-slate-200 shadow-sm">
                <CardHeader className="pb-2">
                    <CardTitle className="text-base font-semibold flex items-center gap-2">
                        <LineChart size={18} className="text-sky-500" /> Évolution des inscriptions d'écoles (12 mois)
                    </CardTitle>
                </CardHeader>
                <CardContent>
                    {stats?.charts?.monthlySignups?.length > 0 ? (
                        <ResponsiveContainer width="100%" height={180}>
                            <ReLineChart data={stats.charts.monthlySignups}>
                                <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
                                <XAxis dataKey="month" tick={{ fontSize: 11 }} />
                                <YAxis tick={{ fontSize: 11 }} allowDecimals={false} />
                                <Tooltip formatter={(v: any) => [v, "Nouvelles écoles"]} />
                                <Line type="monotone" dataKey="schools" stroke="#0ea5e9" strokeWidth={2} dot={{ r: 3 }} activeDot={{ r: 5 }} />
                            </ReLineChart>
                        </ResponsiveContainer>
                    ) : (
                        <div className="h-32 flex items-center justify-center text-slate-400 text-sm">Aucune donnée</div>
                    )}
                </CardContent>
            </Card>

            {/* Alerts + Activity */}
            <div className="grid gap-6 lg:grid-cols-2">
                <div className="flex flex-col gap-6">
                    <Card className="border-slate-200 shadow-sm transition-all hover:border-indigo-200">
                        <CardHeader className="pb-2 border-b border-slate-100 bg-slate-50/50">
                            <CardTitle className="text-base font-semibold flex items-center gap-2">
                                <Bell size={16} className="text-indigo-500" /> Sante systeme
                            </CardTitle>
                        </CardHeader>
                        <CardContent className="pt-3">
                            {!systemHealthAlert ? (
                                <p className="text-sm text-slate-400">Aucune alerte systeme active. Les services surveilles sont stables.</p>
                            ) : (
                                <div className="space-y-3">
                                    <div className="flex items-start justify-between gap-3 rounded-lg border border-slate-100 p-3">
                                        <div>
                                            <div className="flex items-center gap-2">
                                                <p className="text-sm font-semibold text-slate-800">{systemHealthAlert.title}</p>
                                                <Badge className={`text-[10px] ${getAlertSeverityStyles(systemHealthAlert.severity)}`}>
                                                    {getAlertSeverityLabel(systemHealthAlert.severity)}
                                                </Badge>
                                            </div>
                                            <p className="text-xs text-slate-500 mt-1">{systemHealthAlert.message}</p>
                                        </div>
                                        <Link href={systemHealthAlert.href || "/dashboard/monitoring"}>
                                            <Button size="sm" variant="outline" className="h-7 text-xs">Voir</Button>
                                        </Link>
                                    </div>
                                    <div className="flex items-center justify-between text-xs text-slate-500">
                                        <span>Etat global: <strong>{alertSummary?.healthStatus || "UP"}</strong></span>
                                        <Link href="/dashboard/monitoring" className="font-semibold text-indigo-600 hover:text-indigo-700">
                                            Ouvrir monitoring
                                        </Link>
                                    </div>
                                </div>
                            )}
                        </CardContent>
                    </Card>

                    <Card className="border-slate-200 shadow-sm transition-all hover:border-amber-200">
                        <CardHeader className="pb-2 border-b border-slate-100 bg-slate-50/50">
                            <CardTitle className="text-base font-semibold flex items-center gap-2">
                                <AlertTriangle size={16} className="text-amber-500" /> Expirations dans 5 jours
                            </CardTitle>
                        </CardHeader>
                        <CardContent className="pt-3">
                            {!expiringSubscriptionAlerts.length ? (
                                <p className="text-sm text-slate-400">Aucune ecole n expire dans les 5 prochains jours.</p>
                            ) : (
                                <div className="space-y-2">
                                    {expiringSubscriptionAlerts.map((item: any) => (
                                        <div key={item.id} className="flex items-center justify-between py-2 border-b border-slate-50 last:border-0">
                                            <div>
                                                <div className="flex items-center gap-2">
                                                    <p className="text-sm font-medium text-slate-800">{item.metadata?.schoolName || "Ecole"}</p>
                                                    <Badge className={`text-[10px] ${getAlertSeverityStyles(item.severity)}`}>
                                                        {getAlertSeverityLabel(item.severity)}
                                                    </Badge>
                                                </div>
                                                <p className="text-xs text-slate-400">
                                                    {item.message}
                                                </p>
                                            </div>
                                            <Link href={item.href || "/dashboard/subscriptions"}><Button size="sm" variant="outline" className="h-7 text-xs">Voir</Button></Link>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </CardContent>
                    </Card>

                    <Card className="border-slate-200 shadow-sm transition-all hover:border-red-200">
                        <CardHeader className="pb-2 border-b border-slate-100 bg-slate-50/50">
                            <CardTitle className="text-base font-semibold flex items-center gap-2">
                                <Clock size={16} className="text-red-500" /> Demandes urgentes (+24h)
                            </CardTitle>
                        </CardHeader>
                        <CardContent className="pt-3">
                            {!urgentRenewalAlerts.length ? (
                                <p className="text-sm text-slate-400">Aucune demande en attente depuis plus de 24h.</p>
                            ) : (
                                <div className="space-y-2">
                                    {urgentRenewalAlerts.map((item: any) => (
                                        <div key={item.id} className="flex items-center justify-between py-2 border-b border-slate-50 last:border-0">
                                            <div>
                                                <div className="flex items-center gap-2">
                                                    <p className="text-sm font-medium text-slate-800">{item.metadata?.schoolName || "Demande"}</p>
                                                    <Badge className={`text-[10px] ${getAlertSeverityStyles(item.severity)}`}>
                                                        {getAlertSeverityLabel(item.severity)}
                                                    </Badge>
                                                </div>
                                                <p className="text-xs text-slate-400">
                                                    {item.message}
                                                </p>
                                            </div>
                                            <Link href={item.href || "/dashboard/renewal-requests"}><Button size="sm" variant="outline" className="h-7 text-xs border-red-200 text-red-600 hover:bg-red-50">Traiter</Button></Link>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </CardContent>
                    </Card>

                    <Card className="border-slate-200 shadow-sm transition-all hover:border-rose-200">
                        <CardHeader className="pb-2 border-b border-slate-100 bg-slate-50/50">
                            <CardTitle className="text-base font-semibold flex items-center gap-2">
                                <Bell size={16} className="text-rose-500" /> Support prioritaire
                            </CardTitle>
                        </CardHeader>
                        <CardContent className="pt-3">
                            {!supportAlertPreview.length ? (
                                <p className="text-sm text-slate-400">Aucun ticket critique ou high bloque depuis plus de 3h.</p>
                            ) : (
                                <div className="space-y-2">
                                    {supportAlertPreview.map((item: any) => (
                                        <div key={item.id} className="flex items-center justify-between py-2 border-b border-slate-50 last:border-0">
                                            <div>
                                                <div className="flex items-center gap-2">
                                                    <p className="text-sm font-medium text-slate-800">{item.title}</p>
                                                    <Badge className={`text-[10px] ${getAlertSeverityStyles(item.severity)}`}>
                                                        {getAlertSeverityLabel(item.severity)}
                                                    </Badge>
                                                </div>
                                                <p className="text-xs text-slate-400">{item.message}</p>
                                            </div>
                                            <Link href={item.href || "/dashboard/support"}>
                                                <Button size="sm" variant="outline" className="h-7 text-xs">Ouvrir</Button>
                                            </Link>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </CardContent>
                    </Card>
                </div>

                <Card className="border-slate-200 shadow-sm">
                    <CardHeader className="pb-2 border-b border-slate-100">
                        <CardTitle className="text-base font-semibold flex items-center gap-2">
                            <Activity size={16} className="text-indigo-500" /> Activité récente
                        </CardTitle>
                    </CardHeader>
                    <CardContent className="pt-3">
                        {!stats?.recentActivity?.length ? (
                            <p className="text-sm text-slate-400">Aucune activité récente</p>
                        ) : (
                            <div className="space-y-2">
                                {stats.recentActivity.slice(0, 8).map((log: any) => (
                                    <div key={log.id} className="flex items-start gap-3 py-1.5 border-b border-slate-50 last:border-0">
                                        <div className="w-1.5 h-1.5 rounded-full bg-indigo-400 mt-2 shrink-0" />
                                        <div className="flex-1 min-w-0">
                                            <p className="text-xs text-slate-700 truncate">
                                                <span className="font-medium">{log.userEmail}</span>{" Â· "}{log.action}
                                                {log.school?.name && <span className="text-slate-400"> ({log.school.name})</span>}
                                            </p>
                                        </div>
                                        <span className="text-xs text-slate-400 shrink-0"><RelativeTime date={log.createdAt} /></span>
                                    </div>
                                ))}
                            </div>
                        )}
                        <Link href="/dashboard/audit-logs" className="flex items-center gap-1 text-xs font-semibold text-indigo-600 hover:text-indigo-700 mt-3 transition-colors">
                            Voir tous les logs <ArrowRight size={12} />
                        </Link>
                    </CardContent>
                </Card>
            </div>
        </div>
    );
}
