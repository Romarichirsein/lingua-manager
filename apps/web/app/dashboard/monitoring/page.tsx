"use client";

import { useState, useEffect } from "react";
import api from "@/lib/api";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
    Activity,
    Database,
    Server,
    Zap,
    ShieldAlert,
    CheckCircle2,
    XCircle,
    RefreshCw,
    Clock,
    History,
    Search,
    Download
} from "lucide-react";
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow
} from "@/components/ui/table";
import { Input } from "@/components/ui/input";

interface HealthStatus {
    status?: string;
    database: "UP" | "DOWN";
    redis: "UP" | "DOWN";
    storage: "UP" | "DOWN" | "UNCONFIGURED";
    email?: "UP" | "DOWN" | "UNCONFIGURED";
    queues?: "UP" | "DOWN" | "DISABLED" | "UNCONFIGURED";
    timestamp: string;
}

interface SystemLog {
    id: string;
    action: string;
    actorType: string;
    level?: string;
    type?: string;
    userEmail: string;
    details: string;
    createdAt: string;
    school?: { name: string };
}

interface HttpEndpointMetric {
    routeKey: string;
    path: string;
    method: string;
    count: number;
    avgDurationMs: number;
    maxDurationMs: number;
    lastSeenAt: string;
    statuses: Record<string, number>;
}

interface HttpPerformancePayload {
    hours: number;
    slowThresholdMs: number;
    totals: {
        sampled: number;
        slow: number;
        clientErrors: number;
        serverErrors: number;
    };
    topSlowEndpoints: HttpEndpointMetric[];
    clientErrorEndpoints: HttpEndpointMetric[];
    serverErrorEndpoints: HttpEndpointMetric[];
    recentIncidents: Array<{
        id: string;
        routeKey: string;
        path: string;
        method: string;
        statusCode: number;
        durationMs: number;
        createdAt: string;
    }>;
}

