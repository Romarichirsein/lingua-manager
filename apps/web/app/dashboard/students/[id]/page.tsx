"use client";

import { useState, useEffect } from "react";
import {
    ArrowLeft,
    Mail,
    Phone,
    Calendar,
    MapPin,
    User,
    CreditCard,
    Plus,
    History,
    Edit,
    CheckCircle2,
    XCircle,
    UserCircle,
    FileText,
    Download,
    ArrowRight,
    MoreVertical,
    Zap,
    AlertTriangle,
    LayoutDashboard,
    GraduationCap,
    Wallet,
    FileSignature,
    ArrowRight as ArrowRightIcon,
    Upload,
    Trash2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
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
import { Skeleton } from "@/components/ui/skeleton";
import api from "@/lib/api";
import { downloadPdf } from "@/lib/pdf-utils";
import { useAuthStore } from "@/hooks/use-auth-store";
import Link from "next/link";
import { useParams } from "next/navigation";
import { toast } from "sonner";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";

import { EnrollmentDialog } from "@/components/dashboard/enrollment-dialog";
import { PaymentDialog } from "@/components/dashboard/payment-dialog";
import { ReminderActions } from "@/components/dashboard/reminder-actions";
import { DocumentManager } from "@/components/dashboard/document-manager";

interface Enrollment {
    id: string;
    language: string;
    level: string;
    status: string;
    price: number;
    totalPaid: number;
    balance: number;
    startDate: string;
    endDate: string;
    session?: { name: string };
}

interface Payment {
    id: string;
    amount: number;
    date: string;
    method: string;
    purpose: string;
    status: string;
    enrollment?: { language: string; level: string };
}

interface Student {
    id: string;
    name: string;
    email: string | null;
    phone: string | null;
    teacher: string | null;
    birthDate: string | null;
    parentName: string | null;
    parentPhone: string | null;
    address: string | null;
    status: "ACTIVE" | "INACTIVE";
    createdAt: string;
    payments: Payment[];
    enrollments: Enrollment[];
}

export default function StudentDetailPage() {
    const params = useParams();
    const id = params.id as string;
    const { user } = useAuthStore();
    const [student, setStudent] = useState<Student | null>(null);
    const [loading, setLoading] = useState(true);
    const [activeTab, setActiveTab] = useState("overview");
    const [enrollDialogOpen, setEnrollDialogOpen] = useState(false);
    const [paymentDialogOpen, setPaymentDialogOpen] = useState(false);

    const isEditor = user?.role === "SCHOOL_ADMIN" || user?.role === "SECRETARY";

    const fetchStudent = async () => {
        try {
            setLoading(true);
            const response = await api.get(`/students/${id}`);
            setStudent(response.data);
        } catch (error) {
            console.warn("Erreur lors de la récupération de l'étudiant:", error);
            toast.error("Impossible de charger le profil de l'élève.");
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchStudent();
    }, [id]);

    const handleDownloadCertificate = async () => {
        if (!student) return;
        try {
            toast.loading("Génération du certificat...", { id: "download-pdf" });
            await downloadPdf(`/reports/certificate/${student.id}`, `certificat-${student.id}.pdf`);
            toast.success("Certificat téléchargé !", { id: "download-pdf" });
        } catch (error) {
            toast.error("Erreur de téléchargement.", { id: "download-pdf" });
        }
    };

    const handleStudentStatus = async () => {
        if (!student) return;

        const isArchiving = student.status === "ACTIVE";
        const confirmed = window.confirm(
            isArchiving
                ? `Archiver ${student.name} ?`
                : `Restaurer ${student.name} ?`,
        );

        if (!confirmed) {
            return;
        }

        try {
            await api.patch(`/students/${student.id}/${isArchiving ? "archive" : "restore"}`);
            toast.success(
                isArchiving ? "Eleve archive avec succes." : "Eleve restaure avec succes.",
            );
            fetchStudent();
        } catch (error: any) {
            toast.error(
                error?.response?.data?.message ||
                    `Impossible de ${isArchiving ? "archiver" : "restaurer"} l'eleve.`,
            );
        }
    };

    if (loading) {
        return (
            <div className="p-6 space-y-6">
                <div className="flex items-center gap-4">
                    <Skeleton className="h-12 w-12 rounded-full" />
                    <div className="space-y-2">
                        <Skeleton className="h-6 w-48" />
                        <Skeleton className="h-4 w-32" />
                    </div>
                </div>
                <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
                    <Skeleton className="h-24" />
                    <Skeleton className="h-24" />
                    <Skeleton className="h-24" />
                    <Skeleton className="h-24" />
                </div>
                <Skeleton className="h-[400px] w-full" />
            </div>
        );
    }

    if (!student) return <div className="p-10 text-center">Élève non trouvé.</div>;

    const totalBalance = student.enrollments.reduce((acc: number, e: Enrollment) => acc + e.balance, 0);
    const completedPayments = student.payments.filter(p => p.status === 'COMPLETED').reduce((acc: number, p: Payment) => acc + p.amount, 0);
    const activeEnrollments = student.enrollments.filter((e) => e.status === "EN_COURS");

    const getEnrollmentStatusBadge = (status: string) => {
        switch (status) {
            case "EN_COURS":
                return "bg-indigo-100 text-indigo-700";
            case "TERMINE":
                return "bg-emerald-100 text-emerald-700";
            case "SUSPENDU":
                return "bg-amber-100 text-amber-700";
            case "ANNULE":
                return "bg-red-100 text-red-700";
            default:
                return "bg-slate-100 text-slate-600";
        }
    };

    const getEnrollmentStatusLabel = (status: string) => {
        switch (status) {
            case "EN_COURS":
                return "EN COURS";
            case "TERMINE":
                return "TERMINE";
            case "SUSPENDU":
                return "SUSPENDU";
            case "ANNULE":
                return "ANNULE";
            default:
                return status;
        }
    };

    return (
        <div className="p-6 space-y-6 animate-in fade-in slide-in-from-bottom-2 duration-500">
            {/* Header / Breadcrumb */}
            <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
                <div className="flex items-center gap-4">
                    <Button variant="ghost" size="icon" className="rounded-full hover:bg-white border border-slate-100" asChild>
                        <Link href="/dashboard/students"><ArrowLeft size={18} /></Link>
                    </Button>
                    <div className="flex items-center gap-4">
                        <Avatar className="h-14 w-14 border-2 border-white shadow-sm">
                            <AvatarFallback className="bg-indigo-600 text-white font-bold text-lg">
                                {student.name.substring(0, 2).toUpperCase()}
                            </AvatarFallback>
                        </Avatar>
                        <div>
                            <h1 className="text-2xl font-bold text-slate-900 tracking-tight">{student.name}</h1>
                            <div className="flex items-center gap-3 mt-1">
                                <Badge className={`text-[10px] px-2 py-0 h-5 border-0 font-bold ${student.status === 'ACTIVE' ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-600'}`}>
                                    {student.status === 'ACTIVE' ? 'ELEVE ACTIF' : 'ELEVE ARCHIVE'}
                                </Badge>
                                <span className="text-xs text-slate-400 font-medium flex items-center gap-1.5">
                                    <Calendar size={12} /> Inscrit le {new Date(student.createdAt).toLocaleDateString()}
                                </span>
                            </div>
                        </div>
                    </div>
                </div>
                <div className="flex items-center gap-2">
                    <Button variant="outline" className="h-10 text-xs font-bold border-slate-200" onClick={handleDownloadCertificate}>
                        <FileText className="mr-2 h-4 w-4 text-indigo-500" /> Certificat
                    </Button>
                    <Button variant="outline" className="h-10 text-xs font-bold border-slate-200" asChild>
                        <Link href={`/dashboard/students/${student.id}/privacy`}>
                            <FileSignature className="mr-2 h-4 w-4 text-violet-500" /> Confidentialite
                        </Link>
                    </Button>
                    {isEditor && (
                        <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                                <Button className="h-10 bg-indigo-600 hover:bg-indigo-700 text-xs font-bold shadow-sm shadow-indigo-100">
                                    <Plus className="mr-2 h-4 w-4" /> Nouvelle Action
                                </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end" className="w-56 shadow-xl border-slate-100 p-1.5">
                                <DropdownMenuItem onClick={() => setEnrollDialogOpen(true)} className="py-2.5 text-xs font-bold gap-3 cursor-pointer">
                                    <div className="h-8 w-8 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
                                        <GraduationCap size={16} />
                                    </div>
                                    Inscrire à un cours
                                </DropdownMenuItem>
                                <DropdownMenuItem onClick={() => setPaymentDialogOpen(true)} className="py-2.5 text-xs font-bold gap-3 cursor-pointer">
                                    <div className="h-8 w-8 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
                                        <Wallet size={16} />
                                    </div>
                                    Encaisser un paiement
                                </DropdownMenuItem>
                                <DropdownMenuItem className="py-2.5 text-xs font-bold gap-3 cursor-pointer border-t border-slate-50 mt-1.5">
                                    <div className="h-8 w-8 rounded-lg bg-slate-50 text-slate-500 flex items-center justify-center shrink-0">
                                        <Edit size={16} />
                                    </div>
                                    Modifier les infos
                                </DropdownMenuItem>
                                <DropdownMenuItem
                                    onClick={handleStudentStatus}
                                    className={`py-2.5 text-xs font-bold gap-3 cursor-pointer ${student.status === "ACTIVE" ? "text-red-600" : "text-emerald-700"}`}
                                >
                                    <div className={`h-8 w-8 rounded-lg flex items-center justify-center shrink-0 ${student.status === "ACTIVE" ? "bg-red-50 text-red-600" : "bg-emerald-50 text-emerald-600"}`}>
                                        <XCircle size={16} />
                                    </div>
                                    {student.status === "ACTIVE" ? "Archiver l'eleve" : "Restaurer l'eleve"}
                                </DropdownMenuItem>
                            </DropdownMenuContent>
                        </DropdownMenu>
                    )}
                </div>
            </div>

            {/* Quick Stats Cards */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                <StatCard title="Total Inscriptions" value={student.enrollments.length} icon={GraduationCap} color="text-indigo-600" bg="bg-indigo-50" />
                <StatCard title="Total Payé" value={`${completedPayments.toLocaleString()} F`} icon={Wallet} color="text-emerald-600" bg="bg-emerald-50" />
                <StatCard 
                    title="Reste à Payer" 
                    value={`${totalBalance.toLocaleString()} F`} 
                    icon={AlertTriangle} 
                    color={totalBalance > 0 ? "text-amber-600" : "text-emerald-600"} 
                    bg={totalBalance > 0 ? "bg-amber-50" : "bg-emerald-50"} 
                />
                <StatCard title="Dernier Niveau" value={student.enrollments[0]?.level || "N/A"} icon={Zap} color="text-violet-600" bg="bg-violet-50" />
            </div>

            <Tabs defaultValue="overview" className="w-full" onValueChange={setActiveTab}>
                <TabsList className="bg-transparent border-b border-slate-200 w-full justify-start rounded-none h-auto p-0 gap-8">
                    <TabsTrigger value="overview" className="tab-trigger"><LayoutDashboard size={14} className="mr-2" /> Vue d'ensemble</TabsTrigger>
                    <TabsTrigger value="enrollments" className="tab-trigger"><GraduationCap size={14} className="mr-2" /> Inscriptions</TabsTrigger>
                    <TabsTrigger value="payments" className="tab-trigger"><CreditCard size={14} className="mr-2" /> Paiements</TabsTrigger>
                    <TabsTrigger value="documents" className="tab-trigger"><FileText size={14} className="mr-2" /> Documents</TabsTrigger>
                    <TabsTrigger value="history" className="tab-trigger"><History size={14} className="mr-2" /> Historique</TabsTrigger>
                </TabsList>

                <TabsContent value="overview" className="pt-6 space-y-6">
                    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                        <Card className="border-slate-200 shadow-sm">
                            <CardHeader className="pb-3 border-b border-slate-50">
                                <CardTitle className="text-sm font-bold flex items-center gap-2"><User size={16} className="text-indigo-500" /> Contact & Détails</CardTitle>
                            </CardHeader>
                            <CardContent className="pt-5 space-y-4">
                                <InfoItem label="Email" value={student.email} icon={Mail} />
                                <InfoItem label="Téléphone" value={student.phone} icon={Phone} />
                                <InfoItem label="Enseignant" value={student.teacher} icon={UserCircle} />
                                <InfoItem label="Adresse" value={student.address} icon={MapPin} />
                                <InfoItem label="Date de naissance" value={student.birthDate ? new Date(student.birthDate).toLocaleDateString() : null} icon={Calendar} />
                                <div className="pt-4 border-t border-slate-100">
                                    <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-3">Parent / Tuteur</p>
                                    <div className="space-y-3">
                                        <InfoItem label="Nom" value={student.parentName} icon={User} />
                                        <InfoItem label="Téléphone" value={student.parentPhone} icon={Phone} />
                                    </div>
                                </div>
                            </CardContent>
                        </Card>

                        <div className="lg:col-span-2 space-y-6">
                            {/* Urgent Alert if balance > 0 */}
                            {totalBalance > 0 && (
                                <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 flex gap-4 items-start">
                                    <div className="h-10 w-10 rounded-full bg-amber-100 flex items-center justify-center shrink-0">
                                        <AlertTriangle size={20} className="text-amber-600" />
                                    </div>
                                    <div>
                                        <h4 className="text-sm font-bold text-amber-900">Solde débiteur détecté</h4>
                                        <p className="text-xs text-amber-700 mt-1">Cet élève a un reste à payer total de {totalBalance.toLocaleString()} F sur ses inscriptions actives.</p>
                                        <div className="flex items-center gap-2 mt-2">
                                            <Button 
                                                variant="link" 
                                                className="h-auto p-0 text-amber-800 text-xs font-bold hover:no-underline underline-offset-4 decoration-2"
                                                onClick={() => setPaymentDialogOpen(true)}
                                            >
                                                Régulariser maintenant <ArrowRight size={12} className="ml-1" />
                                            </Button>
                                            <span className="text-amber-300">|</span>
                                            <ReminderActions 
                                                studentName={student.name}
                                                phone={student.phone || undefined}
                                                email={student.email || undefined}
                                                balance={totalBalance}
                                                course={activeEnrollments[0]?.language || "son cours"}
                                                variant="link"
                                                size="sm"
                                            />
                                        </div>
                                    </div>
                                </div>
                            )}

                            {/* Active Enrollments Summary */}
                            <Card className="border-slate-200 shadow-sm">
                                <CardHeader className="flex flex-row items-center justify-between pb-3 border-b border-slate-50">
                                    <CardTitle className="text-sm font-bold">Inscriptions Actives</CardTitle>
                                    <Button variant="ghost" size="sm" className="h-8 text-[11px] font-bold text-indigo-600" onClick={() => setActiveTab("enrollments")}>Tout voir</Button>
                                </CardHeader>
                                <CardContent className="p-0">
                                    {activeEnrollments.length === 0 ? (
                                        <div className="p-10 text-center text-slate-400 text-sm">Aucune inscription active.</div>
                                    ) : (
                                        <div className="divide-y divide-slate-100">
                                            {activeEnrollments.map(e => (
                                                <div key={e.id} className="p-4 flex items-center justify-between hover:bg-slate-50/50 transition-colors">
                                                    <div>
                                                        <p className="text-sm font-bold text-slate-900">{e.language} - {e.level}</p>
                                                        <p className="text-[11px] text-slate-500 font-medium">Session: {e.session?.name || 'Standard'}</p>
                                                    </div>
                                                    <div className="text-right">
                                                        <p className="text-xs font-bold text-slate-700">{e.price.toLocaleString()} F</p>
                                                        <Badge variant="outline" className={`text-[9px] h-4 px-1.5 border-0 ${e.balance === 0 ? 'bg-emerald-100 text-emerald-700' : 'bg-red-100 text-red-700'}`}>
                                                            {e.balance === 0 ? 'PAYÉ' : `RESTE: ${e.balance.toLocaleString()} F`}
                                                        </Badge>
                                                    </div>
                                                </div>
                                            ))}
                                        </div>
                                    )}
                                </CardContent>
                            </Card>
                        </div>
                    </div>
                </TabsContent>

                <TabsContent value="enrollments" className="pt-6">
                    <Card className="border-slate-200 shadow-sm overflow-hidden">
                        <CardHeader className="flex flex-row items-center justify-between border-b border-slate-50">
                            <div>
                                <CardTitle className="text-base font-bold">Gestion des Inscriptions</CardTitle>
                                <CardDescription className="text-xs">Historique complet des cours suivis par l'élève.</CardDescription>
                            </div>
                            {isEditor && (
                                <Button size="sm" className="bg-indigo-600 hover:bg-indigo-700 h-9 font-bold text-xs" onClick={() => setEnrollDialogOpen(true)}>
                                    <Plus size={16} className="mr-2" /> Inscrire à un cours
                                </Button>
                            )}
                        </CardHeader>
                        <Table>
                            <TableHeader>
                                <TableRow className="bg-slate-50/50 border-b border-slate-100 h-11">
                                    <TableHead className="font-bold text-[10px] uppercase text-slate-400 pl-6">Cours / Niveau</TableHead>
                                    <TableHead className="font-bold text-[10px] uppercase text-slate-400">Période</TableHead>
                                    <TableHead className="font-bold text-[10px] uppercase text-slate-400">Statut</TableHead>
                                    <TableHead className="font-bold text-[10px] uppercase text-slate-400 text-right">Prix</TableHead>
                                    <TableHead className="font-bold text-[10px] uppercase text-slate-400 text-right">Payé</TableHead>
                                    <TableHead className="font-bold text-[10px] uppercase text-slate-400 text-right pr-6">Solde</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {student.enrollments.map(e => (
                                    <TableRow key={e.id} className="group hover:bg-slate-50 transition-colors cursor-pointer" onClick={() => (window.location.href = `/dashboard/enrollments/${e.id}`)}>
                                        <TableCell className="pl-6 py-4">
                                            <div className="flex flex-col">
                                                <span className="text-sm font-bold text-slate-900">{e.language}</span>
                                                <span className="text-[11px] text-slate-500 font-medium">Niveau {e.level}</span>
                                            </div>
                                        </TableCell>
                                        <TableCell className="text-[11px] text-slate-600 font-medium font-mono">
                                            {new Date(e.startDate).toLocaleDateString()} → {new Date(e.endDate).toLocaleDateString()}
                                        </TableCell>
                                        <TableCell>
                                            <Badge className={`text-[10px] px-1.5 py-0 h-5 border-0 font-bold ${getEnrollmentStatusBadge(e.status)}`}>
                                                {getEnrollmentStatusLabel(e.status)}
                                            </Badge>
                                        </TableCell>
                                        <TableCell className="text-right text-xs font-bold text-slate-600">{e.price.toLocaleString()} F</TableCell>
                                        <TableCell className="text-right text-xs font-bold text-emerald-600">{e.totalPaid.toLocaleString()} F</TableCell>
                                        <TableCell className="text-right pr-6">
                                            <span className={`text-xs font-bold ${e.balance > 0 ? 'text-red-600' : 'text-slate-400'}`}>
                                                {e.balance === 0 ? 'SOLDE NUL' : `${e.balance.toLocaleString()} F`}
                                            </span>
                                        </TableCell>
                                    </TableRow>
                                ))}
                            </TableBody>
                        </Table>
                    </Card>
                </TabsContent>

                <TabsContent value="payments" className="pt-6">
                    <Card className="border-slate-200 shadow-sm overflow-hidden text-sm">
                        <CardHeader className="flex flex-row items-center justify-between border-b border-slate-50">
                            <CardTitle className="text-base font-bold">Journal des Paiements</CardTitle>
                            <Button variant="outline" size="sm" className="h-8 text-[11px] font-bold border-slate-200"><Download size={14} className="mr-2" /> Exporter PDF</Button>
                        </CardHeader>
                        <Table>
                            <TableHeader>
                                <TableRow className="bg-slate-50/50 border-b border-slate-100 h-11">
                                    <TableHead className="font-bold text-[10px] uppercase text-slate-400 pl-6">ID / Date</TableHead>
                                    <TableHead className="font-bold text-[10px] uppercase text-slate-400">Motif</TableHead>
                                    <TableHead className="font-bold text-[10px] uppercase text-slate-400">Méthode</TableHead>
                                    <TableHead className="font-bold text-[10px] uppercase text-slate-400 text-right">Montant</TableHead>
                                    <TableHead className="font-bold text-[10px] uppercase text-slate-400 text-right pr-6">Actions</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {student.payments.map(p => (
                                    <TableRow key={p.id}>
                                        <TableCell className="pl-6 py-4">
                                            <div className="flex flex-col">
                                                <span className="text-[10px] font-bold text-slate-400 uppercase">#{p.id.substring(0,8)}</span>
                                                <span className="text-xs font-medium text-slate-600">{new Date(p.date).toLocaleDateString()}</span>
                                            </div>
                                        </TableCell>
                                        <TableCell>
                                            <div className="flex flex-col">
                                                <span className="text-sm font-bold text-slate-700">{p.purpose}</span>
                                                {p.enrollment && <span className="text-[10px] text-indigo-500 font-bold uppercase">{p.enrollment.language} {p.enrollment.level}</span>}
                                            </div>
                                        </TableCell>
                                        <TableCell>
                                            <Badge variant="outline" className="text-[10px] h-5 border-slate-200 bg-slate-50 font-bold uppercase text-slate-500">
                                                {p.method.replace('_', ' ')}
                                            </Badge>
                                        </TableCell>
                                        <TableCell className="text-right text-sm font-bold text-slate-900">{p.amount.toLocaleString()} F</TableCell>
                                        <TableCell className="text-right pr-6">
                                            <Button variant="ghost" size="icon" className="h-8 w-8 text-slate-400 hover:text-indigo-600">
                                                <FileSignature size={16} />
                                            </Button>
                                        </TableCell>
                                    </TableRow>
                                ))}
                            </TableBody>
                        </Table>
                    </Card>
                </TabsContent>

                <TabsContent value="documents" className="pt-6">
                    <DocumentManager studentId={student.id} schoolId={user?.schoolId || ""} />
                </TabsContent>

                <TabsContent value="history" className="pt-6">
                    <Card className="border-slate-200 shadow-sm p-10 text-center">
                        <History className="h-10 w-10 text-slate-200 mx-auto mb-4" />
                        <h4 className="text-slate-500 font-medium">Historique d'activité bientôt disponible</h4>
                        <p className="text-xs text-slate-400 mt-1">Vous pourrez suivre ici toutes les modifications de dossier.</p>
                    </Card>
                </TabsContent>
            </Tabs>

            <style jsx global>{`
                .tab-trigger {
                    @apply px-4 py-3 text-xs font-bold text-slate-500 border-b-2 border-transparent rounded-none transition-all;
                }
                .tab-trigger[data-state="active"] {
                    @apply text-indigo-600 border-indigo-600 bg-transparent shadow-none;
                }
            `}</style>

            {isEditor && (
                <>
                    <EnrollmentDialog 
                        studentId={student.id} 
                        studentName={student.name} 
                        open={enrollDialogOpen} 
                        onOpenChange={setEnrollDialogOpen} 
                        onSuccess={fetchStudent} 
                    />
                    <PaymentDialog 
                        studentId={student.id} 
                        studentName={student.name} 
                        enrollments={student.enrollments.filter(e => e.status === 'EN_COURS' && e.balance > 0)} 
                        open={paymentDialogOpen} 
                        onOpenChange={setPaymentDialogOpen} 
                        onSuccess={fetchStudent} 
                    />
                </>
            )}
        </div>
    );
}

// Internal Helper Components
function StatCard({ title, value, icon: Icon, color, bg }: any) {
    return (
        <Card className="border-slate-200 shadow-sm overflow-hidden text-sm">
            <CardContent className="p-5 flex items-center justify-between">
                <div className="overflow-hidden">
                    <p className="text-[11px] font-bold text-slate-400 uppercase tracking-widest truncate">{title}</p>
                    <p className="text-xl font-bold text-slate-900 mt-1 truncate">{value}</p>
                </div>
                <div className={`h-11 w-11 rounded-xl ${bg} ${color} flex items-center justify-center shadow-sm shrink-0`}>
                    <Icon size={20} />
                </div>
            </CardContent>
        </Card>
    );
}

function InfoItem({ label, value, icon: Icon }: any) {
    return (
        <div className="flex items-start gap-3">
            <div className="h-8 w-8 rounded-lg bg-slate-50 flex items-center justify-center shrink-0 border border-slate-100">
                <Icon size={14} className="text-slate-400" />
            </div>
            <div className="overflow-hidden">
                <p className="text-[10px] font-bold text-slate-400 uppercase tracking-tighter">{label}</p>
                {value ? (
                    <p className="text-sm font-semibold text-slate-700 truncate">{value}</p>
                ) : (
                    <p className="text-sm font-medium text-slate-300 italic">Non renseigné</p>
                )}
            </div>
        </div>
    );
}
