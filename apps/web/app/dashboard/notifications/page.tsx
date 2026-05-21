"use client";

import { useEffect, useMemo, useState } from "react";
import api, { getApiErrorMessage } from "@/lib/api";
import { useAuthStore } from "@/hooks/use-auth-store";
import { usePwa } from "@/hooks/use-pwa";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import {
    Bell,
    Send,
    Plus,
    Search,
    Info,
    AlertTriangle,
    Eye,
    Megaphone,
    Smartphone,
    CalendarClock,
    Mail,
    MessageSquare,
    Settings2,
} from "lucide-react";
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from "@/components/ui/table";
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
    DialogTrigger,
} from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { toast } from "sonner";

type GlobalNotification = {
    id: string;
    title: string;
    message: string;
    type: string;
    priority: string;
    status: string;
    recipientCount: number;
    sentCount: number;
    readCount: number;
    sendAt?: string | null;
    sentAt?: string | null;
    createdAt: string;
};

type ReminderTrigger = "J_7" | "J_3" | "D_DAY" | "LATE_7" | "LATE_30";

type SchoolNotificationConfig = {
    automaticEnabled: boolean;
    skipIfSentWithinHours: number;
    triggers: Record<ReminderTrigger, { enabled: boolean; channels: Array<"EMAIL" | "WHATSAPP"> }>;
    webPush: {
        enabled: boolean;
        installed: boolean;
        permission: "default" | "granted" | "denied" | "unsupported";
        categories: {
            newPayments: boolean;
            overduePayments: boolean;
            dueSoonPayments: boolean;
            newEnrollments: boolean;
            subscriptionAlerts: boolean;
            technicalAlerts: boolean;
        };
        lastUpdatedAt?: string | null;
    };
};

type ReminderCandidate = {
    enrollmentId: string;
    studentId: string;
    studentName: string;
    studentEmail?: string | null;
    studentPhone?: string | null;
    language: string;
    level: string;
    sessionName?: string | null;
    balance: number;
    totalPaid: number;
    price: number;
    dueDate: string;
    status: "OVERDUE" | "DUE_SOON" | "NORMAL";
    daysUntilDue: number;
    daysLate: number;
    lastReminderAt?: string | null;
};

type SchoolNotificationRecord = {
    id: string;
    batchId: string;
    studentId: string;
    studentName: string;
    channel: "EMAIL" | "WHATSAPP";
    type: "MANUAL" | "PAYMENT_REMINDER";
    targetType: "OVERDUE" | "DUE_SOON" | "STUDENT_IDS";
    reminderTrigger?: ReminderTrigger | null;
    status: "DELIVERED" | "FAILED";
    subject: string;
    message: string;
    error?: string | null;
    sentAt: string;
};

type SchoolCenterData = {
    config: SchoolNotificationConfig;
    summary: {
        total: number;
        delivered: number;
        failed: number;
        sentToday: number;
        sentThisWeek: number;
        overdueCount: number;
        overdueAmount: number;
        dueSoonCount: number;
        dueSoonAmount: number;
        webPushSubscriptions: number;
    };
    templates: {
        courteous: { subject: string; message: string };
        firm: { subject: string; message: string };
    };
    reminderCandidates: {
        overdue: ReminderCandidate[];
        dueSoon: ReminderCandidate[];
        normal: ReminderCandidate[];
    };
    history: SchoolNotificationRecord[];
};

const CHANNEL_OPTIONS = [
    { value: "EMAIL", label: "Email", icon: Mail },
    { value: "WHATSAPP", label: "WhatsApp", icon: MessageSquare },
] as const;

const TRIGGER_LABELS: Record<ReminderTrigger, string> = {
    J_7: "J-7",
    J_3: "J-3",
    D_DAY: "Jour J",
    LATE_7: "Retard +7",
    LATE_30: "Retard +30",
};

const WEB_PUSH_LABELS: Record<keyof SchoolNotificationConfig["webPush"]["categories"], string> = {
    newPayments: "Nouveaux paiements",
    overduePayments: "Retards paiement",
    dueSoonPayments: "Echeances proches",
    newEnrollments: "Nouvelles inscriptions",
    subscriptionAlerts: "Alertes abonnement",
    technicalAlerts: "Alertes techniques",
};

export default function NotificationsPage() {
    const { user } = useAuthStore();

    if (!user) {
        return <div className="p-6 text-sm text-slate-500">Chargement...</div>;
    }

    if (user.role === "SUPER_ADMIN") {
        return <SuperAdminNotificationsPage />;
    }

    return <SchoolNotificationsPage canManage={user.role === "SCHOOL_ADMIN" || user.role === "SECRETARY"} canConfigure={user.role === "SCHOOL_ADMIN"} />;
}