export default function MonitoringPage() {
    const [health, setHealth] = useState<HealthStatus | null>(null);
    const [healthHistory, setHealthHistory] = useState<any[]>([]);
    const [metrics, setMetrics] = useState<any>(null);
    const [logs, setLogs] = useState<SystemLog[]>([]);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [searchTerm, setSearchTerm] = useState("");
    const [actorFilter, setActorFilter] = useState("all");
    const [levelFilter, setLevelFilter] = useState("all");
    const [typeFilter, setTypeFilter] = useState("all");

    const fetchData = async () => {
        try {
            setRefreshing(true);
            const params = new URLSearchParams();
            if (actorFilter !== "all") params.set("actor", actorFilter);
            if (levelFilter !== "all") params.set("level", levelFilter);
            if (typeFilter !== "all") params.set("type", typeFilter);
            if (searchTerm.trim()) params.set("search", searchTerm.trim());
            const logsUrl = `/monitoring/logs${params.toString() ? `?${params.toString()}` : ""}`;
            const [healthRes, metricsRes, logsRes, historyRes] = await Promise.all([
                api.get("/monitoring/health"),
                api.get("/monitoring/metrics"),
                api.get(logsUrl),
                api.get("/monitoring/health/history?limit=8"),
            ]);
            setHealth(healthRes.data);
            setMetrics(metricsRes.data);
            setLogs(logsRes.data);
            setHealthHistory(historyRes.data);
        } catch (error) {
            console.error("Error fetching monitoring data", error);
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    };

    useEffect(() => {
        fetchData();
        const interval = setInterval(fetchData, 60000); // Auto refresh every minute
        return () => clearInterval(interval);
    }, [actorFilter, levelFilter, typeFilter]);

    const exportLogs = async () => {
        try {
            const params = new URLSearchParams();
            params.set("format", "csv");
            if (actorFilter !== "all") params.set("actor", actorFilter);
            if (levelFilter !== "all") params.set("level", levelFilter);
            if (typeFilter !== "all") params.set("type", typeFilter);
            if (searchTerm.trim()) params.set("search", searchTerm.trim());
            const response = await api.get(`/monitoring/logs/export?${params.toString()}`, {
                responseType: "blob"
            });
            const url = window.URL.createObjectURL(new Blob([response.data]));
            const link = document.createElement("a");
            link.href = url;
            link.setAttribute("download", `monitoring-logs-${new Date().toISOString().slice(0, 10)}.csv`);
            document.body.appendChild(link);
            link.click();
            link.remove();
        } catch (error) {
            console.error("Error exporting monitoring logs", error);
        }
    };

    const getStatusBadge = (status: string) => {
        switch (status) {
            case "UP":
                return <Badge variant="outline" className="bg-emerald-100 text-emerald-700 border-0 flex gap-1"><CheckCircle2 size={12} /> Opérationnel</Badge>;
            case "DOWN":
                return <Badge variant="destructive" className="flex gap-1"><XCircle size={12} /> Hors service</Badge>;
            case "UNCONFIGURED":
                return <Badge variant="secondary" className="flex gap-1 text-slate-400 border-dashed border-slate-300">Non configuré</Badge>;
            default:
                return <Badge variant="secondary">{status}</Badge>;
        }
    };

    return (
        <div className="p-6 space-y-6">
            <div className="flex justify-between items-center">
                <div>
                    <h1 className="text-3xl font-bold tracking-tight">Monitoring Système</h1>
                    <p className="text-slate-500">Santé de l'infrastructure et journaux système en temps réel.</p>
                </div>
                <Button
                    variant="outline"
                    className="gap-2"
                    onClick={fetchData}
                    disabled={refreshing}
                >
                    <RefreshCw size={16} className={refreshing ? "animate-spin" : ""} />
                    Actualiser
                </Button>
            </div>

            <Card className="border-slate-200 shadow-sm">
                <CardContent className="pt-4 grid grid-cols-1 md:grid-cols-5 gap-3">
                    <select
                        className="h-9 border rounded-md px-2 text-sm"
                        value={actorFilter}
                        onChange={(e) => setActorFilter(e.target.value)}
                    >
                        <option value="all">Tous acteurs</option>
                        <option value="SYSTEM">SYSTEM</option>
                        <option value="CRON">CRON</option>
                        <option value="IMPERSONATION">IMPERSONATION</option>
                    </select>
                    <select
                        className="h-9 border rounded-md px-2 text-sm"
                        value={levelFilter}
                        onChange={(e) => setLevelFilter(e.target.value)}
                    >
                        <option value="all">Tous niveaux</option>
                        <option value="INFO">INFO</option>
                        <option value="WARNING">WARNING</option>
                        <option value="ERROR">ERROR</option>
                    </select>
                    <select
                        className="h-9 border rounded-md px-2 text-sm"
                        value={typeFilter}
                        onChange={(e) => setTypeFilter(e.target.value)}
                    >
                        <option value="all">Tous types</option>
                        <option value="SYSTEM">SYSTEM</option>
                        <option value="PAYMENT">PAYMENT</option>
                        <option value="WEBHOOK">WEBHOOK</option>
                        <option value="BACKUP">BACKUP</option>
                        <option value="AUTH">AUTH</option>
                        <option value="SUPPORT">SUPPORT</option>
                        <option value="BILLING">BILLING</option>
                        <option value="AUDIT">AUDIT</option>
                    </select>
                    <Input
                        placeholder="Recherche logs..."
                        className="h-9 text-sm"
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                        onKeyDown={(e) => e.key === "Enter" && fetchData()}
                    />
                    <Button variant="outline" className="gap-2" onClick={exportLogs}>
                        <Download size={14} /> Export CSV
                    </Button>
                </CardContent>
            </Card>

            {/* Health Cards */}
            <div className="grid gap-4 md:grid-cols-6">
                <Card className="relative overflow-hidden">
                    <CardHeader className="pb-2">
                        <CardTitle className="text-xs font-bold text-slate-500 uppercase flex items-center gap-2">
                            <Database size={14} className="text-indigo-500" /> Base de données
                        </CardTitle>
                    </CardHeader>
                    <CardContent>
                        <div className="flex items-center justify-between">
                            <span className="text-xl font-bold">PostgreSQL</span>
                            {loading ? <Badge variant="secondary" className="animate-pulse">Check...</Badge> : getStatusBadge(health?.database || "DOWN")}
                        </div>
                        <p className="text-[10px] text-slate-400 mt-2">Latence estimée : &lt; 5ms</p>
                    </CardContent>
                </Card>

                <Card>
                    <CardHeader className="pb-2">
                        <CardTitle className="text-xs font-bold text-slate-500 uppercase flex items-center gap-2">
                            <Zap size={14} className="text-amber-500" /> Cache & Files
                        </CardTitle>
                    </CardHeader>
                    <CardContent>
                        <div className="flex items-center justify-between">
                            <span className="text-xl font-bold">Redis (BullMQ)</span>
                            {loading ? <Badge variant="secondary" className="animate-pulse">Check...</Badge> : getStatusBadge(health?.redis || "DOWN")}
                        </div>
                        <p className="text-[10px] text-slate-400 mt-2">Utilisé pour les tâches asynchrones</p>
                    </CardContent>
                </Card>

                <Card>
                    <CardHeader className="pb-2">
                        <CardTitle className="text-xs font-bold text-slate-500 uppercase flex items-center gap-2">
                            <Server size={14} className="text-emerald-500" /> Serveur API
                        </CardTitle>
                    </CardHeader>
                    <CardContent>
                        <div className="flex items-center justify-between">
                            <span className="text-xl font-bold">NestJS</span>
                            <Badge variant="outline" className="bg-emerald-100 text-emerald-700 border-0 flex gap-1"><CheckCircle2 size={12} /> En ligne</Badge>
                        </div>
                        <p className="text-[10px] text-slate-400 mt-2">
                            Mémoire : {metrics?.memory?.heapUsed || 0}MB / {metrics?.memory?.heapTotal || 0}MB
                        </p>
                    </CardContent>
                </Card>

                <Card>
                    <CardHeader className="pb-2">
                        <CardTitle className="text-xs font-bold text-slate-500 uppercase flex items-center gap-2">
                            <Activity size={14} className="text-violet-500" /> Stockage S3
                        </CardTitle>
                    </CardHeader>
                    <CardContent>
                        <div className="flex items-center justify-between">
                            <span className="text-xl font-bold">AWS/DigitalOcean</span>
                            {loading ? <Badge variant="secondary" className="animate-pulse">Check...</Badge> : getStatusBadge(health?.storage || "UNCONFIGURED")}
                        </div>
                        <p className="text-[10px] text-slate-400 mt-2">Utilisé pour les documents écoles</p>
                    </CardContent>
                </Card>

                <Card>
                    <CardHeader className="pb-2">
                        <CardTitle className="text-xs font-bold text-slate-500 uppercase flex items-center gap-2">
                            <ShieldAlert size={14} className="text-rose-500" /> Service email
                        </CardTitle>
                    </CardHeader>
                    <CardContent>
                        <div className="flex items-center justify-between">
                            <span className="text-xl font-bold">SMTP</span>
                            {loading ? <Badge variant="secondary" className="animate-pulse">Check...</Badge> : getStatusBadge(health?.email || "UNCONFIGURED")}
                        </div>
                        <p className="text-[10px] text-slate-400 mt-2">Tests internes d'envoi transactionnel</p>
                    </CardContent>
                </Card>

                <Card>
                    <CardHeader className="pb-2">
                        <CardTitle className="text-xs font-bold text-slate-500 uppercase flex items-center gap-2">
                            <Clock size={14} className="text-cyan-500" /> Queues systeme
                        </CardTitle>
                    </CardHeader>
                    <CardContent>
                        <div className="flex items-center justify-between">
                            <span className="text-xl font-bold">BullMQ</span>
                            {loading ? <Badge variant="secondary" className="animate-pulse">Check...</Badge> : getStatusBadge(health?.queues || "UNCONFIGURED")}
                        </div>
                        <p className="text-[10px] text-slate-400 mt-2">Etat des traitements asynchrones</p>
                    </CardContent>
                </Card>
            </div>

            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
                {[
                    { key: "backup", title: "Dernier backup", data: metrics?.backup?.lastRun },
                    { key: "reminders", title: "Dernieres relances", data: metrics?.reminders?.lastRun },
                    { key: "subscriptions", title: "Cycle abonnements", data: metrics?.subscriptions?.lastRun },
                    { key: "reports", title: "Rapports mensuels", data: metrics?.monthlyReports?.lastRun },
                ].map((item) => (
                    <Card key={item.key}>
                        <CardHeader className="pb-2">
                            <CardTitle className="text-xs font-bold text-slate-500 uppercase">{item.title}</CardTitle>
                        </CardHeader>
                        <CardContent className="space-y-2">
                            <div className="text-sm font-semibold text-slate-900">
                                {item.data?.completedAt
                                    ? new Date(item.data.completedAt).toLocaleString("fr-FR")
                                    : "Aucune execution"}
                            </div>
                            <div className="text-xs text-slate-500">
                                Total: {item.data?.total ?? 0} · OK: {item.data?.success ?? 0} · KO: {item.data?.failed ?? 0}
                            </div>
                            {typeof item.data?.skipped === "number" ? (
                                <div className="text-xs text-slate-400">Ignorés: {item.data.skipped}</div>
                            ) : null}
                        </CardContent>
                    </Card>
                ))}
            </div>

            <div className="grid gap-4 xl:grid-cols-4">
                <Card><CardContent className="pt-6"><p className="text-xs uppercase text-slate-500">Incidents traces (24h)</p><p className="text-2xl font-black">{metrics?.http?.totals?.sampled || 0}</p></CardContent></Card>
                <Card><CardContent className="pt-6"><p className="text-xs uppercase text-slate-500">Endpoints lents</p><p className="text-2xl font-black text-amber-600">{metrics?.http?.totals?.slow || 0}</p><p className="text-xs text-slate-500">Seuil {metrics?.http?.slowThresholdMs || 1000} ms</p></CardContent></Card>
                <Card><CardContent className="pt-6"><p className="text-xs uppercase text-slate-500">Erreurs 4xx</p><p className="text-2xl font-black text-orange-600">{metrics?.http?.totals?.clientErrors || 0}</p></CardContent></Card>
                <Card><CardContent className="pt-6"><p className="text-xs uppercase text-slate-500">Erreurs 5xx</p><p className="text-2xl font-black text-rose-600">{metrics?.http?.totals?.serverErrors || 0}</p></CardContent></Card>
            </div>

            <div className="grid gap-4 xl:grid-cols-3">
                <Card className="border-slate-200 shadow-sm">
                    <CardHeader>
                        <CardTitle className="text-base font-semibold">Endpoints lents</CardTitle>
                        <CardDescription className="text-xs">Moyenne et pic par route sur 24h.</CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-3">
                        {((metrics?.http as HttpPerformancePayload | undefined)?.topSlowEndpoints || []).length === 0 ? (
                            <p className="text-sm text-slate-500">Aucun endpoint lent recent.</p>
                        ) : ((metrics?.http as HttpPerformancePayload).topSlowEndpoints).map((item) => (
                            <div key={item.routeKey} className="rounded-xl border border-slate-200 p-3">
                                <div className="flex items-start justify-between gap-3">
                                    <div>
                                        <div className="text-sm font-semibold text-slate-900">{item.routeKey}</div>
                                        <div className="text-xs text-slate-500">Dernier incident {new Date(item.lastSeenAt).toLocaleString("fr-FR")}</div>
                                    </div>
                                    <Badge variant="outline" className="bg-amber-100 text-amber-700 border-0">{item.count}</Badge>
                                </div>
                                <div className="mt-2 text-xs text-slate-600">Moyenne {item.avgDurationMs} ms · Max {item.maxDurationMs} ms</div>
                            </div>
                        ))}
                    </CardContent>
                </Card>

                <Card className="border-slate-200 shadow-sm">
                    <CardHeader>
                        <CardTitle className="text-base font-semibold">4xx detailles</CardTitle>
                        <CardDescription className="text-xs">Routes generant des erreurs client.</CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-3">
                        {((metrics?.http as HttpPerformancePayload | undefined)?.clientErrorEndpoints || []).length === 0 ? (
                            <p className="text-sm text-slate-500">Aucune erreur 4xx recente.</p>
                        ) : ((metrics?.http as HttpPerformancePayload).clientErrorEndpoints).map((item) => (
                            <div key={item.routeKey} className="rounded-xl border border-slate-200 p-3">
                                <div className="flex items-start justify-between gap-3">
                                    <div className="text-sm font-semibold text-slate-900">{item.routeKey}</div>
                                    <Badge variant="outline" className="bg-orange-100 text-orange-700 border-0">{item.count}</Badge>
                                </div>
                                <div className="mt-2 text-xs text-slate-600">{Object.entries(item.statuses).map(([status, count]) => `${status}: ${count}`).join(" · ")}</div>
                            </div>
                        ))}
                    </CardContent>
                </Card>

                <Card className="border-slate-200 shadow-sm">
                    <CardHeader>
                        <CardTitle className="text-base font-semibold">5xx detailles</CardTitle>
                        <CardDescription className="text-xs">Routes generant des erreurs serveur.</CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-3">
                        {((metrics?.http as HttpPerformancePayload | undefined)?.serverErrorEndpoints || []).length === 0 ? (
                            <p className="text-sm text-slate-500">Aucune erreur 5xx recente.</p>
                        ) : ((metrics?.http as HttpPerformancePayload).serverErrorEndpoints).map((item) => (
                            <div key={item.routeKey} className="rounded-xl border border-slate-200 p-3">
                                <div className="flex items-start justify-between gap-3">
                                    <div className="text-sm font-semibold text-slate-900">{item.routeKey}</div>
                                    <Badge variant="outline" className="bg-rose-100 text-rose-700 border-0">{item.count}</Badge>
                                </div>
                                <div className="mt-2 text-xs text-slate-600">{Object.entries(item.statuses).map(([status, count]) => `${status}: ${count}`).join(" · ")}</div>
                            </div>
                        ))}
                    </CardContent>
                </Card>
            </div>

            <Card className="border-slate-200 shadow-sm">
                <CardHeader>
                    <CardTitle className="text-base font-semibold flex items-center gap-2">
                        <Activity size={18} className="text-emerald-600" /> Historique santé système
                    </CardTitle>
                    <CardDescription className="text-xs">
                        Derniers snapshots enregistrés automatiquement toutes les 5 minutes.
                    </CardDescription>
                </CardHeader>
                <CardContent className="space-y-3">
                    {healthHistory.length === 0 ? (
                        <p className="text-sm text-slate-500">Aucun snapshot disponible.</p>
                    ) : healthHistory.map((entry) => (
                        <div key={entry.id || entry.timestamp} className="rounded-xl border border-slate-200 p-3">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                                <div className="text-sm font-semibold text-slate-900">
                                    {new Date(entry.timestamp).toLocaleString("fr-FR")}
                                </div>
                                <Badge variant="outline" className={`border-0 ${entry.health?.status === "CRITICAL" ? "bg-red-100 text-red-700" : entry.health?.status === "DEGRADED" ? "bg-amber-100 text-amber-700" : "bg-emerald-100 text-emerald-700"}`}>
                                    {entry.health?.status || "UP"}
                                </Badge>
                            </div>
                            <div className="mt-3 grid gap-2 md:grid-cols-5 text-xs text-slate-600">
                                <span>DB: <strong>{entry.health?.database || "-"}</strong></span>
                                <span>Redis: <strong>{entry.health?.redis || "-"}</strong></span>
                                <span>Storage: <strong>{entry.health?.storage || "-"}</strong></span>
                                <span>Email: <strong>{entry.health?.email || "-"}</strong></span>
                                <span>Queues: <strong>{entry.health?.queues || "-"}</strong></span>
                            </div>
                        </div>
                    ))}
                </CardContent>
            </Card>

            {/* Logs Section */}
            <Card className="border-slate-200 shadow-sm overflow-hidden">
                <CardHeader className="bg-slate-50 border-b py-4">
                    <div className="flex justify-between items-center">
                        <div>
                            <CardTitle className="text-base font-semibold flex items-center gap-2">
                                <History size={18} className="text-indigo-600" /> Journaux Système & Tâches
                            </CardTitle>
                            <CardDescription className="text-xs">
                                Historique des actions automatiques, impersonnalisations et cron jobs.
                            </CardDescription>
                        </div>
                        <div className="relative w-64">
                            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
                            <Input
                                placeholder="Filtrer les logs..."
                                className="pl-8 h-8 text-xs"
                                value={searchTerm}
                                onChange={(e) => setSearchTerm(e.target.value)}
                                onKeyDown={(e) => e.key === "Enter" && fetchData()}
                            />
                        </div>
                    </div>
                </CardHeader>
                <CardContent className="p-0">
                    <div className="max-h-[500px] overflow-y-auto">
                        <Table>
                            <TableHeader className="bg-slate-50/50 sticky top-0 z-10 shadow-sm">
                                <TableRow>
                                    <TableHead className="w-40 text-xs text-slate-400 uppercase font-bold">Horodatage</TableHead>
                                    <TableHead className="w-32 text-xs text-slate-400 uppercase font-bold">Acteur</TableHead>
                                    <TableHead className="w-24 text-xs text-slate-400 uppercase font-bold">Niveau</TableHead>
                                    <TableHead className="w-24 text-xs text-slate-400 uppercase font-bold">Type</TableHead>
                                    <TableHead className="w-48 text-xs text-slate-400 uppercase font-bold">Action</TableHead>
                                    <TableHead className="text-xs text-slate-400 uppercase font-bold">Détails</TableHead>
                                    <TableHead className="w-32 text-xs text-slate-400 uppercase font-bold text-right">École</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {loading ? (
                                    <TableRow>
                                        <TableCell colSpan={7} className="text-center py-20 text-slate-400 italic">Chargement des journaux...</TableCell>
                                    </TableRow>
                                ) : logs.length === 0 ? (
                                    <TableRow>
                                        <TableCell colSpan={7} className="text-center py-20 text-slate-400 italic">Aucun log récent trouvé.</TableCell>
                                    </TableRow>
                                ) : logs.filter(log =>
                                    log.action.toLowerCase().includes(searchTerm.toLowerCase()) ||
                                    log.details?.toLowerCase().includes(searchTerm.toLowerCase())
                                ).map((log) => (
                                    <TableRow key={log.id} className="hover:bg-slate-50 transition-colors group">
                                        <TableCell className="text-xs font-mono text-slate-500">
                                            {new Date(log.createdAt).toLocaleString()}
                                        </TableCell>
                                        <TableCell>
                                            <Badge variant="outline" className={`text-[10px] font-bold ${log.actorType === 'SYSTEM' ? 'bg-blue-50 text-blue-700 border-blue-100' :
                                                log.actorType === 'CRON' ? 'bg-violet-50 text-violet-700 border-violet-100' :
                                                    'bg-amber-50 text-amber-700 border-amber-100'
                                                }`}>
                                                {log.actorType}
                                            </Badge>
                                        </TableCell>
                                        <TableCell>
                                            <Badge variant="outline" className={`text-[10px] border-0 ${log.level === "ERROR" ? "bg-red-100 text-red-700" : log.level === "WARNING" ? "bg-amber-100 text-amber-700" : "bg-emerald-100 text-emerald-700"}`}>
                                                {log.level || "INFO"}
                                            </Badge>
                                        </TableCell>
                                        <TableCell className="text-xs font-medium text-slate-600">
                                            {log.type || "AUDIT"}
                                        </TableCell>
                                        <TableCell className="text-xs font-semibold text-slate-700 whitespace-nowrap">
                                            {log.action}
                                        </TableCell>
                                        <TableCell className="max-w-md">
                                            <span className="text-xs text-slate-600 line-clamp-1 group-hover:line-clamp-none transition-all cursor-default">
                                                {log.details || "—"}
                                            </span>
                                        </TableCell>
                                        <TableCell className="text-right">
                                            <span className="text-xs font-medium text-indigo-600 truncate block">
                                                {log.school?.name || "Global"}
                                            </span>
                                        </TableCell>
                                    </TableRow>
                                ))}
                            </TableBody>
                        </Table>
                    </div>
                </CardContent>
            </Card>

            {/* Error Tracking Link */}
            <Card className="bg-slate-900 text-white border-0 shadow-lg">
                <CardContent className="p-6 flex items-center justify-between">
                    <div className="flex items-center gap-4">
                        <div className="p-3 bg-red-500/10 rounded-xl border border-red-500/20">
                            <ShieldAlert className="text-red-400" size={24} />
                        </div>
                        <div>
                            <h3 className="text-lg font-bold">Suivi des Erreurs (Sentry)</h3>
                            <p className="text-sm text-slate-400">Pour un débogage approfondi, accédez à votre console Sentry.</p>
                        </div>
                    </div>
                    <Button className="bg-red-600 hover:bg-red-700 text-white gap-2">
                        Ouvrir Sentry
                    </Button>
                </CardContent>
            </Card>
        </div>
    );
}

