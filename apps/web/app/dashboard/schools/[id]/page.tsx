"use client";

import { useState, useEffect } from "react";
import { useParams, useRouter } from "next/navigation";
import api from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Skeleton } from "@/components/ui/skeleton";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
    ChevronLeft,
    Globe,
    MapPin,
    Calendar,
    Shield,
    Users,
    GraduationCap,
    CheckCircle2,
    ArrowUpRight,
    TrendingUp,
    BarChart3,
    FileText,
    Trash2,
    AlertCircle as AlertIcon,
    Search,
    Download,
    Mail,
    Loader2,
    Lock,
    RefreshCcw,
    Eye,
    History,
    FileCheck,
    MoreVertical
} from "lucide-react";
import {
    Tabs,
    TabsContent,
    TabsList,
    TabsTrigger
} from "@/components/ui/tabs";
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
} from "@/components/ui/dialog";
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
    AreaChart,
    Area,
    XAxis,
    YAxis,
    CartesianGrid,
    Tooltip,
    ResponsiveContainer,
    LineChart,
    Line,
    PieChart as RePieChart,
    Pie,
    Cell,
    Legend,
    BarChart,
    Bar
} from "recharts";

const COLORS = ['#6366f1', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6', '#ec4899'];

interface User {
    id: string;
    email: string;
    role: string;
    name?: string;
    firstName?: string;
    lastName?: string;
    isActive: boolean;
    lastLoginAt?: string;
}

interface Student {
    id: string;
    name: string;
    email?: string;
    phone?: string;
}

interface Plan {
    id: string;
    name: string;
    price: number;
    durationDays: number;
    features: string | string[];
}

interface RenewalRequest {
    id: string;
    plan: Plan;
    durationMonths: number;
    amount?: number;
    status: string;
    requestedAt: string;
    processedAt?: string;
    notes?: string;
}

interface AuditLog {
    id: string;
    action: string;
    userEmail: string;
    createdAt: string;
    details?: string;
}

interface SchoolTransaction {
    id: string;
    amount: number;
    currency: string;
    method: string;
    reference?: string | null;
    status: string;
    createdAt: string;
    plan?: { name?: string | null } | null;
    admin?: { id?: string; name?: string | null; email?: string | null } | null;
}

interface SubscriptionDetails {
    school: {
        id: string;
        name: string;
        city?: string | null;
        country?: string | null;
        contactEmail?: string | null;
        plan?: {
            id: string;
            name: string;
            displayName?: string | null;
            priceMonth?: number | null;
            priceYear?: number | null;
        } | null;
        subscriptionStart?: string | null;
        subscriptionEnd?: string | null;
        subscriptionStatus: "ACTIVE" | "EXPIRED" | "TRIAL" | "SUSPENDED" | "GRACE_PERIOD";
        daysRemaining?: number | null;
        discountPercentage?: number;
        lastSuccessfulPayment?: {
            id: string;
            amount: number;
            createdAt: string;
            method: string;
            reference?: string | null;
        } | null;
    };
    financials: {
        totalValidated: number;
        monthValidated: number;
        totalTransactions: number;
        successfulTransactions: number;
        lastPaymentAt?: string | null;
    };
    renewalRequests: RenewalRequest[];
    transactions: SchoolTransaction[];
    timeline: Array<{
        id: string;
        occurredAt: string;
        type: string;
        label: string;
        details?: any;
    }>;
}

interface GlobalCommunication {
    id: string;
    title: string;
    message: string;
    type: string;
    priority: string;
    channels: string;
    status: string;
    sendAt?: string;
    sentAt?: string;
    createdAt: string;
    recipientCount: number;
    sentCount: number;
    readCount: number;
}

interface School {
    id: string;
    name: string;
    domain: string;
    logoUrl?: string;
    address?: string;
    city?: string;
    phone?: string;
    contactEmail?: string;
    primaryColor?: string;
    secondaryColor?: string;
    createdAt: string;
    planId?: string;
    plan?: Plan;
    subscriptionEnd?: string;
    subscriptionStatus: "ACTIVE" | "EXPIRED" | "TRIAL" | "SUSPENDED" | "GRACE_PERIOD";
    trialResetUsed: boolean;
    discountPercentage: number;
    discountExpiry?: string;
    users: User[];
    students: Student[];
    renewalRequests: RenewalRequest[];
    auditLogs: AuditLog[];
    featureOverrides?: Record<string, boolean>;
    _count?: {
        users: number;
        students: number;
    };
}

interface EffectiveFeature {
    key: string;
    enabledByPlan: boolean;
    overrideValue: boolean | null;
    effectiveValue: boolean;
    source: 'plan' | 'override';
}

const ALL_FEATURES = [
    { key: "students_crud", label: "Gestion élèves (CRUD)" },
    { key: "enrollments", label: "Gestion inscriptions" },
    { key: "payments", label: "Enregistrement paiements" },
    { key: "receipts_pdf", label: "Génération reçus PDF" },
    { key: "exports_csv", label: "Exports CSV/Excel" },
    { key: "notifications_inapp", label: "Notifications in-app" },
    { key: "advanced_filters", label: "Filtres avancés" },
    { key: "smart_search", label: "Recherche intelligente" },
    { key: "reporting_charts", label: "Reporting & graphiques" },
    { key: "notifications_email", label: "Notifications email" },
    { key: "notifications_whatsapp", label: "Notifications WhatsApp" },
    { key: "auto_backups", label: "Sauvegardes automatiques" },
    { key: "audit_logs", label: "Audit logs complet" },
    { key: "certificates_pdf", label: "Certificats & attestations" },
    { key: "branding_custom", label: "Branding personnalisé" },
    { key: "templates_custom", label: "Templates personnalisables" },
    { key: "exports_pdf", label: "Export PDF rapports" },
    { key: "priority_support", label: "Support prioritaire (<4h)" },
];


export default function SchoolDetailPage() {
    const { id } = useParams();
    const router = useRouter();
    const [school, setSchool] = useState<School | null>(null);
    const [loading, setLoading] = useState(true);
    const [effectiveFeatures, setEffectiveFeatures] = useState<Record<string, EffectiveFeature>>({});
    const [featuresLoading, setFeaturesLoading] = useState(false);


    const [activeTab, setActiveTab] = useState("overview");
    const [plans, setPlans] = useState<Plan[]>([]);
    const [selectedPlanId, setSelectedPlanId] = useState("");

    const [isActionModalOpen, setIsActionModalOpen] = useState(false);
    const [currentAction, setCurrentAction] = useState<string | null>(null);
    const [actionReason, setActionReason] = useState("");
    const [actionData, setActionData] = useState<any>({});

    const [isInviteModalOpen, setIsInviteModalOpen] = useState(false);
    const [inviteData, setInviteData] = useState({
        email: "",
        firstName: "",
        lastName: "",
        role: "SCHOOL_ADMIN"
    });

    const [isRenewalModalOpen, setIsRenewalModalOpen] = useState(false);
    const [renewalAction, setRenewalAction] = useState<"approve" | "reject" | null>(null);
    const [selectedRequest, setSelectedRequest] = useState<any>(null);
    const [rejectionNotes, setRejectionNotes] = useState("");

    const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
    const [deleteConfirmName, setDeleteConfirmName] = useState("");

    const [overviewStats, setOverviewStats] = useState<any>(null);
    const [documents, setDocuments] = useState<any[]>([]);
    const [analytics, setAnalytics] = useState<any>(null);
    const [schoolStats, setSchoolStats] = useState<any>(null);
    const [isUploading, setIsUploading] = useState(false);
    const [subscriptionDetails, setSubscriptionDetails] = useState<SubscriptionDetails | null>(null);
    const [subscriptionLoading, setSubscriptionLoading] = useState(false);
    const [communications, setCommunications] = useState<GlobalCommunication[]>([]);
    const [communicationsLoading, setCommunicationsLoading] = useState(false);
    const [isSendingCommunication, setIsSendingCommunication] = useState(false);
    const [communicationForm, setCommunicationForm] = useState({
        title: "",
        message: "",
        priority: "HIGH",
    });

    const fetchSchool = async () => {
        try {
            setLoading(true);
            const response = await api.get(`/schools/${id}`);
            setSchool(response.data);
            fetchFeatures();
        } catch (error) {
            console.error("Failed to fetch school details", error);
            router.push("/dashboard/schools");
        } finally {
            setLoading(false);
        }
    };

    const fetchFeatures = async () => {
        try {
            setFeaturesLoading(true);
            const response = await api.get(`/schools/${id}/features`);
            setEffectiveFeatures(response.data);
        } catch (error) {
            console.error("Failed to fetch features", error);
        } finally {
            setFeaturesLoading(false);
        }
    };

    const toggleFeatureOverride = async (featureKey: string, currentValue: boolean) => {
        try {
            const feature = effectiveFeatures[featureKey];
            if (feature?.source === 'override') {
                // If it's already an override, maybe we want to remove it or flip it.
                // For simplicity, let's just flip it.
                await api.patch(`/schools/${id}/feature-override`, {
                    feature: featureKey,
                    enabled: !currentValue
                });
            } else {
                // Not an override, so we create one that is the opposite of the plan value.
                await api.patch(`/schools/${id}/feature-override`, {
                    feature: featureKey,
                    enabled: !currentValue
                });
            }
            fetchFeatures();
        } catch (error) {
            alert("Erreur lors de la modification de la dérogation");
        }
    };

    const removeOverride = async (featureKey: string) => {
        try {
            await api.delete(`/schools/${id}/feature-override/${featureKey}`);
            fetchFeatures();
        } catch (error) {
            alert("Erreur lors de la suppression de la dérogation");
        }
    };

    const fetchOverviewStats = async () => {
        try {
            const response = await api.get(`/schools/${id}/overview-stats`);
            setOverviewStats(response.data);
        } catch (error) {
            console.error("Failed to fetch overview stats", error);
        }
    };

    const fetchPlans = async () => {
        try {
            const response = await api.get("/plans");
            setPlans(response.data);
            if (response.data.length > 0) setSelectedPlanId(response.data[0].id);
        } catch (error) {
            console.error("Failed to fetch plans", error);
        }
    };

    const fetchDocuments = async () => {
        try {
            const response = await api.get(`/schools/${id}/documents`);
            setDocuments(response.data);
        } catch (error) {
            console.error("Failed to fetch documents", error);
        }
    };

    const fetchAnalytics = async () => {
        try {
            const response = await api.get(`/schools/${id}/analytics`);
            setAnalytics(response.data);
        } catch (error) {
            console.error("Failed to fetch analytics", error);
        }
    };

    const fetchSchoolStats = async () => {
        try {
            const response = await api.get(`/schools/${id}/stats?period=30`);
            setSchoolStats(response.data);
        } catch (error) {
            console.error("Failed to fetch school stats", error);
        }
    };

    const fetchSubscriptionDetails = async () => {
        try {
            setSubscriptionLoading(true);
            const response = await api.get(`/subscriptions/school/${id}`);
            setSubscriptionDetails(response.data);
        } catch (error) {
            console.error("Failed to fetch school subscription details", error);
        } finally {
            setSubscriptionLoading(false);
        }
    };

    const fetchCommunications = async () => {
        try {
            setCommunicationsLoading(true);
            const response = await api.get("/notifications/global");
            const all = Array.isArray(response.data) ? response.data : [];

            const filtered = all.filter((item: any) => {
                if (!item?.targetFilter) return false;
                try {
                    const parsed = JSON.parse(item.targetFilter);
                    const schoolIds = Array.isArray(parsed?.schoolIds) ? parsed.schoolIds : [];
                    return schoolIds.includes(String(id));
                } catch {
                    return false;
                }
            });

            setCommunications(filtered.slice(0, 25));
        } catch (error) {
            console.error("Failed to fetch communications", error);
        } finally {
            setCommunicationsLoading(false);
        }
    };

    useEffect(() => {
        if (id) {
            fetchSchool();
            fetchPlans();
            fetchDocuments();
            fetchAnalytics();
            fetchOverviewStats();
            fetchSchoolStats();
            fetchSubscriptionDetails();
            fetchCommunications();
        }
    }, [id]);

    const handleSendCommunication = async () => {
        if (!communicationForm.title.trim() || !communicationForm.message.trim()) {
            alert("Titre et message obligatoires.");
            return;
        }

        try {
            setIsSendingCommunication(true);
            await api.post("/notifications/global", {
                title: communicationForm.title.trim(),
                message: communicationForm.message.trim(),
                type: "ANNOUNCEMENT",
                priority: communicationForm.priority,
                channels: ["IN_APP", "EMAIL"],
                target: {
                    schoolIds: [String(id)],
                    roles: ["SCHOOL_ADMIN", "SECRETARY"],
                },
                sendAt: new Date().toISOString(),
            });

            alert("Communication envoyée.");
            setCommunicationForm({ title: "", message: "", priority: "HIGH" });
            fetchCommunications();
        } catch (error: any) {
            alert(error?.response?.data?.message || "Erreur lors de l'envoi.");
        } finally {
            setIsSendingCommunication(false);
        }
    };

    const getTxStatusBadge = (status: string) => {
        if (status === "SUCCESS") {
            return <Badge variant="outline" className="bg-emerald-100 text-emerald-700 border-0">SUCCESS</Badge>;
        }

        if (status === "PENDING") {
            return <Badge variant="outline" className="bg-amber-100 text-amber-700 border-0">PENDING</Badge>;
        }

        if (status === "FAILED") {
            return <Badge variant="outline" className="bg-red-100 text-red-700 border-0">FAILED</Badge>;
        }

        return <Badge variant="outline">{status}</Badge>;
    };

    const handleInvite = async () => {
        if (!inviteData.email || !inviteData.firstName || !inviteData.lastName) {
            alert("Tous les champs sont obligatoires");
            return;
        }
        try {
            await api.post(`/schools/${id}/users/invite`, inviteData);
            alert("Invitation envoyée");
            setIsInviteModalOpen(false);
            setInviteData({ email: "", firstName: "", lastName: "", role: "SCHOOL_ADMIN" });
            fetchSchool();
        } catch (error: any) {
            alert(error.response?.data?.message || "Erreur lors de l'invitation");
        }
    };

    const handleUserAction = async (userId: string, action: string) => {
        try {
            if (action === "resend") {
                await api.post(`/schools/${id}/users/${userId}/resend-invitation`);
                alert("Invitation renvoyée");
            } else if (action === "toggle_status") {
                const user = school?.users.find(u => u.id === userId);
                await api.patch(`/schools/${id}/users/${userId}`, { isActive: !user?.isActive });
                alert("Statut mis à jour");
                fetchSchool();
            } else if (action === "reset_password") {
                if (!confirm("Envoyer un email de réinitialisation ?")) return;
                await api.post(`/schools/${id}/users/${userId}/reset-password`);
                alert("Email de réinitialisation envoyé");
            }
        } catch (error: any) {
            alert(error.response?.data?.message || "Erreur lors de l'action");
        }
    };

    const handleAction = async () => {
        if (!currentAction) return;
        if (!school) return;
        if (currentAction === "payment") {
            const amount = Number(actionData.amount);
            if (!amount || amount <= 0) {
                alert("Montant invalide.");
                return;
            }
        } else if (!actionReason || (currentAction === 'suspend' && actionReason.length < 20)) {
            alert("Motif obligatoire (min 20 chars pour suspension)");
            return;
        }

        try {
            let endpoint = "";
            let payload: any = { reason: actionReason };

            switch (currentAction) {
                case "payment":
                    endpoint = `/subscriptions/school/${id}/payments`;
                    payload = {
                        amount: Number(actionData.amount),
                        method: actionData.method || "MANUAL",
                        reference: actionData.reference || undefined,
                        notes: actionReason || undefined,
                        billingMonths: Number(actionData.billingMonths || 1),
                        planId: actionData.planId || school.planId,
                    };
                    break;
                case "change_plan":
                    endpoint = `/subscriptions/school/${id}/change-plan`;
                    payload = { ...payload, planId: actionData.planId, effectiveDate: actionData.effectiveDate };
                    break;
                case "extend":
                    endpoint = `/subscriptions/school/${id}/extend`;
                    payload = { ...payload, days: parseInt(actionData.days) };
                    break;
                case "discount":
                    endpoint = `/subscriptions/school/${id}/discount`;
                    payload = { ...payload, percentage: parseInt(actionData.percentage), expiry: actionData.expiry };
                    break;
                case "reset_trial":
                    endpoint = `/subscriptions/school/${id}/reset-trial`;
                    break;
                case "force_status":
                    endpoint = `/subscriptions/school/${id}/force-status`;
                    payload = { ...payload, status: actionData.status };
                    break;
                case "suspend":
                case "reactivate":
                    endpoint = `/subscriptions/school/${id}/suspend`;
                    payload = { ...payload, suspend: currentAction === "suspend" };
                    break;
            }

            await api.post(endpoint, payload);
            alert("Action effectuée avec succès");
            setIsActionModalOpen(false);
            setActionReason("");
            await Promise.all([fetchSchool(), fetchSubscriptionDetails()]);
        } catch (error: any) {
            alert(error.response?.data?.message || "Erreur lors de l'action");
        }
    };

    const handleApproveRequest = async (requestId: string) => {
        try {
            await api.post(`/subscriptions/requests/${requestId}/approve`);
            alert("Demande approuvée");
            setIsRenewalModalOpen(false);
            await Promise.all([fetchSchool(), fetchSubscriptionDetails()]);
        } catch (error: any) {
            alert(error.response?.data?.message || "Erreur lors de l'approbation");
        }
    };

    const handleRejectRequest = async (requestId: string) => {
        if (!rejectionNotes) {
            alert("Veuillez saisir un motif");
            return;
        }
        try {
            await api.post(`/subscriptions/requests/${requestId}/reject`, { notes: rejectionNotes });
            alert("Demande rejetée");
            setIsRenewalModalOpen(false);
            setRejectionNotes("");
            await Promise.all([fetchSchool(), fetchSubscriptionDetails()]);
        } catch (error: any) {
            alert(error.response?.data?.message || "Erreur lors du rejet");
        }
    };

    const handleDeleteSchool = async () => {
        if (deleteConfirmName !== school?.name) {
            alert("Le nom de l'école ne correspond pas.");
            return;
        }
        try {
            await api.delete(`/schools/${id}`);
            alert("École supprimée avec succès (archivée)");
            setIsDeleteModalOpen(false);
            router.push("/dashboard/schools");
        } catch (error: any) {
            alert(error.response?.data?.message || "Erreur lors de la suppression");
        }
    };

    const handleUploadDocument = async () => {
        const name = prompt("Nom du document ?");
        if (!name) return;
        const fileUrl = prompt("URL du document ?");
        if (!fileUrl) return;
        try {
            setIsUploading(true);
            await api.post(`/schools/${id}/documents`, {
                name,
                type: "PDF",
                fileUrl,
                size: 102456
            });
            fetchDocuments();
        } catch (error) {
            alert("Erreur lors de l'upload");
        } finally {
            setIsUploading(false);
        }
    };

    const handleDeleteDocument = async (docId: string) => {
        try {
            await api.delete(`/schools/${id}/documents/${docId}`);
            setDocuments(documents.filter(d => d.id !== docId));
            alert("Document supprimé.");
        } catch (err) {
            alert("Échec de la suppression.");
        }
    };

    if (loading) {
        return (
            <div className="space-y-6">
                <Skeleton className="h-10 w-32" />
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                    <Skeleton className="h-48 lg:col-span-2" />
                    <Skeleton className="h-48" />
                </div>
                <Skeleton className="h-12 w-full" />
                <Skeleton className="h-96 w-full" />
            </div>
        );
    }

    if (!school) return null;

    const subscriptionSnapshot = subscriptionDetails?.school;
    const subscriptionFinancials = subscriptionDetails?.financials;
    const subscriptionTransactions = subscriptionDetails?.transactions || [];
    const renewalRequests = subscriptionDetails?.renewalRequests || school.renewalRequests || [];
    const currentPlanName = subscriptionSnapshot?.plan?.displayName || subscriptionSnapshot?.plan?.name || school.plan?.name || "Pas de plan";
    const currentSubscriptionStatus = subscriptionSnapshot?.subscriptionStatus || school.subscriptionStatus;
    const currentSubscriptionEnd = subscriptionSnapshot?.subscriptionEnd || school.subscriptionEnd;
    const currentDiscount = subscriptionSnapshot?.discountPercentage ?? school.discountPercentage;
    const currentDaysRemaining = subscriptionSnapshot?.daysRemaining ?? null;
    const successfulTransactionsTotal = subscriptionFinancials?.totalValidated ?? subscriptionTransactions
        .filter(t => t.status === "SUCCESS")
        .reduce((sum, t) => sum + (t.amount || 0), 0);
    const pendingRenewalCount = renewalRequests.filter(req => req.status === "PENDING").length;
    const failedOrPendingTransactionsCount = subscriptionTransactions.filter(
        (t) => t.status === "PENDING" || t.status === "FAILED"
    ).length;

    return (
        <div className="space-y-6">
            <div className="flex items-center justify-between">
                <Button
                    variant="ghost"
                    className="gap-2 text-slate-600 hover:text-indigo-600 pl-0"
                    onClick={() => router.back()}
                >
                    <ChevronLeft size={20} />
                    Retour à la liste
                </Button>
                <div className="flex gap-3">
                    <Button variant="outline" className="gap-2 border-slate-200">
                        Modifier
                    </Button>
                    <Button
                        variant="outline"
                        className="gap-2 border-slate-200"
                        onClick={() => router.push(`/dashboard/subscriptions/${id}`)}
                    >
                        Voir abonnement
                    </Button>
                    <Button className="bg-indigo-600 hover:bg-indigo-700 gap-2 shadow-md">
                        <ArrowUpRight size={16} />
                        Accéder au Panel École
                    </Button>
                </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                <Card className="lg:col-span-2 shadow-sm border-slate-200 overflow-hidden">
                    <div className="h-2 bg-indigo-600 w-full" />
                    <CardHeader className="flex flex-row items-start justify-between">
                        <div className="flex items-center gap-4">
                            <Avatar className="w-16 h-16 rounded-xl shadow-sm border border-indigo-100">
                                <AvatarImage src={school.logoUrl} alt={school.name} />
                                <AvatarFallback className="bg-indigo-50 text-indigo-600 font-bold text-2xl">
                                    {school.name.charAt(0)}
                                </AvatarFallback>
                            </Avatar>
                            <div>
                                <CardTitle className="text-2xl font-bold font-heading">{school.name}</CardTitle>
                                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 mt-1">
                                    <span className="flex items-center gap-1.5 text-sm text-slate-500">
                                        <Globe size={14} className="text-slate-400" />
                                        {school.domain || "Sans domaine"}
                                    </span>
                                    {school.address && (
                                        <span className="flex items-center gap-1.5 text-sm text-slate-500">
                                            <MapPin size={14} className="text-slate-400" />
                                            {school.address}
                                        </span>
                                    )}
                                </div>
                            </div>
                        </div>
                        <Badge variant={currentSubscriptionStatus === 'ACTIVE' ? 'success' : 'destructive'} className="px-3 py-1">
                            {currentSubscriptionStatus === 'ACTIVE' ? 'Contrat Actif' : currentSubscriptionStatus}
                        </Badge>
                    </CardHeader>
                    <CardContent className="grid grid-cols-1 md:grid-cols-3 gap-6 pt-4 border-t border-slate-100 mt-2">
                        <div className="space-y-1">
                            <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider">Date d'adhésion</span>
                            <div className="flex items-center gap-2 text-slate-700 font-medium">
                                <Calendar size={16} className="text-slate-400" />
                                {new Date(school.createdAt).toLocaleDateString()}
                            </div>
                        </div>
                        <div className="space-y-1">
                            <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider">ID Technique</span>
                            <div className="flex items-center gap-2 text-slate-700 font-mono text-[10px] break-all">
                                <Shield size={16} className="text-slate-400 shrink-0" />
                                {school.id}
                            </div>
                        </div>
                        <div className="space-y-1">
                            <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider">Plan de Service</span>
                            <div className="flex items-center gap-2 text-indigo-600 font-bold">
                                <CheckCircle2 size={16} className={(subscriptionSnapshot?.plan || school.plan) ? "text-green-500" : "text-slate-300"} />
                                {currentPlanName}
                            </div>
                        </div>
                    </CardContent>
                </Card>

                <Card className="shadow-sm border-slate-200">
                    <CardHeader>
                        <CardTitle className="text-lg font-semibold">Volume d'Activité</CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-6">
                        <div className="flex items-center justify-between p-3 rounded-lg bg-indigo-50/50 border border-indigo-100/50">
                            <div className="flex items-center gap-3">
                                <div className="p-2 bg-indigo-100 rounded-md text-indigo-600">
                                    <Users size={20} />
                                </div>
                                <span className="font-medium text-slate-700">Administrateurs</span>
                            </div>
                            <span className="text-2xl font-bold text-indigo-600">{school?.users?.length || 0}</span>
                        </div>
                        <div className="flex items-center justify-between p-3 rounded-lg bg-emerald-50/50 border border-emerald-100/50">
                            <div className="flex items-center gap-3">
                                <div className="p-2 bg-emerald-100 rounded-md text-emerald-600">
                                    <GraduationCap size={20} />
                                </div>
                                <span className="font-medium text-slate-700">Apprenants</span>
                            </div>
                            <span className="text-2xl font-bold text-emerald-600">{school?.students?.length || 0}</span>
                        </div>
                        <Button variant="outline" className="w-full text-slate-600 border-slate-200 hover:bg-slate-50 gap-2">
                            Exporter Audit complet
                        </Button>
                    </CardContent>
                </Card>
            </div>

            <Tabs defaultValue="overview" value={activeTab} onValueChange={setActiveTab} className="w-full">
                <TabsList className="bg-slate-100 p-1 mb-6 flex flex-wrap h-auto gap-1">
                    <TabsTrigger value="overview">Aperçu</TabsTrigger>
                    <TabsTrigger value="students">Étudiants</TabsTrigger>
                    <TabsTrigger value="subscriptions">Abonnements</TabsTrigger>
                    <TabsTrigger value="payments">Paiements</TabsTrigger>
                    <TabsTrigger value="settings">Paramètres</TabsTrigger>
                    <TabsTrigger value="communication">Communication</TabsTrigger>
                    <TabsTrigger value="security">Sécurité</TabsTrigger>
                </TabsList>

                {/* 1. OVERVIEW TAB */}
                <TabsContent value="overview">
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
                        <Card>
                            <CardContent className="pt-6">
                                <div className="text-sm font-medium text-slate-500">Statut Subscription</div>
                                <div className="text-2xl font-bold mt-1 uppercase text-indigo-600">{currentSubscriptionStatus}</div>
                            </CardContent>
                        </Card>
                        <Card>
                            <CardContent className="pt-6">
                                <div className="text-sm font-medium text-slate-500">Date Expiration</div>
                                <div className="text-2xl font-bold mt-1">
                                    {currentSubscriptionEnd ? new Date(currentSubscriptionEnd).toLocaleDateString() : "Indéfinie"}
                                </div>
                            </CardContent>
                        </Card>
                        <Card>
                            <CardContent className="pt-6">
                                <div className="text-sm font-medium text-slate-500">Remise Active</div>
                                <div className="text-2xl font-bold mt-1 text-emerald-600">{currentDiscount}%</div>
                            </CardContent>
                        </Card>
                        <Card>
                            <CardContent className="pt-6">
                                <div className="text-sm font-medium text-slate-500">Apprenants Inscrits</div>
                                <div className="text-2xl font-bold mt-1 text-slate-800">{school.students?.length || 0}</div>
                            </CardContent>
                        </Card>
                    </div>

                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-6">
                        <Card>
                            <CardHeader>
                                <CardTitle className="text-sm font-bold flex items-center gap-2 text-slate-500 uppercase">
                                    <TrendingUp size={16} /> Revenu Mensuel
                                </CardTitle>
                            </CardHeader>
                            <CardContent className="h-[300px]">
                                {analytics?.monthlyRevenue ? (
                                    <ResponsiveContainer width="100%" height="100%">
                                        <AreaChart data={analytics.monthlyRevenue}>
                                            <CartesianGrid strokeDasharray="3 3" vertical={false} />
                                            <XAxis dataKey="month" />
                                            <YAxis />
                                            <Tooltip />
                                            <Area type="monotone" dataKey="total" stroke="#6366f1" fill="#6366f1" fillOpacity={0.1} />
                                        </AreaChart>
                                    </ResponsiveContainer>
                                ) : <div className="flex h-full items-center justify-center italic text-slate-400">Aucune donnée</div>}
                            </CardContent>
                        </Card>
                        <Card>
                            <CardHeader>
                                <CardTitle className="text-sm font-bold flex items-center gap-2 text-slate-500 uppercase">
                                    <Users size={16} /> Croissance Apprenants
                                </CardTitle>
                            </CardHeader>
                            <CardContent className="h-[300px]">
                                {analytics?.studentGrowth ? (
                                    <ResponsiveContainer width="100%" height="100%">
                                        <LineChart data={analytics.studentGrowth}>
                                            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                                            <XAxis dataKey="month" axisLine={false} tickLine={false} tick={{ fill: '#64748b', fontSize: 12 }} />
                                            <YAxis axisLine={false} tickLine={false} tick={{ fill: '#64748b', fontSize: 12 }} />
                                            <Tooltip contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 10px 15px -3px rgb(0 0 0 / 0.1)' }} />
                                            <Line type="monotone" dataKey="count" stroke="#6366f1" strokeWidth={3} dot={{ r: 4, fill: '#6366f1' }} activeDot={{ r: 6 }} />
                                        </LineChart>
                                    </ResponsiveContainer>
                                ) : <div className="h-full flex items-center justify-center text-slate-400 italic">Données non disponibles</div>}
                            </CardContent>
                        </Card>
                    </div>
                </TabsContent>

                {/* 2. ÉTUDIANTS TAB */}
                <TabsContent value="students">
                    <Card>
                        <CardHeader>
                            <CardTitle>Étudiants Inscrits</CardTitle>
                            <CardDescription>Liste des étudiants de l'établissement.</CardDescription>
                        </CardHeader>
                        <CardContent className="p-0">
                            <Table>
                                <TableHeader>
                                    <TableRow>
                                        <TableHead>Nom</TableHead>
                                        <TableHead>Email</TableHead>
                                        <TableHead>Téléphone</TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {school.students && school.students.length > 0 ? school.students.map((student) => (
                                        <TableRow key={student.id}>
                                            <TableCell className="font-bold">{student.name}</TableCell>
                                            <TableCell>{student.email || "—"}</TableCell>
                                            <TableCell>{student.phone || "—"}</TableCell>
                                        </TableRow>
                                    )) : (
                                        <TableRow>
                                            <TableCell colSpan={3} className="text-center py-8 text-slate-400 italic">Aucun étudiant trouvé</TableCell>
                                        </TableRow>
                                    )}
                                </TableBody>
                            </Table>
                        </CardContent>
                    </Card>
                </TabsContent>

                {/* 3. ABONNEMENTS TAB */}
                <TabsContent value="subscriptions">
                    <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-6">
                        <Card>
                            <CardContent className="pt-6">
                                <div className="text-sm font-medium text-slate-500">Plan actuel</div>
                                <div className="text-2xl font-bold mt-1 text-indigo-600">{currentPlanName}</div>
                            </CardContent>
                        </Card>
                        <Card>
                            <CardContent className="pt-6">
                                <div className="text-sm font-medium text-slate-500">Échéance</div>
                                <div className="text-2xl font-bold mt-1">
                                    {currentSubscriptionEnd ? new Date(currentSubscriptionEnd).toLocaleDateString() : "Indéfinie"}
                                </div>
                                <p className="text-xs text-slate-500 mt-1">
                                    {currentDaysRemaining === null
                                        ? "Sans date"
                                        : currentDaysRemaining < 0
                                            ? `Expiré depuis ${Math.abs(currentDaysRemaining)} j`
                                            : `Dans ${currentDaysRemaining} j`}
                                </p>
                            </CardContent>
                        </Card>
                        <Card>
                            <CardContent className="pt-6">
                                <div className="text-sm font-medium text-slate-500">Paiements validés</div>
                                <div className="text-2xl font-bold mt-1 text-emerald-600">
                                    {successfulTransactionsTotal.toLocaleString("fr-CM")} FCFA
                                </div>
                            </CardContent>
                        </Card>
                        <Card>
                            <CardContent className="pt-6">
                                <div className="text-sm font-medium text-slate-500">Demandes en attente</div>
                                <div className="text-2xl font-bold mt-1">{pendingRenewalCount}</div>
                            </CardContent>
                        </Card>
                    </div>

                    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-6">
                        <Card className="lg:col-span-2">
                            <CardHeader>
                                <CardTitle>Gestion de l'Offre</CardTitle>
                                <CardDescription>Modifier les paramètres contractuels de l'établissement.</CardDescription>
                            </CardHeader>
                            <CardContent className="space-y-4">
                                <div className="p-4 rounded-xl border-l-4 border-indigo-600 bg-indigo-50/30 flex justify-between items-center">
                                    <div className="space-y-1">
                                        <p className="text-xs font-bold text-indigo-600 uppercase tracking-widest">Contrat Actuel</p>
                                        <h3 className="text-xl font-black">{currentPlanName || "AUCUN PLAN"}</h3>
                                        <p className="text-sm text-slate-500">Statut: {currentSubscriptionStatus}</p>
                                    </div>
                                    <div className="flex gap-2">
                                        <Button
                                            variant="outline"
                                            onClick={() => router.push(`/dashboard/subscriptions/${id}`)}
                                        >
                                            Ouvrir la fiche
                                        </Button>
                                        <Button
                                            onClick={() => {
                                                setActionReason("");
                                                setCurrentAction("change_plan");
                                                setActionData({ planId: school.planId, effectiveDate: "immediate" });
                                                setIsActionModalOpen(true);
                                            }}
                                            className="bg-indigo-600"
                                        >
                                            Changer le Plan
                                        </Button>
                                    </div>
                                </div>

                                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                                    <Button
                                        variant="outline"
                                        className="h-auto py-4 flex flex-col gap-1 items-start"
                                        onClick={() => {
                                            setActionReason("");
                                            setCurrentAction("payment");
                                            setActionData({
                                                amount: subscriptionSnapshot?.plan?.priceMonth || school.plan?.price || 0,
                                                method: "MANUAL",
                                                reference: "",
                                                billingMonths: 1,
                                                planId: subscriptionSnapshot?.plan?.id || school.planId || "",
                                            });
                                            setIsActionModalOpen(true);
                                        }}
                                    >
                                        <span className="font-bold">Enregistrer paiement</span>
                                        <span className="text-[10px] text-slate-500 font-normal">Mettre à jour l'échéance abonnement</span>
                                    </Button>
                                    <Button
                                        variant="outline"
                                        className="h-auto py-4 flex flex-col gap-1 items-start"
                                        onClick={() => {
                                            setActionReason("");
                                            setCurrentAction("extend");
                                            setActionData({ days: 30 });
                                            setIsActionModalOpen(true);
                                        }}
                                    >
                                        <span className="font-bold">Prolonger</span>
                                        <span className="text-[10px] text-slate-500 font-normal">Ajouter des jours de service</span>
                                    </Button>
                                    <Button
                                        variant="outline"
                                        className="h-auto py-4 flex flex-col gap-1 items-start"
                                        onClick={() => {
                                            setActionReason("");
                                            setCurrentAction("discount");
                                            setActionData({ percentage: 10, expiry: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0] });
                                            setIsActionModalOpen(true);
                                        }}
                                    >
                                        <span className="font-bold">Appliquer Remise</span>
                                        <span className="text-[10px] text-slate-500 font-normal">Promotion temporaire</span>
                                    </Button>
                                </div>
                            </CardContent>
                        </Card>

                        <Card>
                            <CardHeader>
                                <CardTitle>Actions de Restriction</CardTitle>
                            </CardHeader>
                            <CardContent className="space-y-3">
                                <Button
                                    variant="outline"
                                    className="w-full justify-start gap-2 h-12 border-orange-100 hover:bg-orange-50 text-orange-700 font-bold"
                                    onClick={() => {
                                        setActionReason("");
                                        setCurrentAction("reset_trial");
                                        setIsActionModalOpen(true);
                                    }}
                                >
                                    <RefreshCcw size={16} /> Réinitialiser l'Essai
                                </Button>
                                <Button
                                    variant="outline"
                                    className="w-full justify-start gap-2 h-12 border-purple-100 hover:bg-purple-50 text-purple-700 font-bold"
                                    onClick={() => {
                                        setActionReason("");
                                        setCurrentAction("force_status");
                                        setActionData({ status: currentSubscriptionStatus });
                                        setIsActionModalOpen(true);
                                    }}
                                >
                                    <Shield size={16} /> Forcer le Statut
                                </Button>

                                <div className="pt-4 border-t mt-4">
                                    {currentSubscriptionStatus === 'SUSPENDED' ? (
                                        <Button
                                            className="w-full bg-emerald-600 hover:bg-emerald-700 h-12 font-bold shadow-lg"
                                            onClick={() => {
                                                setActionReason("");
                                                setCurrentAction("reactivate");
                                                setIsActionModalOpen(true);
                                            }}
                                        >
                                            RÉACTIVER L'ÉCOLE
                                        </Button>
                                    ) : (
                                        <Button
                                            variant="destructive"
                                            className="w-full h-12 font-bold shadow-lg"
                                            onClick={() => {
                                                setActionReason("");
                                                setCurrentAction("suspend");
                                                setIsActionModalOpen(true);
                                            }}
                                        >
                                            SUSPENDRE L'ÉCOLE
                                        </Button>
                                    )}
                                </div>
                                <Button
                                    variant="ghost"
                                    className="w-full text-slate-400 hover:text-red-600 hover:bg-red-50 text-xs mt-2"
                                    onClick={() => setIsDeleteModalOpen(true)}
                                >
                                    Supprimer définitivement l'école
                                </Button>
                            </CardContent>
                        </Card>

                        {/* Feature Overrides Card */}
                        <Card className="lg:col-span-3">
                            <CardHeader>
                                <div className="flex items-center justify-between">
                                    <div>
                                        <CardTitle className="text-lg font-bold">Dérogations de Fonctionnalités</CardTitle>
                                        <CardDescription>Forcez l'activation ou la désactivation d'outils spécifiques pour cette école.</CardDescription>
                                    </div>
                                    <Badge variant="outline" className="bg-indigo-50 text-indigo-700 border-indigo-100">
                                        Badge Override Actif
                                    </Badge>
                                </div>
                            </CardHeader>
                            <CardContent>
                                {featuresLoading ? (
                                    <div className="py-8 text-center text-slate-400">Chargement des droits...</div>
                                ) : (
                                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                                        {ALL_FEATURES.map((f) => {
                                            const feat = effectiveFeatures[f.key];
                                            const isOverridden = feat?.source === 'override';
                                            return (
                                                <div
                                                    key={f.key}
                                                    className={`p-3 rounded-xl border flex flex-col justify-between gap-3 transition-all ${isOverridden ? 'border-amber-200 bg-amber-50/30' : 'border-slate-100 bg-white'
                                                        }`}
                                                >
                                                    <div className="flex items-start justify-between">
                                                        <div className="space-y-0.5">
                                                            <span className="text-sm font-bold text-slate-800">{f.label}</span>
                                                            <div className="flex items-center gap-1.5">
                                                                <span className="text-[10px] text-slate-400 uppercase tracking-tight">Plan: {feat?.enabledByPlan ? 'OUI' : 'NON'}</span>
                                                                {isOverridden && (
                                                                    <Badge className="bg-amber-100 text-amber-700 border-0 text-[9px] px-1.5 h-4">DÉROGATION</Badge>
                                                                )}
                                                            </div>
                                                        </div>
                                                        <div
                                                            className={`w-10 h-5 rounded-full relative transition-colors cursor-pointer shrink-0 ${feat?.effectiveValue ? "bg-indigo-600" : "bg-slate-200"}`}
                                                            onClick={() => toggleFeatureOverride(f.key, feat?.effectiveValue ?? false)}
                                                        >
                                                            <div className={`absolute top-0.5 w-4 h-4 rounded-full bg-white shadow-sm transition-transform ${feat?.effectiveValue ? "translate-x-5" : "translate-x-1"}`} />
                                                        </div>
                                                    </div>
                                                    {isOverridden && (
                                                        <Button
                                                            variant="ghost"
                                                            size="sm"
                                                            className="h-6 text-[10px] text-amber-700 hover:text-amber-800 hover:bg-amber-100 self-start px-1.5"
                                                            onClick={() => removeOverride(f.key)}
                                                        >
                                                            Rétablir valeur du plan
                                                        </Button>
                                                    )}
                                                </div>
                                            );
                                        })}
                                    </div>
                                )}
                            </CardContent>
                        </Card>
                    </div>


                    <Card>
                        <CardHeader>
                            <CardTitle>Historique des Renouvellements</CardTitle>
                            <CardDescription>Requêtes envoyées par l'école depuis son panel.</CardDescription>
                        </CardHeader>
                        <CardContent className="p-0">
                            <Table>
                                <TableHeader>
                                    <TableRow>
                                        <TableHead>Date</TableHead>
                                        <TableHead>Plan</TableHead>
                                        <TableHead>Durée</TableHead>
                                        <TableHead>Montant</TableHead>
                                        <TableHead>Statut</TableHead>
                                        <TableHead className="text-right">Action</TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {renewalRequests.map((req) => (
                                        <TableRow key={req.id}>
                                            <TableCell>
                                                {new Date(req.requestedAt).toLocaleDateString()}
                                            </TableCell>
                                            <TableCell className="font-bold">{req.plan.name}</TableCell>
                                            <TableCell>{req.durationMonths} mois</TableCell>
                                            <TableCell className="font-bold text-indigo-600">{req.amount?.toLocaleString('fr-CM')} FCFA</TableCell>
                                            <TableCell>
                                                <Badge variant="outline" className={req.status === 'PENDING' ? 'bg-amber-100 text-amber-700 border-0' : req.status === 'APPROVED' ? 'bg-emerald-100 text-emerald-700 border-0' : 'bg-red-100 text-red-700 border-0'}>
                                                    {req.status}
                                                </Badge>
                                            </TableCell>
                                            <TableCell className="text-right">
                                                {req.status === 'PENDING' && (
                                                    <div className="flex gap-2 justify-end">
                                                        <Button size="sm" className="bg-emerald-600 hover:bg-emerald-700 h-8" onClick={() => {
                                                            setRenewalAction("approve");
                                                            setSelectedRequest(req);
                                                            setIsRenewalModalOpen(true);
                                                        }}>Approuver</Button>
                                                        <Button size="sm" variant="destructive" className="h-8" onClick={() => {
                                                            setRenewalAction("reject");
                                                            setSelectedRequest(req);
                                                            setIsRenewalModalOpen(true);
                                                        }}>Rejeter</Button>
                                                    </div>
                                                )}
                                            </TableCell>
                                        </TableRow>
                                    )) || (
                                            <TableRow>
                                                <TableCell colSpan={6} className="text-center py-8 text-slate-400 italic">Aucune demande trouvée</TableCell>
                                            </TableRow>
                                        )}
                                </TableBody>
                            </Table>
                        </CardContent>
                    </Card>
                </TabsContent>

                {/* 4. PAIEMENTS TAB */}
                <TabsContent value="payments">
                    <div className="space-y-6">
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                            <Card>
                                <CardContent className="pt-6">
                                    <p className="text-xs uppercase tracking-wider text-slate-500 font-semibold">Transactions</p>
                                    <p className="text-2xl font-black mt-1">
                                        {subscriptionFinancials?.totalTransactions ?? subscriptionTransactions.length}
                                    </p>
                                </CardContent>
                            </Card>
                            <Card>
                                <CardContent className="pt-6">
                                    <p className="text-xs uppercase tracking-wider text-slate-500 font-semibold">Montant encaisse</p>
                                    <p className="text-2xl font-black mt-1 text-emerald-600">
                                        {successfulTransactionsTotal.toLocaleString("fr-CM")} FCFA
                                    </p>
                                </CardContent>
                            </Card>
                            <Card>
                                <CardContent className="pt-6">
                                    <p className="text-xs uppercase tracking-wider text-slate-500 font-semibold">En attente / echec</p>
                                    <p className="text-2xl font-black mt-1 text-amber-600">
                                        {failedOrPendingTransactionsCount}
                                    </p>
                                </CardContent>
                            </Card>
                        </div>

                        <Card>
                            <CardHeader className="flex flex-row items-center justify-between">
                                <div>
                                    <CardTitle>Journal des Transactions</CardTitle>
                                    <CardDescription>Tous les paiements d'abonnement lies a cette ecole.</CardDescription>
                                </div>
                                <div className="flex gap-2">
                                    <Button
                                        size="sm"
                                        className="gap-2 bg-indigo-600 hover:bg-indigo-700"
                                        onClick={() => {
                                            setActionReason("");
                                            setCurrentAction("payment");
                                            setActionData({
                                                amount: subscriptionSnapshot?.plan?.priceMonth || school.plan?.price || 0,
                                                method: "MANUAL",
                                                reference: "",
                                                billingMonths: 1,
                                                planId: subscriptionSnapshot?.plan?.id || school.planId || "",
                                            });
                                            setIsActionModalOpen(true);
                                        }}
                                    >
                                        Enregistrer paiement
                                    </Button>
                                    <Button variant="outline" size="sm" className="gap-2" onClick={fetchSubscriptionDetails}>
                                        <RefreshCcw size={14} /> Actualiser
                                    </Button>
                                </div>
                            </CardHeader>
                            <CardContent className="p-0">
                                <Table>
                                    <TableHeader>
                                        <TableRow>
                                            <TableHead>Date</TableHead>
                                            <TableHead>Plan</TableHead>
                                            <TableHead>Montant</TableHead>
                                            <TableHead>Methode</TableHead>
                                            <TableHead>Reference</TableHead>
                                            <TableHead>Statut</TableHead>
                                        </TableRow>
                                    </TableHeader>
                                    <TableBody>
                                        {subscriptionLoading ? (
                                            <TableRow>
                                                <TableCell colSpan={6} className="text-center py-8 text-slate-400 italic">
                                                    Chargement des transactions...
                                                </TableCell>
                                            </TableRow>
                                        ) : subscriptionTransactions.length === 0 ? (
                                            <TableRow>
                                                <TableCell colSpan={6} className="text-center py-8 text-slate-400 italic">
                                                    Aucune transaction enregistree.
                                                </TableCell>
                                            </TableRow>
                                        ) : subscriptionTransactions.map((tx) => (
                                            <TableRow key={tx.id}>
                                                <TableCell className="text-xs">{new Date(tx.createdAt).toLocaleString()}</TableCell>
                                                <TableCell className="font-semibold">{tx.plan?.name || school.plan?.name || "N/A"}</TableCell>
                                                <TableCell className="font-bold text-indigo-600">{(tx.amount || 0).toLocaleString("fr-CM")} {tx.currency || "FCFA"}</TableCell>
                                                <TableCell>{tx.method}</TableCell>
                                                <TableCell className="font-mono text-xs text-slate-500">{tx.reference || "-"}</TableCell>
                                                <TableCell>{getTxStatusBadge(tx.status)}</TableCell>
                                            </TableRow>
                                        ))}
                                    </TableBody>
                                </Table>
                            </CardContent>
                        </Card>
                    </div>
                </TabsContent>

                <TabsContent value="settings">
                    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                        <Card className="lg:col-span-2">
                            <CardHeader>
                                <CardTitle>Configuration Locale</CardTitle>
                                <CardDescription>Resume des parametres metier et branding de l'ecole.</CardDescription>
                            </CardHeader>
                            <CardContent className="space-y-4 text-sm">
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                    <div className="p-3 rounded-lg border bg-slate-50">
                                        <p className="text-[10px] uppercase tracking-wider text-slate-500 font-bold">Email contact</p>
                                        <p className="font-semibold mt-1">{school.contactEmail || "Non renseigne"}</p>
                                    </div>
                                    <div className="p-3 rounded-lg border bg-slate-50">
                                        <p className="text-[10px] uppercase tracking-wider text-slate-500 font-bold">Telephone</p>
                                        <p className="font-semibold mt-1">{school.phone || "Non renseigne"}</p>
                                    </div>
                                    <div className="p-3 rounded-lg border bg-slate-50">
                                        <p className="text-[10px] uppercase tracking-wider text-slate-500 font-bold">Ville / Domaine</p>
                                        <p className="font-semibold mt-1">{school.city || "N/A"} / {school.domain || "Non defini"}</p>
                                    </div>
                                    <div className="p-3 rounded-lg border bg-slate-50">
                                        <p className="text-[10px] uppercase tracking-wider text-slate-500 font-bold">Timezone / Devise</p>
                                        <p className="font-semibold mt-1">Africa/Douala / FCFA</p>
                                    </div>
                                </div>

                                <div className="border rounded-lg p-3">
                                    <p className="text-[10px] uppercase tracking-wider text-slate-500 font-bold mb-2">Branding</p>
                                    <div className="flex items-center gap-3">
                                        <div className="w-8 h-8 rounded-full border" style={{ backgroundColor: school.primaryColor || "#6366f1" }} />
                                        <div className="w-8 h-8 rounded-full border" style={{ backgroundColor: school.secondaryColor || "#10b981" }} />
                                        <span className="text-xs text-slate-500">
                                            {school.primaryColor || "#6366f1"} / {school.secondaryColor || "#10b981"}
                                        </span>
                                    </div>
                                </div>
                            </CardContent>
                        </Card>

                        <Card>
                            <CardHeader>
                                <CardTitle>Acces et Limites</CardTitle>
                            </CardHeader>
                            <CardContent className="space-y-3 text-sm">
                                <div className="flex justify-between"><span className="text-slate-500">Plan</span><span className="font-bold">{school.plan?.name || "Aucun"}</span></div>
                                <div className="flex justify-between"><span className="text-slate-500">Utilisateurs actifs</span><span className="font-bold">{school.users?.length || 0}</span></div>
                                <div className="flex justify-between"><span className="text-slate-500">Apprenants</span><span className="font-bold">{school.students?.length || 0}</span></div>
                                <div className="flex justify-between"><span className="text-slate-500">Derogations actives</span><span className="font-bold">{Object.values(effectiveFeatures).filter(f => f.source === "override").length}</span></div>
                                <div className="pt-3 border-t">
                                    <Button variant="outline" className="w-full" onClick={() => setActiveTab("subscriptions")}>
                                        Gerer Abonnement et Features
                                    </Button>
                                </div>
                            </CardContent>
                        </Card>
                    </div>
                </TabsContent>

                <TabsContent value="communication">
                    <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
                        <Card className="xl:col-span-1">
                            <CardHeader>
                                <CardTitle>Envoyer un message</CardTitle>
                                <CardDescription>Annonce ciblee vers les utilisateurs de cette ecole.</CardDescription>
                            </CardHeader>
                            <CardContent className="space-y-3">
                                <div className="space-y-1">
                                    <Label>Titre</Label>
                                    <Input
                                        value={communicationForm.title}
                                        onChange={(e) => setCommunicationForm({ ...communicationForm, title: e.target.value })}
                                        placeholder="Ex: Maintenance planifiee"
                                    />
                                </div>
                                <div className="space-y-1">
                                    <Label>Priorite</Label>
                                    <select
                                        className="w-full h-10 border rounded-md px-2 text-sm"
                                        value={communicationForm.priority}
                                        onChange={(e) => setCommunicationForm({ ...communicationForm, priority: e.target.value })}
                                    >
                                        <option value="NORMAL">Normale</option>
                                        <option value="HIGH">Haute</option>
                                        <option value="URGENT">Urgente</option>
                                    </select>
                                </div>
                                <div className="space-y-1">
                                    <Label>Message</Label>
                                    <textarea
                                        className="w-full min-h-[120px] p-2 border rounded-md text-sm"
                                        value={communicationForm.message}
                                        onChange={(e) => setCommunicationForm({ ...communicationForm, message: e.target.value })}
                                        placeholder="Votre message..."
                                    />
                                </div>
                                <Button className="w-full bg-indigo-600 gap-2" onClick={handleSendCommunication} disabled={isSendingCommunication}>
                                    {isSendingCommunication ? <Loader2 size={14} className="animate-spin" /> : <Mail size={14} />}
                                    Envoyer
                                </Button>
                            </CardContent>
                        </Card>

                        <Card className="xl:col-span-2">
                            <CardHeader className="flex flex-row items-center justify-between">
                                <div>
                                    <CardTitle>Historique de Communication</CardTitle>
                                    <CardDescription>Notifications globales ciblees pour cette ecole.</CardDescription>
                                </div>
                                <Button variant="outline" size="sm" className="gap-2" onClick={fetchCommunications}>
                                    <RefreshCcw size={14} /> Actualiser
                                </Button>
                            </CardHeader>
                            <CardContent className="p-0">
                                <Table>
                                    <TableHeader>
                                        <TableRow>
                                            <TableHead>Date</TableHead>
                                            <TableHead>Titre</TableHead>
                                            <TableHead>Canaux</TableHead>
                                            <TableHead>Progression</TableHead>
                                            <TableHead>Statut</TableHead>
                                        </TableRow>
                                    </TableHeader>
                                    <TableBody>
                                        {communicationsLoading ? (
                                            <TableRow>
                                                <TableCell colSpan={5} className="text-center py-8 text-slate-400 italic">
                                                    Chargement de l'historique...
                                                </TableCell>
                                            </TableRow>
                                        ) : communications.length === 0 ? (
                                            <TableRow>
                                                <TableCell colSpan={5} className="text-center py-8 text-slate-400 italic">
                                                    Aucune communication ciblee trouvee.
                                                </TableCell>
                                            </TableRow>
                                        ) : communications.map((item) => (
                                            <TableRow key={item.id}>
                                                <TableCell className="text-xs">{new Date(item.createdAt).toLocaleString()}</TableCell>
                                                <TableCell>
                                                    <div className="flex flex-col">
                                                        <span className="font-semibold text-sm">{item.title}</span>
                                                        <span className="text-xs text-slate-500 truncate max-w-[280px]">{item.message}</span>
                                                    </div>
                                                </TableCell>
                                                <TableCell className="text-xs text-slate-600">
                                                    {(() => {
                                                        try {
                                                            const parsed = JSON.parse(item.channels || "[]");
                                                            return Array.isArray(parsed) ? parsed.join(", ") : "IN_APP";
                                                        } catch {
                                                            return item.channels || "IN_APP";
                                                        }
                                                    })()}
                                                </TableCell>
                                                <TableCell className="text-xs">
                                                    {item.sentCount}/{item.recipientCount} envoyes · {item.readCount} lus
                                                </TableCell>
                                                <TableCell>
                                                    <Badge variant="outline" className={
                                                        item.status === "SENT"
                                                            ? "bg-emerald-100 text-emerald-700 border-0"
                                                            : item.status === "FAILED"
                                                                ? "bg-red-100 text-red-700 border-0"
                                                                : "bg-amber-100 text-amber-700 border-0"
                                                    }>
                                                        {item.status}
                                                    </Badge>
                                                </TableCell>
                                            </TableRow>
                                        ))}
                                    </TableBody>
                                </Table>
                            </CardContent>
                        </Card>
                    </div>
                </TabsContent>

                <TabsContent value="security">
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                        <Card>
                            <CardHeader className="flex flex-row items-center justify-between">
                                <div>
                                    <CardTitle>Accès Administratifs</CardTitle>
                                </div>
                                <Button onClick={() => setIsInviteModalOpen(true)} size="sm" className="bg-indigo-600 gap-1">
                                    <Users size={14} /> Inviter
                                </Button>
                            </CardHeader>
                            <CardContent className="p-0">
                                <Table>
                                    <TableHeader>
                                        <TableRow>
                                            <TableHead>Admin</TableHead>
                                            <TableHead>Rôle</TableHead>
                                            <TableHead className="text-right">Action</TableHead>
                                        </TableRow>
                                    </TableHeader>
                                    <TableBody>
                                        {school.users.map((user) => (
                                            <TableRow key={user.id}>
                                                <TableCell>
                                                    <div className="flex flex-col">
                                                        <span className="font-bold text-sm">{user.firstName} {user.lastName}</span>
                                                        <span className="text-xs text-slate-400">{user.email}</span>
                                                    </div>
                                                </TableCell>
                                                <TableCell>
                                                    <Badge variant="outline">{user.role}</Badge>
                                                </TableCell>
                                                <TableCell className="text-right">
                                                    <DropdownMenu>
                                                        <DropdownMenuTrigger asChild>
                                                            <Button variant="ghost" size="icon"><MoreVertical size={16} /></Button>
                                                        </DropdownMenuTrigger>
                                                        <DropdownMenuContent align="end">
                                                            <DropdownMenuItem onClick={() => handleUserAction(user.id, "toggle_status")}>
                                                                {user.isActive ? "Désactiver" : "Activer"}
                                                            </DropdownMenuItem>
                                                            <DropdownMenuItem onClick={() => handleUserAction(user.id, "reset_password")}>
                                                                Réinitialiser MDP
                                                            </DropdownMenuItem>
                                                        </DropdownMenuContent>
                                                    </DropdownMenu>
                                                </TableCell>
                                            </TableRow>
                                        ))}
                                    </TableBody>
                                </Table>
                            </CardContent>
                        </Card>

                        <Card>
                            <CardHeader className="flex flex-row items-center justify-between">
                                <div>
                                    <CardTitle>Journal d'Audit</CardTitle>
                                </div>
                                <Button variant="outline" size="sm" className="gap-1">
                                    <Download size={14} /> CSV
                                </Button>
                            </CardHeader>
                            <CardContent className="p-0">
                                <Table>
                                    <TableHeader>
                                        <TableRow>
                                            <TableHead>Date</TableHead>
                                            <TableHead>Action</TableHead>
                                            <TableHead>Par</TableHead>
                                        </TableRow>
                                    </TableHeader>
                                    <TableBody>
                                        {school.auditLogs?.map((log) => (
                                            <TableRow key={log.id}>
                                                <TableCell className="text-xs text-slate-500 whitespace-nowrap">{new Date(log.createdAt).toLocaleString()}</TableCell>
                                                <TableCell><Badge variant="outline" className="font-mono text-[10px]">{log.action}</Badge></TableCell>
                                                <TableCell className="font-medium text-xs truncate max-w-[100px]">{log.userEmail}</TableCell>
                                            </TableRow>
                                        )) || (
                                                <TableRow>
                                                    <TableCell colSpan={3} className="text-center py-4 text-slate-400 italic">Aucun log disponible</TableCell>
                                                </TableRow>
                                            )}
                                    </TableBody>
                                </Table>
                            </CardContent>
                        </Card>
                    </div>
                </TabsContent>
            </Tabs>

            {/* ACTION MODAL */}
            <Dialog open={isActionModalOpen} onOpenChange={setIsActionModalOpen}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>
                            {currentAction === "payment"
                                ? "Enregistrer un paiement abonnement"
                                : "Action Administrative"}
                        </DialogTitle>
                        <DialogDescription>
                            {currentAction === "payment"
                                ? "Le paiement sera ajouté au journal abonnement et l'échéance sera recalculée."
                                : "Cette action sera enregistrée dans le journal d'audit."}
                        </DialogDescription>
                    </DialogHeader>
                    <div className="space-y-4 py-4">
                        {currentAction === 'payment' && (
                            <div className="space-y-4">
                                <div className="grid grid-cols-2 gap-4">
                                    <div className="space-y-2">
                                        <Label>Montant</Label>
                                        <Input
                                            type="number"
                                            value={actionData.amount ?? ""}
                                            onChange={e => setActionData({ ...actionData, amount: e.target.value })}
                                        />
                                    </div>
                                    <div className="space-y-2">
                                        <Label>Nombre de mois</Label>
                                        <Input
                                            type="number"
                                            min={1}
                                            value={actionData.billingMonths ?? 1}
                                            onChange={e => setActionData({ ...actionData, billingMonths: e.target.value })}
                                        />
                                    </div>
                                </div>
                                <div className="grid grid-cols-2 gap-4">
                                    <div className="space-y-2">
                                        <Label>Plan cible</Label>
                                        <select
                                            className="w-full h-10 border rounded-md px-2 text-sm"
                                            value={actionData.planId ?? ""}
                                            onChange={e => setActionData({ ...actionData, planId: e.target.value })}
                                        >
                                            {plans.map((p) => (
                                                <option key={p.id} value={p.id}>
                                                    {p.name}
                                                </option>
                                            ))}
                                        </select>
                                    </div>
                                    <div className="space-y-2">
                                        <Label>Méthode</Label>
                                        <select
                                            className="w-full h-10 border rounded-md px-2 text-sm"
                                            value={actionData.method ?? "MANUAL"}
                                            onChange={e => setActionData({ ...actionData, method: e.target.value })}
                                        >
                                            <option value="MANUAL">Manuel</option>
                                            <option value="BANK_TRANSFER">Virement bancaire</option>
                                            <option value="MOBILE_MONEY">Mobile Money</option>
                                            <option value="CASH">Espèces</option>
                                        </select>
                                    </div>
                                </div>
                                <div className="space-y-2">
                                    <Label>Référence</Label>
                                    <Input
                                        value={actionData.reference ?? ""}
                                        onChange={e => setActionData({ ...actionData, reference: e.target.value })}
                                        placeholder="Ex: VIR-2026-00045"
                                    />
                                </div>
                            </div>
                        )}
                        {currentAction === 'change_plan' && (
                            <div className="space-y-4">
                                <Label>Sélectionner le Plan</Label>
                                <div className="grid grid-cols-2 gap-2">
                                    {plans.map(p => (
                                        <div
                                            key={p.id}
                                            className={`p-3 border rounded-lg cursor-pointer ${actionData.planId === p.id ? 'border-indigo-600 bg-indigo-50' : ''}`}
                                            onClick={() => setActionData({ ...actionData, planId: p.id })}
                                        >
                                            <p className="font-bold">{p.name}</p>
                                            <p className="text-xs text-slate-500">{(p.price ?? (p as any).priceMonth ?? 0).toLocaleString('fr-CM')} FCFA</p>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        )}
                        {currentAction === 'extend' && (
                            <div className="space-y-2">
                                <Label>Jours à ajouter</Label>
                                <Input type="number" value={actionData.days} onChange={e => setActionData({ ...actionData, days: e.target.value })} />
                            </div>
                        )}
                        {currentAction === 'discount' && (
                            <div className="grid grid-cols-2 gap-4">
                                <div className="space-y-2">
                                    <Label>Remise (%)</Label>
                                    <Input type="number" value={actionData.percentage} onChange={e => setActionData({ ...actionData, percentage: e.target.value })} />
                                </div>
                                <div className="space-y-2">
                                    <Label>Fin (Date)</Label>
                                    <Input type="date" value={actionData.expiry} onChange={e => setActionData({ ...actionData, expiry: e.target.value })} />
                                </div>
                            </div>
                        )}
                        <div className="space-y-2">
                            <Label>{currentAction === "payment" ? "Notes internes (optionnel)" : "Motif (Justification)"}</Label>
                            <textarea
                                className="w-full min-h-[80px] p-2 border rounded-md text-sm"
                                placeholder={currentAction === "payment" ? "Notes liées au paiement" : "Pourquoi effectuez-vous cette action ?"}
                                value={actionReason}
                                onChange={e => setActionReason(e.target.value)}
                            />
                        </div>
                    </div>
                    <DialogFooter>
                        <Button variant="outline" onClick={() => setIsActionModalOpen(false)}>Annuler</Button>
                        <Button className="bg-indigo-600" onClick={handleAction}>Confirmer</Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            {/* DELETE MODAL */}
            <Dialog open={isDeleteModalOpen} onOpenChange={setIsDeleteModalOpen}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle className="text-red-600">Suppression de l'Établissement</DialogTitle>
                        <DialogDescription>Cette action archivera définitivement l'école.</DialogDescription>
                    </DialogHeader>
                    <div className="space-y-4 py-4">
                        <Label>Saisir le nom de l'école pour confirmer : <span className="font-bold">{school.name}</span></Label>
                        <Input value={deleteConfirmName} onChange={e => setDeleteConfirmName(e.target.value)} />
                    </div>
                    <DialogFooter>
                        <Button variant="outline" onClick={() => setIsDeleteModalOpen(false)}>Annuler</Button>
                        <Button variant="destructive" disabled={deleteConfirmName !== school.name} onClick={handleDeleteSchool}>Supprimer</Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            {/* RENEWAL MODAL */}
            <Dialog open={isRenewalModalOpen} onOpenChange={setIsRenewalModalOpen}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>{renewalAction === 'approve' ? 'Approuver la demande' : 'Rejeter la demande'}</DialogTitle>
                    </DialogHeader>
                    {renewalAction === 'reject' && (
                        <div className="space-y-2 py-4">
                            <Label>Motif du rejet</Label>
                            <textarea
                                className="w-full min-h-[80px] p-2 border rounded-md"
                                value={rejectionNotes}
                                onChange={e => setRejectionNotes(e.target.value)}
                            />
                        </div>
                    )}
                    <DialogFooter>
                        <Button variant="outline" onClick={() => setIsRenewalModalOpen(false)}>Annuler</Button>
                        <Button
                            className={renewalAction === 'approve' ? 'bg-emerald-600' : 'bg-red-600'}
                            onClick={() => renewalAction === 'approve' ? handleApproveRequest(selectedRequest.id) : handleRejectRequest(selectedRequest.id)}
                        >
                            Confirmer
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            {/* INVITE MODAL */}
            <Dialog open={isInviteModalOpen} onOpenChange={setIsInviteModalOpen}>
                <DialogContent>
                    <DialogHeader><DialogTitle>Inviter un Administrateur</DialogTitle></DialogHeader>
                    <div className="space-y-4 py-4">
                        <div className="grid grid-cols-2 gap-2">
                            <Input placeholder="Prénom" value={inviteData.firstName} onChange={e => setInviteData({ ...inviteData, firstName: e.target.value })} />
                            <Input placeholder="Nom" value={inviteData.lastName} onChange={e => setInviteData({ ...inviteData, lastName: e.target.value })} />
                        </div>
                        <Input placeholder="Email" value={inviteData.email} onChange={e => setInviteData({ ...inviteData, email: e.target.value })} />
                        <select
                            className="w-full h-10 border rounded-md px-2"
                            value={inviteData.role}
                            onChange={e => setInviteData({ ...inviteData, role: e.target.value })}
                        >
                            <option value="SCHOOL_ADMIN">Directeur / Admin</option>
                            <option value="SECRETARY">Secrétariat</option>
                        </select>
                    </div>
                    <DialogFooter>
                        <Button variant="outline" onClick={() => setIsInviteModalOpen(false)}>Annuler</Button>
                        <Button className="bg-indigo-600" onClick={handleInvite}>Envoyer</Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </div>
    );
}