function SuperAdminNotificationsPage() {
    const [notifications, setNotifications] = useState<GlobalNotification[]>([]);
    const [loading, setLoading] = useState(true);
    const [searchTerm, setSearchTerm] = useState("");
    const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [formData, setFormData] = useState({
        title: "",
        message: "",
        type: "INFO",
        priority: "NORMAL",
        sendMode: "now",
        sendAt: "",
    });

    const fetchNotifications = async () => {
        try {
            setLoading(true);
            const response = await api.get("/notifications/global");
            const rows = Array.isArray(response.data) ? response.data : [];

            const enriched = await Promise.all(
                rows.map(async (row: any) => {
                    let recipientCount = Number(row?.recipientCount ?? row?._count?.recipients ?? 0);
                    let sentCount = Number(row?.sentCount ?? 0);
                    let readCount = Number(row?.readCount ?? 0);

                    try {
                        const statsResponse = await api.get(`/notifications/global/stats/${row.id}`);
                        recipientCount = Number(statsResponse.data?.total ?? recipientCount);
                        sentCount = Number(statsResponse.data?.sent ?? sentCount);
                        readCount = Number(statsResponse.data?.read ?? readCount);
                    } catch {
                        // keep fallback counters
                    }

                    return {
                        id: row.id,
                        title: row.title,
                        message: row.message,
                        type: row.type,
                        priority: row.priority,
                        status: row.status,
                        recipientCount,
                        sentCount,
                        readCount,
                        sendAt: row.sendAt,
                        sentAt: row.sentAt,
                        createdAt: row.createdAt,
                    } as GlobalNotification;
                }),
            );

            setNotifications(enriched);
        } catch (error) {
            console.warn("Error fetching notifications", {
                message: getApiErrorMessage(error, "Impossible de charger les notifications globales."),
            });
            toast.error("Erreur lors du chargement des notifications");
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchNotifications();
    }, []);
    const handleCreate = async () => {
        if (!formData.title.trim() || !formData.message.trim()) {
            toast.error("Le titre et le message sont obligatoires");
            return;
        }

        const sendAt =
            formData.sendMode === "scheduled" && formData.sendAt
                ? new Date(formData.sendAt).toISOString()
                : new Date().toISOString();

        const channels =
            formData.priority === "URGENT"
                ? ["IN_APP", "EMAIL", "WHATSAPP"]
                : formData.priority === "HIGH"
                    ? ["IN_APP", "EMAIL"]
                    : ["IN_APP"];

        setIsSubmitting(true);
        try {
            await api.post("/notifications/global", {
                title: formData.title.trim(),
                message: formData.message.trim(),
                type: formData.type,
                priority: formData.priority,
                channels,
                target: { roles: ["SCHOOL_ADMIN", "SECRETARY"] },
                sendAt,
            });
            toast.success("Notification globale creee");
            setIsCreateModalOpen(false);
            setFormData({
                title: "",
                message: "",
                type: "INFO",
                priority: "NORMAL",
                sendMode: "now",
                sendAt: "",
            });
            fetchNotifications();
        } catch (error: any) {
            toast.error(error?.response?.data?.message || "Erreur lors de la creation");
        } finally {
            setIsSubmitting(false);
        }
    };

    const filteredNotifications = useMemo(() => {
        const q = searchTerm.trim().toLowerCase();
        if (!q) return notifications;
        return notifications.filter((notification) =>
            notification.title.toLowerCase().includes(q) ||
            notification.message.toLowerCase().includes(q),
        );
    }, [notifications, searchTerm]);

    return (
        <div className="p-6 space-y-6">
            <div className="flex justify-between items-center">
                <div>
                    <h1 className="text-3xl font-bold tracking-tight">Notifications globales</h1>
                    <p className="text-slate-500">Gestion des communications vers les ecoles et utilisateurs.</p>
                </div>

                <Dialog open={isCreateModalOpen} onOpenChange={setIsCreateModalOpen}>
                    <DialogTrigger asChild>
                        <Button className="gap-2 bg-indigo-600 hover:bg-indigo-700 text-white">
                            <Plus size={18} /> Nouvelle notification
                        </Button>
                    </DialogTrigger>
                    <DialogContent className="sm:max-w-[560px]">
                        <DialogHeader>
                            <DialogTitle>Nouvelle notification globale</DialogTitle>
                            <DialogDescription>
                                La notification sera envoyee aux admins et secretaires.
                            </DialogDescription>
                        </DialogHeader>
                        <div className="space-y-4 py-4">
                            <div className="space-y-2">
                                <Label>Titre</Label>
                                <Input value={formData.title} onChange={(event) => setFormData({ ...formData, title: event.target.value })} />
                            </div>
                            <div className="space-y-2">
                                <Label>Message</Label>
                                <Textarea className="min-h-[100px]" value={formData.message} onChange={(event) => setFormData({ ...formData, message: event.target.value })} />
                            </div>
                            <div className="grid grid-cols-2 gap-4">
                                <div className="space-y-2">
                                    <Label>Type</Label>
                                    <Select value={formData.type} onValueChange={(value) => setFormData({ ...formData, type: value })}>
                                        <SelectTrigger><SelectValue /></SelectTrigger>
                                        <SelectContent>
                                            <SelectItem value="INFO">Information</SelectItem>
                                            <SelectItem value="ANNOUNCEMENT">Annonce</SelectItem>
                                            <SelectItem value="MAINTENANCE">Maintenance</SelectItem>
                                            <SelectItem value="PROMO">Promotion</SelectItem>
                                        </SelectContent>
                                    </Select>
                                </div>
                                <div className="space-y-2">
                                    <Label>Priorite</Label>
                                    <Select value={formData.priority} onValueChange={(value) => setFormData({ ...formData, priority: value })}>
                                        <SelectTrigger><SelectValue /></SelectTrigger>
                                        <SelectContent>
                                            <SelectItem value="NORMAL">Normale</SelectItem>
                                            <SelectItem value="HIGH">Haute</SelectItem>
                                            <SelectItem value="URGENT">Urgente</SelectItem>
                                        </SelectContent>
                                    </Select>
                                </div>
                            </div>
                        </div>
                        <DialogFooter>
                            <Button variant="outline" onClick={() => setIsCreateModalOpen(false)}>Annuler</Button>
                            <Button onClick={handleCreate} disabled={isSubmitting} className="bg-indigo-600 hover:bg-indigo-700">
                                {isSubmitting ? "Envoi..." : "Envoyer"}
                                <Send size={16} className="ml-2" />
                            </Button>
                        </DialogFooter>
                    </DialogContent>
                </Dialog>
            </div>

            <Card>
                <CardHeader className="flex flex-row items-center justify-between">
                    <CardTitle className="text-lg font-semibold flex items-center gap-2">
                        <Bell size={20} className="text-indigo-600" /> Historique des diffusions
                    </CardTitle>
                    <div className="relative w-64">
                        <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
                        <Input placeholder="Rechercher..." className="pl-8 h-8 text-xs" value={searchTerm} onChange={(event) => setSearchTerm(event.target.value)} />
                    </div>
                </CardHeader>
                <CardContent className="p-0">
                    <Table>
                        <TableHeader className="bg-slate-50/50">
                            <TableRow>
                                <TableHead>Date</TableHead>
                                <TableHead>Sujet / Message</TableHead>
                                <TableHead className="text-center">Lectures</TableHead>
                                <TableHead className="text-right">Statut</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {loading ? (
                                <TableRow><TableCell colSpan={4} className="py-16 text-center text-slate-400">Chargement...</TableCell></TableRow>
                            ) : filteredNotifications.length === 0 ? (
                                <TableRow><TableCell colSpan={4} className="py-16 text-center text-slate-400">Aucune notification.</TableCell></TableRow>
                            ) : filteredNotifications.map((notification) => (
                                <TableRow key={notification.id} className="hover:bg-slate-50">
                                    <TableCell className="text-xs text-slate-500">{new Date(notification.sentAt || notification.createdAt).toLocaleString()}</TableCell>
                                    <TableCell>
                                        <div className="space-y-1">
                                            <div className="flex items-center gap-2">
                                                <span className="font-semibold text-slate-800 text-sm">{notification.title}</span>
                                                <Badge variant="outline">{notification.type}</Badge>
                                                <Badge variant="secondary">{notification.priority}</Badge>
                                            </div>
                                            <p className="text-xs text-slate-500 line-clamp-1">{notification.message}</p>
                                        </div>
                                    </TableCell>
                                    <TableCell className="text-center text-sm font-medium">{notification.readCount} / {notification.recipientCount}</TableCell>
                                    <TableCell className="text-right"><Badge variant="outline">{notification.status}</Badge></TableCell>
                                </TableRow>
                            ))}
                        </TableBody>
                    </Table>
                </CardContent>
            </Card>
        </div>
    );
}

