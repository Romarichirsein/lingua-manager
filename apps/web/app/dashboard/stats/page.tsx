"use client";

import { useEffect, useState } from "react";
import {
    Activity,
    BarChart3,
    BookOpen,
    TrendingUp,
    Users,
    Wallet,
} from "lucide-react";
import {
    Area,
    AreaChart,
    Bar,
    BarChart,
    CartesianGrid,
    ResponsiveContainer,
    Tooltip,
    XAxis,
    YAxis,
} from "recharts";
import api from "@/lib/api";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

interface DashboardStats {
    kpis: {
        activeStudents: { value: number };
        newEnrollments: { value: number };
        revenueCollected: { value: number };
        balanceToCollect: { value: number };
    };
    charts: {
        revenueHistory: Array<{ month: string; revenue: number }>;
        enrollmentHistory: Array<{ month: string; count: number }>;
        dailyActivity: Array<{ day: string; students: number; enrollments: number; payments: number }>;
    };
}

function StatCard({
    title,
    value,
    icon: Icon,
    tint,
}: {
    title: string;
    value: string;
    icon: typeof Users;
    tint: string;
}) {
    return (
        <Card className="border-slate-200 shadow-sm">
            <CardContent className="flex items-center justify-between p-5">
                <div>
                    <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">{title}</p>
                    <p className="mt-1 text-2xl font-bold text-slate-900">{value}</p>
                </div>
                <div className={`flex h-11 w-11 items-center justify-center rounded-xl ${tint}`}>
                    <Icon className="h-5 w-5" />
                </div>
            </CardContent>
        </Card>
    );
}

export default function SchoolStatsPage() {
    const [stats, setStats] = useState<DashboardStats | null>(null);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        const fetchStats = async () => {
            try {
                setLoading(true);
                const response = await api.get("/dashboard/school/stats?period=30d");
                setStats(response.data);
            } finally {
                setLoading(false);
            }
        };

        fetchStats();
    }, []);

    return (
        <div className="space-y-6 p-6">
            <div>
                <h1 className="text-2xl font-bold text-slate-900">Statistiques ecole</h1>
                <p className="text-sm text-slate-500">Vue synthétique des indicateurs pédagogiques et financiers.</p>
            </div>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
                {loading ? (
                    Array.from({ length: 4 }).map((_, index) => <Skeleton key={index} className="h-28 w-full" />)
                ) : (
                    <>
                        <StatCard title="Eleves actifs" value={`${stats?.kpis.activeStudents.value ?? 0}`} icon={Users} tint="bg-indigo-50 text-indigo-600" />
                        <StatCard title="Nouvelles inscriptions" value={`${stats?.kpis.newEnrollments.value ?? 0}`} icon={BookOpen} tint="bg-blue-50 text-blue-600" />
                        <StatCard title="Revenus encaisses" value={`${(stats?.kpis.revenueCollected.value ?? 0).toLocaleString()} FCFA`} icon={Wallet} tint="bg-emerald-50 text-emerald-600" />
                        <StatCard title="Reste a encaisser" value={`${(stats?.kpis.balanceToCollect.value ?? 0).toLocaleString()} FCFA`} icon={TrendingUp} tint="bg-amber-50 text-amber-600" />
                    </>
                )}
            </div>

            <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
                <Card className="border-slate-200 shadow-sm">
                    <CardHeader className="border-b border-slate-100">
                        <CardTitle className="flex items-center gap-2 text-base">
                            <Wallet className="h-4 w-4 text-emerald-600" />
                            Revenus mensuels
                        </CardTitle>
                    </CardHeader>
                    <CardContent className="h-80 p-4">
                        {loading ? (
                            <Skeleton className="h-full w-full" />
                        ) : (
                            <ResponsiveContainer width="100%" height="100%">
                                <AreaChart data={stats?.charts.revenueHistory ?? []}>
                                    <defs>
                                        <linearGradient id="statsRevenue" x1="0" y1="0" x2="0" y2="1">
                                            <stop offset="5%" stopColor="#10b981" stopOpacity={0.35} />
                                            <stop offset="95%" stopColor="#10b981" stopOpacity={0.05} />
                                        </linearGradient>
                                    </defs>
                                    <CartesianGrid vertical={false} stroke="#e2e8f0" />
                                    <XAxis dataKey="month" />
                                    <YAxis />
                                    <Tooltip formatter={(value: number) => `${value.toLocaleString()} FCFA`} />
                                    <Area type="monotone" dataKey="revenue" stroke="#10b981" fill="url(#statsRevenue)" strokeWidth={2} />
                                </AreaChart>
                            </ResponsiveContainer>
                        )}
                    </CardContent>
                </Card>

                <Card className="border-slate-200 shadow-sm">
                    <CardHeader className="border-b border-slate-100">
                        <CardTitle className="flex items-center gap-2 text-base">
                            <BarChart3 className="h-4 w-4 text-blue-600" />
                            Inscriptions mensuelles
                        </CardTitle>
                    </CardHeader>
                    <CardContent className="h-80 p-4">
                        {loading ? (
                            <Skeleton className="h-full w-full" />
                        ) : (
                            <ResponsiveContainer width="100%" height="100%">
                                <BarChart data={stats?.charts.enrollmentHistory ?? []}>
                                    <CartesianGrid vertical={false} stroke="#e2e8f0" />
                                    <XAxis dataKey="month" />
                                    <YAxis />
                                    <Tooltip />
                                    <Bar dataKey="count" fill="#2563eb" radius={[8, 8, 0, 0]} />
                                </BarChart>
                            </ResponsiveContainer>
                        )}
                    </CardContent>
                </Card>
            </div>

            <Card className="border-slate-200 shadow-sm">
                <CardHeader className="border-b border-slate-100">
                    <CardTitle className="flex items-center gap-2 text-base">
                        <Activity className="h-4 w-4 text-violet-600" />
                        Activite journaliere
                    </CardTitle>
                </CardHeader>
                <CardContent className="h-80 p-4">
                    {loading ? (
                        <Skeleton className="h-full w-full" />
                    ) : (
                        <ResponsiveContainer width="100%" height="100%">
                            <BarChart data={stats?.charts.dailyActivity ?? []}>
                                <CartesianGrid vertical={false} stroke="#e2e8f0" />
                                <XAxis dataKey="day" tickFormatter={(value) => value.slice(5)} />
                                <YAxis />
                                <Tooltip />
                                <Bar dataKey="students" stackId="a" fill="#6366f1" radius={[6, 6, 0, 0]} />
                                <Bar dataKey="enrollments" stackId="a" fill="#0ea5e9" radius={[6, 6, 0, 0]} />
                                <Bar dataKey="payments" stackId="a" fill="#10b981" radius={[6, 6, 0, 0]} />
                            </BarChart>
                        </ResponsiveContainer>
                    )}
                </CardContent>
            </Card>
        </div>
    );
}
