"use client"

import React from "react"
// Removed date-fns imports
import {
    Search,
    Filter,
    Download,
    Calendar as CalendarIcon,
    User,
    Activity,
    School,
    Info,
    ChevronRight
} from "lucide-react"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from "@/components/ui/table"
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select"
import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
} from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle,
    DialogTrigger,
} from "@/components/ui/dialog"
import api, { getApiErrorMessage } from "@/lib/api"
import { toast } from "sonner"

export default function AuditLogPage() {
    const [logs, setLogs] = React.useState<any[]>([])
    const [isLoading, setIsLoading] = React.useState(true)
    const [filters, setFilters] = React.useState({
        action: "all",
        entityType: "all",
        schoolId: "all",
        search: "",
    })

    const fetchLogs = async () => {
        setIsLoading(true)
        try {
            const response = await api.get("/audit-logs", { params: filters })
            setLogs(response.data)
        } catch (error) {
            console.warn("Failed to fetch audit logs", {
                message: getApiErrorMessage(error, "Impossible de charger les journaux d'audit."),
            })
        } finally {
            setIsLoading(false)
        }
    }

    React.useEffect(() => {
        fetchLogs()
    }, [filters])

    const handleExport = async () => {
        try {
            const response = await api.get("/reports/admin/audit-logs", {
                params: {
                    actor: filters.action !== "all" ? filters.action : undefined,
                    action: filters.entityType !== "all" ? filters.entityType : undefined,
                    schoolId: filters.schoolId !== "all" ? filters.schoolId : undefined,
                },
                responseType: "blob"
            });
            const url = window.URL.createObjectURL(new Blob([response.data]));
            const link = document.createElement("a");
            link.href = url;
            const dateStr = new Date().toISOString().split('T')[0].replace(/-/g, '');
            link.setAttribute("download", `audit_log_${dateStr}.csv`);
            document.body.appendChild(link);
            link.click();
            link.remove();
            toast.success("Export CSV téléchargé");
        } catch (error) {
            console.warn("Export failed", {
                message: getApiErrorMessage(error, "Impossible d'exporter les journaux d'audit."),
            });
            toast.error("Erreur lors de l'export CSV");
        }
    };

    const getActionColor = (action: string) => {
        if (action.includes("CREATE")) return "bg-emerald-500/10 text-emerald-600 border-emerald-200"
        if (action.includes("UPDATE")) return "bg-blue-500/10 text-blue-600 border-blue-200"
        if (action.includes("DELETE")) return "bg-rose-500/10 text-rose-600 border-rose-200"
        return "bg-slate-500/10 text-slate-600 border-slate-200"
    }

    return (
        <div className="space-y-6">
            <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
                <div>
                    <h1 className="text-3xl font-heading font-bold tracking-tight">Journal d'Audit</h1>
                    <p className="text-muted-foreground">Traçabilité complète des actions effectuées sur la plateforme.</p>
                </div>
                <Button onClick={handleExport} variant="outline" className="flex items-center gap-2">
                    <Download className="h-4 w-4" /> Exporter CSV
                </Button>
            </div>

            <Card className="border-none shadow-sm bg-card/50 backdrop-blur">
                <CardHeader className="pb-3">
                    <div className="flex flex-wrap gap-4 items-center">
                        <div className="relative flex-1 min-w-[240px]">
                            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                            <Input
                                placeholder="Rechercher par email ou action..."
                                className="pl-9 h-10"
                                value={filters.search}
                                onChange={(e) => setFilters(f => ({ ...f, search: e.target.value }))}
                            />
                        </div>

                        <Select value={filters.action} onValueChange={(val) => setFilters(f => ({ ...f, action: val }))}>
                            <SelectTrigger className="w-[180px] h-10">
                                <SelectValue placeholder="Action" />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="all">Toutes les actions</SelectItem>
                                <SelectItem value="CREATE">Créations</SelectItem>
                                <SelectItem value="UPDATE">Modifications</SelectItem>
                                <SelectItem value="DELETE">Suppressions</SelectItem>
                                <SelectItem value="LOGIN">Connexions</SelectItem>
                            </SelectContent>
                        </Select>

                        <Select value={filters.entityType} onValueChange={(val) => setFilters(f => ({ ...f, entityType: val }))}>
                            <SelectTrigger className="w-[180px] h-10">
                                <SelectValue placeholder="Entité" />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="all">Toutes les entités</SelectItem>
                                <SelectItem value="SCHOOL">Écoles</SelectItem>
                                <SelectItem value="USER">Utilisateurs</SelectItem>
                                <SelectItem value="PLAN">Plans</SelectItem>
                                <SelectItem value="SUBSCRIPTION">Abonnements</SelectItem>
                            </SelectContent>
                        </Select>
                    </div>
                </CardHeader>
                <CardContent>
                    <div className="rounded-xl border bg-background overflow-hidden">
                        <Table>
                            <TableHeader className="bg-muted/50">
                                <TableRow>
                                    <TableHead className="w-[180px]">Date & Heure</TableHead>
                                    <TableHead>Utilisateur</TableHead>
                                    <TableHead>Action</TableHead>
                                    <TableHead>Entité</TableHead>
                                    <TableHead>Établissement</TableHead>
                                    <TableHead className="text-right">Détails</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {isLoading ? (
                                    Array(5).fill(0).map((_, i) => (
                                        <TableRow key={i}>
                                            <TableCell colSpan={6} className="h-16 text-center animate-pulse bg-slate-50/50" />
                                        </TableRow>
                                    ))
                                ) : logs.length === 0 ? (
                                    <TableRow>
                                        <TableCell colSpan={6} className="h-32 text-center text-muted-foreground">
                                            Aucun log trouvé pour ces filtres.
                                        </TableCell>
                                    </TableRow>
                                ) : (
                                    logs.map((log) => (
                                        <TableRow key={log.id} className="hover:bg-muted/30 transition-colors">
                                            <TableCell className="font-medium text-xs">
                                                {new Intl.DateTimeFormat('fr-FR', { day: '2-digit', month: 'short', year: 'numeric' }).format(new Date(log.createdAt))}
                                                <div className="text-muted-foreground font-normal">
                                                    {new Intl.DateTimeFormat('fr-FR', { hour: '2-digit', minute: '2-digit', second: '2-digit' }).format(new Date(log.createdAt))}
                                                </div>
                                            </TableCell>
                                            <TableCell>
                                                <div className="flex items-center gap-2">
                                                    <div className="h-8 w-8 rounded-full bg-primary/10 flex items-center justify-center text-primary font-bold text-xs">
                                                        {log.userEmail[0].toUpperCase()}
                                                    </div>
                                                    <div>
                                                        <div className="text-sm font-medium">{log.userEmail}</div>
                                                        <div className="text-[10px] text-muted-foreground uppercase">{log.userRole}</div>
                                                    </div>
                                                </div>
                                            </TableCell>
                                            <TableCell>
                                                <Badge variant="outline" className={getActionColor(log.action)}>
                                                    {log.action}
                                                </Badge>
                                            </TableCell>
                                            <TableCell>
                                                <div className="flex items-center gap-1.5 text-sm">
                                                    <Activity className="h-3.5 w-3.5 text-muted-foreground" />
                                                    {log.entityType}
                                                </div>
                                            </TableCell>
                                            <TableCell>
                                                <div className="flex items-center gap-1.5 text-sm">
                                                    <School className="h-3.5 w-3.5 text-muted-foreground" />
                                                    {log.school?.name || <span className="text-muted-foreground italic text-xs">Plateforme</span>}
                                                </div>
                                            </TableCell>
                                            <TableCell className="text-right">
                                                <Dialog>
                                                    <DialogTrigger asChild>
                                                        <Button variant="ghost" size="icon" className="h-8 w-8">
                                                            <Info className="h-4 w-4" />
                                                        </Button>
                                                    </DialogTrigger>
                                                    <DialogContent className="max-w-2xl max-h-[80vh] overflow-y-auto">
                                                        <DialogHeader>
                                                            <DialogTitle>Détails de l'action</DialogTitle>
                                                            <DialogDescription>
                                                                Détails techniques et modifications effectuées.
                                                            </DialogDescription>
                                                        </DialogHeader>
                                                        <div className="space-y-4 py-4">
                                                            <div className="grid grid-cols-2 gap-4 text-sm">
                                                                <div className="space-y-1">
                                                                    <div className="text-muted-foreground">ID Transaction</div>
                                                                    <div className="font-mono text-xs">{log.id}</div>
                                                                </div>
                                                                <div className="space-y-1">
                                                                    <div className="text-muted-foreground">Adresse IP</div>
                                                                    <div>{log.ip || "Inconnue"}</div>
                                                                </div>
                                                            </div>

                                                            <div className="space-y-2">
                                                                <div className="text-sm font-semibold">Changements</div>
                                                                <div className="bg-slate-950 text-slate-50 p-4 rounded-lg overflow-x-auto text-xs font-mono">
                                                                    <pre>{JSON.stringify(JSON.parse(log.details || "{}"), null, 2)}</pre>
                                                                </div>
                                                            </div>

                                                            {log.before && (
                                                                <div className="space-y-2">
                                                                    <div className="text-sm font-semibold">État précédent</div>
                                                                    <div className="bg-slate-100 p-4 rounded-lg overflow-x-auto text-xs font-mono">
                                                                        <pre>{JSON.stringify(JSON.parse(log.before), null, 2)}</pre>
                                                                    </div>
                                                                </div>
                                                            )}
                                                        </div>
                                                    </DialogContent>
                                                </Dialog>
                                            </TableCell>
                                        </TableRow>
                                    ))
                                )}
                            </TableBody>
                        </Table>
                    </div>
                </CardContent>
            </Card>
        </div>
    )
}