function SchoolNotificationsPage({ canManage, canConfigure }: { canManage: boolean; canConfigure: boolean }) {
    const pwa = usePwa();
    const [center, setCenter] = useState<SchoolCenterData | null>(null);
    const [loading, setLoading] = useState(true);
    const [savingConfig, setSavingConfig] = useState(false);
    const [sending, setSending] = useState(false);
    const [historySearch, setHistorySearch] = useState("");
    const [isSendOpen, setIsSendOpen] = useState(false);
    const [config, setConfig] = useState<SchoolNotificationConfig | null>(null);
    const [sendForm, setSendForm] = useState({
        targetType: "OVERDUE" as "OVERDUE" | "DUE_SOON" | "STUDENT_IDS",
        channels: ["EMAIL", "WHATSAPP"] as Array<"EMAIL" | "WHATSAPP">,
        subject: "",
        message: "",
        studentIds: [] as string[],
    });

    const syncBrowserPwaState = () => {
        if (!config) return;
        setConfig({
            ...config,
            webPush: {
                ...config.webPush,
                installed: pwa.isInstalled,
                permission: pwa.notificationPermission === "unsupported" ? "unsupported" : pwa.notificationPermission,
            },
        });
    };

    const handleSubscribePush = async () => {
        try {
            const subscription = await pwa.subscribeToPush();
            await api.post("/notifications/school-center/push/subscriptions", {
                subscription: subscription.toJSON(),
                userAgent: typeof navigator !== "undefined" ? navigator.userAgent : "",
            });
            toast.success("Abonnement push synchronise.");
            await fetchCenter();
        } catch (error: any) {
            toast.error(error?.message || "Impossible d'activer les notifications push.");
        }
    };

    const handleUnsubscribePush = async () => {
        try {
            const endpoint = await pwa.unsubscribeFromPush();
            if (endpoint) {
                await api.delete("/notifications/school-center/push/subscriptions", {
                    data: { endpoint },
                });
            }
            toast.success("Abonnement push retire.");
            await fetchCenter();
        } catch (error: any) {
            toast.error(error?.message || "Impossible de retirer l'abonnement push.");
        }
    };

    const handlePreviewPush = async () => {
        try {
            await pwa.previewPushNotification({
                title: "LinguaManager",
                body: "Previsualisation locale d'une notification push.",
                url: "/dashboard/notifications",
            });
            toast.success("Previsualisation envoyee au service worker.");
        } catch (error: any) {
            toast.error(error?.message || "Impossible de previsualiser la notification.");
        }
    };

    const fetchCenter = async () => {
        try {
            setLoading(true);
            const response = await api.get("/notifications/school-center");
            setCenter(response.data);
            setConfig(response.data.config);
            setSendForm((current) => ({
                ...current,
                subject: response.data.templates.courteous.subject,
                message: response.data.templates.courteous.message,
            }));
        } catch (error) {
            console.warn("Erreur centre notifications", {
                message: getApiErrorMessage(error, "Impossible de charger le centre notifications."),
            });
            toast.error("Impossible de charger le centre notifications.");
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchCenter();
    }, []);
    const history = useMemo(() => {
        const term = historySearch.trim().toLowerCase();
        const rows = center?.history || [];
        if (!term) return rows;
        return rows.filter((row) =>
            row.studentName.toLowerCase().includes(term) ||
            row.subject.toLowerCase().includes(term) ||
            row.channel.toLowerCase().includes(term),
        );
    }, [center, historySearch]);

    const toggleChannel = (value: "EMAIL" | "WHATSAPP") => {
        setSendForm((current) => {
            const exists = current.channels.includes(value);
            const nextChannels = exists
                ? current.channels.filter((channel) => channel !== value)
                : [...current.channels, value];
            return {
                ...current,
                channels: nextChannels.length > 0 ? nextChannels : [value],
            };
        });
    };

    const toggleTriggerChannel = (trigger: ReminderTrigger, channel: "EMAIL" | "WHATSAPP") => {
        if (!config) return;
        const exists = config.triggers[trigger].channels.includes(channel);
        const nextChannels = exists
            ? config.triggers[trigger].channels.filter((item) => item !== channel)
            : [...config.triggers[trigger].channels, channel];
        setConfig({
            ...config,
            triggers: {
                ...config.triggers,
                [trigger]: {
                    ...config.triggers[trigger],
                    channels: nextChannels.length > 0 ? nextChannels : [channel],
                },
            },
        });
    };

    const applyTemplate = (kind: "courteous" | "firm") => {
        if (!center) return;
        setSendForm((current) => ({
            ...current,
            subject: center.templates[kind].subject,
            message: center.templates[kind].message,
        }));
    };

    const openBatchReminder = (targetType: "OVERDUE" | "DUE_SOON") => {
        if (!center) return;
        setSendForm({
            targetType,
            channels: ["EMAIL", "WHATSAPP"],
            subject: targetType === "OVERDUE" ? center.templates.firm.subject : center.templates.courteous.subject,
            message: targetType === "OVERDUE" ? center.templates.firm.message : center.templates.courteous.message,
            studentIds: [],
        });
        setIsSendOpen(true);
    };

    const openStudentReminder = (candidate: ReminderCandidate) => {
        if (!center) return;
        setSendForm({
            targetType: "STUDENT_IDS",
            channels: ["EMAIL", "WHATSAPP"],
            subject: candidate.status === "OVERDUE" ? center.templates.firm.subject : center.templates.courteous.subject,
            message: candidate.status === "OVERDUE" ? center.templates.firm.message : center.templates.courteous.message,
            studentIds: [candidate.studentId],
        });
        setIsSendOpen(true);
    };

    const handleSend = async () => {
        if (!sendForm.message.trim() || sendForm.channels.length === 0) {
            toast.error("Message et canal obligatoires.");
            return;
        }
        if (sendForm.targetType === "STUDENT_IDS" && sendForm.studentIds.length === 0) {
            toast.error("Aucun eleve cible pour cet envoi.");
            return;
        }

        try {
            setSending(true);
            const response = await api.post("/notifications/school-center/send", sendForm);
            toast.success(`Envoi termine: ${response.data.summary.delivered} succes, ${response.data.summary.failed} echec(s).`);
            setIsSendOpen(false);
            await fetchCenter();
        } catch (error: any) {
            toast.error(error.response?.data?.message || "Erreur lors de l'envoi.");
        } finally {
            setSending(false);
        }
    };

    const handleSaveConfig = async () => {
        if (!config) return;
        try {
            setSavingConfig(true);
            await api.patch("/notifications/school-center/config", config);
            toast.success("Configuration enregistree.");
            await fetchCenter();
        } catch (error: any) {
            toast.error(error.response?.data?.message || "Erreur lors de l'enregistrement.");
        } finally {
            setSavingConfig(false);
        }
    };

    const handleInstallApp = async () => {
        const result = await pwa.requestInstall();
        if (result?.outcome === "accepted") {
            toast.success("Installation demarree.");
            syncBrowserPwaState();
            return;
        }

        if (pwa.isInstalled) {
            toast.success("Application deja installee.");
            return;
        }

        toast.message("Installation non disponible depuis ce navigateur. Utilisez le menu du navigateur pour ajouter l'application a l'ecran d'accueil.");
    };

    const handleRequestPushPermission = async () => {
        const permission = await pwa.requestNotificationPermission();
        if (permission === "granted") {
            toast.success("Permission navigateur accordee.");
        } else if (permission === "denied") {
            toast.error("Permission navigateur refusee.");
        } else if (permission === "unsupported") {
            toast.error("Notifications navigateur non supportees.");
        }

        if (config) {
            setConfig({
                ...config,
                webPush: {
                    ...config.webPush,
                    permission: permission === "unsupported" ? "unsupported" : permission,
                },
            });
        }
    };

    const toggleWebPushCategory = (key: keyof SchoolNotificationConfig["webPush"]["categories"]) => {
        if (!config) return;
        setConfig({
            ...config,
            webPush: {
                ...config.webPush,
                categories: {
                    ...config.webPush.categories,
                    [key]: !config.webPush.categories[key],
                },
            },
        });
    };

    useEffect(() => {
        if (!config) return;
        setConfig((current) => current ? {
            ...current,
            webPush: {
                ...current.webPush,
                installed: pwa.isInstalled,
                permission: pwa.notificationPermission === "unsupported" ? "unsupported" : pwa.notificationPermission,
            },
        } : current);
    }, [pwa.isInstalled, pwa.notificationPermission]);

    if (loading || !center || !config) {
        return <div className="p-6 text-sm text-slate-500">Chargement du centre notifications...</div>;
    }

    return (
        <div className="p-6 space-y-6">
            <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
                <div>
                    <h1 className="text-3xl font-bold tracking-tight">Notifications et relances</h1>
                    <p className="text-slate-500">Historique des envois, relances de paiement et configuration automatique.</p>
                </div>
                {canManage && (
                    <Dialog open={isSendOpen} onOpenChange={setIsSendOpen}>
                        <DialogTrigger asChild>
                            <Button className="bg-indigo-600 hover:bg-indigo-700 text-white gap-2">
                                <Send size={16} /> Envoyer une relance
                            </Button>
                        </DialogTrigger>
                        <DialogContent className="sm:max-w-[620px]">
                            <DialogHeader>
                                <DialogTitle>Envoyer une notification</DialogTitle>
                                <DialogDescription>
                                    Les canaux sont journalises dans l'application. Les livraisons echouent si email ou telephone manquent.
                                </DialogDescription>
                            </DialogHeader>
                            <div className="space-y-4 py-4">
                                <div className="grid grid-cols-2 gap-4">
                                    <div className="space-y-2">
                                        <Label>Cible</Label>
                                        <Select value={sendForm.targetType} onValueChange={(value: "OVERDUE" | "DUE_SOON" | "STUDENT_IDS") => setSendForm((current) => ({ ...current, targetType: value, studentIds: value === "STUDENT_IDS" ? current.studentIds : [] }))}>
                                            <SelectTrigger><SelectValue /></SelectTrigger>
                                            <SelectContent>
                                                <SelectItem value="OVERDUE">Eleves en retard</SelectItem>
                                                <SelectItem value="DUE_SOON">Echeances proches</SelectItem>
                                                <SelectItem value="STUDENT_IDS">Eleve cible</SelectItem>
                                            </SelectContent>
                                        </Select>
                                    </div>
                                    <div className="space-y-2">
                                        <Label>Canaux</Label>
                                        <div className="flex gap-2">
                                            {CHANNEL_OPTIONS.map((channel) => (
                                                <Button key={channel.value} type="button" variant={sendForm.channels.includes(channel.value) ? "default" : "outline"} className={sendForm.channels.includes(channel.value) ? "bg-indigo-600 hover:bg-indigo-700" : ""} onClick={() => toggleChannel(channel.value)}>
                                                    <channel.icon className="mr-2 h-4 w-4" /> {channel.label}
                                                </Button>
                                            ))}
                                        </div>
                                    </div>
                                </div>
                                <div className="flex gap-2">
                                    <Button type="button" variant="outline" onClick={() => applyTemplate("courteous")}>Modele courtois</Button>
                                    <Button type="button" variant="outline" onClick={() => applyTemplate("firm")}>Modele ferme</Button>
                                </div>
                                <div className="space-y-2">
                                    <Label>Sujet</Label>
                                    <Input value={sendForm.subject} onChange={(event) => setSendForm((current) => ({ ...current, subject: event.target.value }))} />
                                </div>
                                <div className="space-y-2">
                                    <Label>Message</Label>
                                    <Textarea className="min-h-[120px]" value={sendForm.message} onChange={(event) => setSendForm((current) => ({ ...current, message: event.target.value }))} />
                                </div>
                            </div>
                            <DialogFooter>
                                <Button variant="outline" onClick={() => setIsSendOpen(false)}>Annuler</Button>
                                <Button onClick={handleSend} disabled={sending} className="bg-indigo-600 hover:bg-indigo-700">
                                    {sending ? "Envoi..." : "Envoyer"}
                                </Button>
                            </DialogFooter>
                        </DialogContent>
                    </Dialog>
                )}
            </div>

            <div className="grid gap-4 md:grid-cols-4">
                <Card className="bg-indigo-50 border-indigo-100">
                    <CardHeader className="pb-2"><CardTitle className="text-sm font-semibold text-indigo-700">Envois aujourd'hui</CardTitle></CardHeader>
                    <CardContent><div className="text-2xl font-bold text-indigo-900">{center.summary.sentToday}</div></CardContent>
                </Card>
                <Card className="bg-emerald-50 border-emerald-100">
                    <CardHeader className="pb-2"><CardTitle className="text-sm font-semibold text-emerald-700">Succes</CardTitle></CardHeader>
                    <CardContent><div className="text-2xl font-bold text-emerald-900">{center.summary.delivered}</div></CardContent>
                </Card>
                <Card className="bg-red-50 border-red-100">
                    <CardHeader className="pb-2"><CardTitle className="text-sm font-semibold text-red-700">Echecs</CardTitle></CardHeader>
                    <CardContent><div className="text-2xl font-bold text-red-900">{center.summary.failed}</div></CardContent>
                </Card>
                <Card className="bg-amber-50 border-amber-100">
                    <CardHeader className="pb-2"><CardTitle className="text-sm font-semibold text-amber-700">Relances semaine</CardTitle></CardHeader>
                    <CardContent><div className="text-2xl font-bold text-amber-900">{center.summary.sentThisWeek}</div></CardContent>
                </Card>
            </div>

            <div className="grid gap-6 lg:grid-cols-2">
                <Card>
                    <CardHeader className="flex flex-row items-center justify-between">
                        <CardTitle className="text-lg font-semibold">Eleves en retard</CardTitle>
                        {canManage && <Button variant="outline" onClick={() => openBatchReminder("OVERDUE")}>Relancer tous</Button>}
                    </CardHeader>
                    <CardContent className="p-0">
                        <Table>
                            <TableHeader>
                                <TableRow>
                                    <TableHead>Eleve</TableHead>
                                    <TableHead>Formation</TableHead>
                                    <TableHead>Reste</TableHead>
                                    <TableHead>Retard</TableHead>
                                    <TableHead className="text-right">Action</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {center.reminderCandidates.overdue.length === 0 ? (
                                    <TableRow><TableCell colSpan={5} className="py-10 text-center text-slate-400">Aucun retard detecte.</TableCell></TableRow>
                                ) : center.reminderCandidates.overdue.slice(0, 12).map((candidate) => (
                                    <TableRow key={candidate.enrollmentId}>
                                        <TableCell>
                                            <div className="font-medium text-slate-900">{candidate.studentName}</div>
                                            <div className="text-xs text-slate-500">{candidate.studentEmail || candidate.studentPhone || "Sans contact"}</div>
                                        </TableCell>
                                        <TableCell>{candidate.language} {candidate.level}</TableCell>
                                        <TableCell>{candidate.balance.toLocaleString()} FCFA</TableCell>
                                        <TableCell><Badge className="bg-red-100 text-red-700">{candidate.daysLate} j</Badge></TableCell>
                                        <TableCell className="text-right">{canManage ? <Button size="sm" variant="ghost" onClick={() => openStudentReminder(candidate)}>Relancer</Button> : null}</TableCell>
                                    </TableRow>
                                ))}
                            </TableBody>
                        </Table>
                    </CardContent>
                </Card>

                <Card>
                    <CardHeader className="flex flex-row items-center justify-between">
                        <CardTitle className="text-lg font-semibold">Echeances proches</CardTitle>
                        {canManage && <Button variant="outline" onClick={() => openBatchReminder("DUE_SOON")}>Relancer tous</Button>}
                    </CardHeader>
                    <CardContent className="p-0">
                        <Table>
                            <TableHeader>
                                <TableRow>
                                    <TableHead>Eleve</TableHead>
                                    <TableHead>Formation</TableHead>
                                    <TableHead>Reste</TableHead>
                                    <TableHead>Echeance</TableHead>
                                    <TableHead className="text-right">Action</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {center.reminderCandidates.dueSoon.length === 0 ? (
                                    <TableRow><TableCell colSpan={5} className="py-10 text-center text-slate-400">Aucune echeance proche.</TableCell></TableRow>
                                ) : center.reminderCandidates.dueSoon.slice(0, 12).map((candidate) => (
                                    <TableRow key={candidate.enrollmentId}>
                                        <TableCell>
                                            <div className="font-medium text-slate-900">{candidate.studentName}</div>
                                            <div className="text-xs text-slate-500">{candidate.studentEmail || candidate.studentPhone || "Sans contact"}</div>
                                        </TableCell>
                                        <TableCell>{candidate.language} {candidate.level}</TableCell>
                                        <TableCell>{candidate.balance.toLocaleString()} FCFA</TableCell>
                                        <TableCell><Badge className="bg-amber-100 text-amber-700">J-{candidate.daysUntilDue}</Badge></TableCell>
                                        <TableCell className="text-right">{canManage ? <Button size="sm" variant="ghost" onClick={() => openStudentReminder(candidate)}>Relancer</Button> : null}</TableCell>
                                    </TableRow>
                                ))}
                            </TableBody>
                        </Table>
                    </CardContent>
                </Card>
            </div>
            <Card>
                <CardHeader className="flex flex-row items-center justify-between">
                    <CardTitle className="text-lg font-semibold flex items-center gap-2">
                        <Settings2 size={18} className="text-indigo-600" /> Configuration automatique
                    </CardTitle>
                    {canConfigure && (
                        <Button onClick={handleSaveConfig} disabled={savingConfig} className="bg-indigo-600 hover:bg-indigo-700">
                            {savingConfig ? "Enregistrement..." : "Sauvegarder"}
                        </Button>
                    )}
                </CardHeader>
                <CardContent className="space-y-4">
                    <div className="flex items-center justify-between rounded-lg border p-4">
                        <div>
                            <p className="font-medium text-slate-900">Activer les relances automatiques</p>
                            <p className="text-sm text-slate-500">Traitement quotidien par le scheduler backend.</p>
                        </div>
                        <Switch checked={config.automaticEnabled} disabled={!canConfigure} onCheckedChange={(checked) => setConfig({ ...config, automaticEnabled: checked })} />
                    </div>
                    <div className="space-y-2">
                        <Label>Ne pas renvoyer avant (heures)</Label>
                        <Input type="number" min="1" disabled={!canConfigure} value={config.skipIfSentWithinHours} onChange={(event) => setConfig({ ...config, skipIfSentWithinHours: Number(event.target.value) || 24 })} className="max-w-40" />
                    </div>
                    <div className="space-y-3">
                        {(Object.keys(config.triggers) as ReminderTrigger[]).map((trigger) => (
                            <div key={trigger} className="rounded-lg border p-4 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
                                <div>
                                    <p className="font-medium text-slate-900">{TRIGGER_LABELS[trigger]}</p>
                                    <p className="text-sm text-slate-500">Canaux actifs pour ce declencheur.</p>
                                </div>
                                <div className="flex items-center gap-3 flex-wrap">
                                    <Switch checked={config.triggers[trigger].enabled} disabled={!canConfigure} onCheckedChange={(checked) => setConfig({ ...config, triggers: { ...config.triggers, [trigger]: { ...config.triggers[trigger], enabled: checked } } })} />
                                    {CHANNEL_OPTIONS.map((channel) => (
                                        <Button key={channel.value} type="button" variant={config.triggers[trigger].channels.includes(channel.value) ? "default" : "outline"} disabled={!canConfigure} className={config.triggers[trigger].channels.includes(channel.value) ? "bg-indigo-600 hover:bg-indigo-700" : ""} onClick={() => toggleTriggerChannel(trigger, channel.value)}>
                                            <channel.icon className="mr-2 h-4 w-4" /> {channel.label}
                                        </Button>
                                    ))}
                                </div>
                            </div>
                        ))}
                    </div>
                </CardContent>
            </Card>

            <Card>
                <CardHeader className="flex flex-row items-center justify-between">
                    <CardTitle className="text-lg font-semibold flex items-center gap-2">
                        <Smartphone size={18} className="text-indigo-600" /> PWA et notifications push
                    </CardTitle>
                    {canConfigure ? (
                        <Button onClick={handleSaveConfig} disabled={savingConfig} variant="outline">
                            {savingConfig ? "Enregistrement..." : "Sauvegarder push"}
                        </Button>
                    ) : null}
                </CardHeader>
                <CardContent className="space-y-4">
                    <div className="grid gap-4 md:grid-cols-4">
                        <div className="rounded-lg border p-4">
                            <p className="text-xs uppercase tracking-wide text-slate-400">Application</p>
                            <p className="mt-2 font-semibold text-slate-900">{pwa.isInstalled ? "Installee" : "Navigateur"}</p>
                        </div>
                        <div className="rounded-lg border p-4">
                            <p className="text-xs uppercase tracking-wide text-slate-400">Service Worker</p>
                            <p className="mt-2 font-semibold text-slate-900">{pwa.serviceWorkerReady ? "Actif" : "Inactif"}</p>
                        </div>
                        <div className="rounded-lg border p-4">
                            <p className="text-xs uppercase tracking-wide text-slate-400">Connexion</p>
                            <p className="mt-2 font-semibold text-slate-900">{pwa.isOnline ? "En ligne" : "Hors ligne"}</p>
                        </div>
                        <div className="rounded-lg border p-4">
                            <p className="text-xs uppercase tracking-wide text-slate-400">Permission push</p>
                            <p className="mt-2 font-semibold text-slate-900">{pwa.notificationPermission}</p>
                        </div>
                        <div className="rounded-lg border p-4">
                            <p className="text-xs uppercase tracking-wide text-slate-400">Abonnements sync</p>
                            <p className="mt-2 font-semibold text-slate-900">{center.summary.webPushSubscriptions}</p>
                        </div>
                    </div>

                    <div className="flex flex-wrap gap-2">
                        <Button variant="outline" onClick={handleInstallApp}>
                            <Smartphone className="mr-2 h-4 w-4" /> {pwa.canInstall ? "Installer l'application" : "Conseils d'installation"}
                        </Button>
                        <Button variant="outline" onClick={handleRequestPushPermission}>
                            <Bell className="mr-2 h-4 w-4" /> Autoriser les notifications navigateur
                        </Button>
                        <Button variant="outline" onClick={handleSubscribePush} disabled={!pwa.supportsPush || pwa.isPushSubscribed}>
                            <Plus className="mr-2 h-4 w-4" /> {pwa.isPushSubscribed ? "Abonnement actif" : "Synchroniser abonnement push"}
                        </Button>
                        <Button variant="outline" onClick={handleUnsubscribePush} disabled={!pwa.supportsPush || !pwa.isPushSubscribed}>
                            <AlertTriangle className="mr-2 h-4 w-4" /> Retirer l'abonnement
                        </Button>
                        <Button variant="outline" onClick={handlePreviewPush} disabled={!pwa.serviceWorkerReady || pwa.notificationPermission !== "granted"}>
                            <Eye className="mr-2 h-4 w-4" /> Previsualiser
                        </Button>
                    </div>

                    <div className="flex items-center justify-between rounded-lg border p-4">
                        <div>
                            <p className="font-medium text-slate-900">Activer les notifications push web</p>
                            <p className="text-sm text-slate-500">
                                L'abonnement navigateur est synchronise avec l'API. Un provider serveur reste necessaire pour l'envoi internet hors session.
                            </p>
                        </div>
                        <Switch
                            checked={config.webPush.enabled}
                            disabled={!canConfigure}
                            onCheckedChange={(checked) =>
                                setConfig({
                                    ...config,
                                    webPush: {
                                        ...config.webPush,
                                        enabled: checked,
                                        installed: pwa.isInstalled,
                                        permission: pwa.notificationPermission === "unsupported" ? "unsupported" : pwa.notificationPermission,
                                    },
                                })
                            }
                        />
                    </div>

                    <div className="grid gap-3 md:grid-cols-2">
                        {(Object.keys(config.webPush.categories) as Array<keyof SchoolNotificationConfig["webPush"]["categories"]>).map((key) => (
                            <div key={key} className="flex items-center justify-between rounded-lg border p-4">
                                <div>
                                    <p className="font-medium text-slate-900">{WEB_PUSH_LABELS[key]}</p>
                                    <p className="text-xs text-slate-500">Preference de notification navigateur pour cette categorie.</p>
                                </div>
                                <Switch
                                    checked={config.webPush.categories[key]}
                                    disabled={!canConfigure || !config.webPush.enabled}
                                    onCheckedChange={() => toggleWebPushCategory(key)}
                                />
                            </div>
                        ))}
                    </div>
                </CardContent>
            </Card>

            <Card>
                <CardHeader className="flex flex-row items-center justify-between">
                    <CardTitle className="text-lg font-semibold flex items-center gap-2">
                        <Bell size={18} className="text-indigo-600" /> Historique des envois
                    </CardTitle>
                    <div className="relative w-72">
                        <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
                        <Input className="pl-8" placeholder="Rechercher un eleve, sujet, canal..." value={historySearch} onChange={(event) => setHistorySearch(event.target.value)} />
                    </div>
                </CardHeader>
                <CardContent className="p-0">
                    <Table>
                        <TableHeader className="bg-slate-50/50">
                            <TableRow>
                                <TableHead>Date</TableHead>
                                <TableHead>Eleve</TableHead>
                                <TableHead>Canal</TableHead>
                                <TableHead>Type</TableHead>
                                <TableHead>Sujet</TableHead>
                                <TableHead>Statut</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {history.length === 0 ? (
                                <TableRow><TableCell colSpan={6} className="py-16 text-center text-slate-400">Aucun envoi pour le moment.</TableCell></TableRow>
                            ) : history.map((row) => (
                                <TableRow key={row.id} className="hover:bg-slate-50">
                                    <TableCell className="text-xs text-slate-500">{new Date(row.sentAt).toLocaleString()}</TableCell>
                                    <TableCell>{row.studentName}</TableCell>
                                    <TableCell><Badge variant="outline">{row.channel}</Badge></TableCell>
                                    <TableCell><Badge variant="secondary">{row.reminderTrigger || row.type}</Badge></TableCell>
                                    <TableCell>
                                        <div className="font-medium text-slate-900">{row.subject}</div>
                                        {row.error ? <div className="text-xs text-red-600">{row.error}</div> : null}
                                    </TableCell>
                                    <TableCell>
                                        <Badge className={row.status === "DELIVERED" ? "bg-emerald-100 text-emerald-700" : "bg-red-100 text-red-700"}>
                                            {row.status}
                                        </Badge>
                                    </TableCell>
                                </TableRow>
                            ))}
                        </TableBody>
                    </Table>
                </CardContent>
            </Card>
        </div>
    );
}
