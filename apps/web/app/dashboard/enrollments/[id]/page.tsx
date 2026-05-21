"use client"

import { useState, useEffect, useCallback } from "react"
import { useParams, useRouter } from "next/navigation"
import { 
    ArrowLeft, 
    Calendar, 
    User, 
    BookOpen, 
    Clock, 
    CreditCard, 
    Printer, 
    Plus,
    History,
    ChevronRight,
    CheckCircle2,
    AlertCircle,
    MoreHorizontal
} from "lucide-react"
import Link from "next/link"
import api from "@/lib/api"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Progress } from "@/components/ui/progress"
import { Skeleton } from "@/components/ui/skeleton"
import { 
    Table, 
    TableBody, 
    TableCell, 
    TableHead, 
    TableHeader, 
    TableRow 
} from "@/components/ui/table"
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { RecordPaymentDialog } from "@/components/dashboard/record-payment-dialog"
import { toast } from "sonner"
import { useAuthStore } from "@/hooks/use-auth-store"

import {
    Dialog as ShDialog,
    DialogContent as ShDialogContent,
    DialogHeader as ShDialogHeader,
    DialogTitle as ShDialogTitle,
    DialogTrigger as ShDialogTrigger,
} from "@/components/ui/dialog"
import { ReceiptView } from "@/components/dashboard/receipt-view"
import { ReminderActions } from "@/components/dashboard/reminder-actions"

interface Payment {
    id: string
    amount: number
    date: string
    method: string
    purpose: string
    status: string
    notes?: string
}

interface Enrollment {
    id: string
    studentId: string
    student: { 
        name: string
        email?: string
        phone?: string
        avatarUrl?: string
    }
    sessionId?: string
    session?: { 
        name: string
        startDate: string
        endDate: string
    }
    language: string
    level: string
    status: "EN_COURS" | "TERMINE" | "SUSPENDU" | "ANNULE"
    registrationDate: string
    startDate?: string
    endDate?: string
    price: number
    totalPaid: number
    balance: number
    payments: Payment[]
}

export default function EnrollmentDetailPage() {
    const params = useParams()
    const router = useRouter()
    const id = params.id as string
    const { user } = useAuthStore()

    const [enrollment, setEnrollment] = useState<Enrollment | null>(null)
    const [loading, setLoading] = useState(true)
    const [isPaymentDialogOpen, setIsPaymentDialogOpen] = useState(false)
    const [isReceiptOpen, setIsReceiptOpen] = useState(false)
    const [selectedPayment, setSelectedPayment] = useState<Payment | null>(null)
    const [schoolInfo, setSchoolInfo] = useState<any>(null)
    const isEditor = user?.role === "SCHOOL_ADMIN" || user?.role === "SECRETARY"

    const fetchEnrollment = useCallback(async () => {
        try {
            setLoading(true)
            const response = await api.get(`/enrollments/${id}`)
            setEnrollment(response.data)

            // Fetch school info if not already fetched
            if (!schoolInfo) {
                const schoolResponse = await api.get('/schools/my-school')
                setSchoolInfo(schoolResponse.data)
            }
        } catch (error) {
            console.error("Erreur chargement inscription:", error)
            toast.error("Impossible de charger les détails de l'inscription")
        } finally {
            setLoading(false)
        }
    }, [id, schoolInfo])

    useEffect(() => {
        if (id) fetchEnrollment()
    }, [id, fetchEnrollment])

    const handlePrint = () => {
        window.print()
    }

    const openReceipt = (payment?: Payment) => {
        setSelectedPayment(payment || null)
        setIsReceiptOpen(true)
    }

    const handleStatusAction = async (
        action: "suspend" | "reactivate" | "complete" | "cancel",
    ) => {
        if (!enrollment) return

        const labels = {
            suspend: "suspendre",
            reactivate: "réactiver",
            complete: "terminer",
            cancel: "annuler",
        }

        const confirmed = window.confirm(
            `Voulez-vous ${labels[action]} cette inscription ?`,
        )

        if (!confirmed) {
            return
        }

        const body: Record<string, unknown> = {}

        if (action === "suspend") {
            const reason = window.prompt("Raison de suspension (optionnel) :", "")
            if (reason) body.reason = reason
        }

        if (action === "cancel") {
            const reason = window.prompt("Raison d'annulation (optionnel) :", "")
            if (reason) body.reason = reason
            if (enrollment.totalPaid > 0) {
                const refund = window.prompt(
                    `Montant de remboursement (0 à ${enrollment.totalPaid}) :`,
                    "0",
                )
                if (refund === null) return
                body.refundAmount = Number(refund || 0)
            }
        }

        try {
            await api.patch(`/enrollments/${enrollment.id}/${action}`, body)
            toast.success("Statut de l'inscription mis à jour.")
            fetchEnrollment()
        } catch (error: any) {
            toast.error(
                error?.response?.data?.message ||
                    "Impossible de mettre à jour cette inscription.",
            )
        }
    }

    const getStatusBadge = (status: string) => {
        switch (status) {
            case "EN_COURS":
                return <Badge className="bg-indigo-100 text-indigo-700 border-indigo-200">En cours</Badge>
            case "TERMINE":
                return <Badge className="bg-emerald-100 text-emerald-700 border-emerald-200">Terminé</Badge>
            case "SUSPENDU":
                return <Badge className="bg-amber-100 text-amber-700 border-amber-200">Suspendu</Badge>
            case "ANNULE":
                return <Badge className="bg-red-100 text-red-700 border-red-200">Annulé</Badge>
            default:
                return <Badge variant="outline">{status}</Badge>
        }
    }

    const getMethodLabel = (method: string) => {
        const methods: Record<string, string> = {
            "CASH": "Espèces",
            "ORANGE_MONEY": "Orange Money",
            "MTN_MOMO": "MTN MoMo",
            "MTN_MONEY": "MTN MoMo",
            "TRANSFER": "Virement",
            "CARD": "Carte bancaire"
        }
        return methods[method] || method
    }

    if (loading) {
        return (
            <div className="space-y-6">
                <div className="flex items-center gap-4">
                    <Skeleton className="h-10 w-10 rounded-full" />
                    <Skeleton className="h-8 w-64" />
                </div>
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                    <div className="lg:col-span-2 space-y-6">
                        <Skeleton className="h-64 w-full rounded-xl" />
                        <Skeleton className="h-96 w-full rounded-xl" />
                    </div>
                    <Skeleton className="h-full w-full rounded-xl" />
                </div>
            </div>
        )
    }

    if (!enrollment) {
        return (
            <div className="flex flex-col items-center justify-center h-[60vh] text-center">
                <AlertCircle className="h-16 w-16 text-slate-300 mb-4" />
                <h2 className="text-2xl font-bold text-slate-800">Inscription introuvable</h2>
                <p className="text-slate-500 mb-6">L'inscription que vous recherchez n'existe pas ou a été supprimée.</p>
                <Button onClick={() => router.push("/dashboard/enrollments")}>
                    Retour à la liste
                </Button>
            </div>
        )
    }

    const paidPercent = Math.min(100, Math.max(0, (enrollment.totalPaid / enrollment.price) * 100)) || 0
    const fullyPaid = paidPercent >= 100

    return (
        <div className="space-y-6">
            {/* Header */}
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
                <div className="flex items-center gap-3">
                    <Button variant="ghost" size="icon" asChild className="rounded-full">
                        <Link href="/dashboard/enrollments">
                            <ArrowLeft className="h-5 w-5" />
                        </Link>
                    </Button>
                    <div>
                        <div className="flex items-center gap-2 mb-1">
                            <h1 className="text-2xl font-bold text-slate-900">Détails de l'Inscription</h1>
                            {getStatusBadge(enrollment.status)}
                        </div>
                        <p className="text-sm text-slate-500">
                            ID: <span className="font-mono text-[11px] bg-slate-100 px-1.5 py-0.5 rounded uppercase">{enrollment.id.slice(-8)}</span> • Inscrit le {new Date(enrollment.registrationDate).toLocaleDateString()}
                        </p>
                    </div>
                </div>
                <div className="flex items-center gap-2 w-full sm:w-auto">
                    <Button variant="outline" className="flex-1 sm:flex-none" onClick={() => openReceipt()}>
                        <Printer className="mr-2 h-4 w-4" /> État Compte
                    </Button>
                    <Button 
                        onClick={() => setIsPaymentDialogOpen(true)}
                        className="bg-emerald-600 hover:bg-emerald-700 flex-1 sm:flex-none shadow-sm shadow-emerald-100"
                        disabled={fullyPaid}
                    >
                        <Plus className="mr-2 h-4 w-4" /> Enregistrer un paiement
                    </Button>
                    {isEditor && (
                        <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                                <Button variant="outline" size="icon" className="h-10 w-10">
                                    <MoreHorizontal className="h-4 w-4" />
                                </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end" className="w-56">
                                {enrollment.status === "EN_COURS" && (
                                    <>
                                        <DropdownMenuItem onClick={() => handleStatusAction("suspend")} className="text-amber-700">
                                            Suspendre
                                        </DropdownMenuItem>
                                        <DropdownMenuItem onClick={() => handleStatusAction("complete")} className="text-emerald-700">
                                            Marquer terminée
                                        </DropdownMenuItem>
                                        <DropdownMenuItem onClick={() => handleStatusAction("cancel")} className="text-red-600">
                                            Annuler
                                        </DropdownMenuItem>
                                    </>
                                )}
                                {enrollment.status === "SUSPENDU" && (
                                    <>
                                        <DropdownMenuItem onClick={() => handleStatusAction("reactivate")} className="text-indigo-700">
                                            Réactiver
                                        </DropdownMenuItem>
                                        <DropdownMenuItem onClick={() => handleStatusAction("complete")} className="text-emerald-700">
                                            Marquer terminée
                                        </DropdownMenuItem>
                                        <DropdownMenuItem onClick={() => handleStatusAction("cancel")} className="text-red-600">
                                            Annuler
                                        </DropdownMenuItem>
                                    </>
                                )}
                            </DropdownMenuContent>
                        </DropdownMenu>
                    )}
                </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                {/* Left Column: Info & History */}
                <div className="lg:col-span-2 space-y-6">
                    {/* Main Info Card */}
                    <Card className="border-slate-200 shadow-sm overflow-hidden">
                        <CardHeader className="bg-slate-50/50 border-b border-slate-100">
                            <div className="flex justify-between items-center">
                                <CardTitle className="text-lg flex items-center gap-2">
                                    <BookOpen className="h-5 w-5 text-indigo-600" />
                                    Informations sur le Cours
                                </CardTitle>
                                <Badge variant="outline" className="bg-white">{enrollment.language} • {enrollment.level}</Badge>
                            </div>
                        </CardHeader>
                        <CardContent className="p-6">
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                                <div className="space-y-4">
                                    <div className="flex items-start gap-3">
                                        <div className="h-8 w-8 rounded-lg bg-indigo-50 flex items-center justify-center mt-1">
                                            <User className="h-4 w-4 text-indigo-600" />
                                        </div>
                                        <div>
                                            <p className="text-[10px] uppercase font-bold text-slate-400 tracking-wider">Étudiant</p>
                                            <Link href={`/dashboard/students/${enrollment.studentId}`} className="font-bold text-slate-900 hover:text-indigo-600 flex items-center gap-1">
                                                {enrollment.student.name}
                                                <ChevronRight className="h-3 w-3" />
                                            </Link>
                                            <p className="text-xs text-slate-500">{enrollment.student.email || "Pas d'email"}</p>
                                        </div>
                                    </div>
                                    
                                    <div className="flex items-start gap-3">
                                        <div className="h-8 w-8 rounded-lg bg-amber-50 flex items-center justify-center mt-1">
                                            <Clock className="h-4 w-4 text-amber-600" />
                                        </div>
                                        <div>
                                            <p className="text-[10px] uppercase font-bold text-slate-400 tracking-wider">Session Académique</p>
                                            {enrollment.session ? (
                                                <>
                                                    <p className="font-bold text-slate-900">{enrollment.session.name}</p>
                                                    <p className="text-xs text-slate-500">
                                                        {new Date(enrollment.session.startDate).toLocaleDateString()} - {new Date(enrollment.session.endDate).toLocaleDateString()}
                                                    </p>
                                                </>
                                            ) : (
                                                <p className="font-medium text-slate-400">Aucune session assignée</p>
                                            )}
                                        </div>
                                    </div>
                                </div>

                                <div className="space-y-4">
                                    <div className="flex items-start gap-3">
                                        <div className="h-8 w-8 rounded-lg bg-indigo-50 flex items-center justify-center mt-1">
                                            <Calendar className="h-4 w-4 text-indigo-600" />
                                        </div>
                                        <div>
                                            <p className="text-[10px] uppercase font-bold text-slate-400 tracking-wider">Dates de formation</p>
                                            {enrollment.startDate ? (
                                                <p className="font-bold text-slate-900">
                                                    Du {new Date(enrollment.startDate).toLocaleDateString()} au {enrollment.endDate ? new Date(enrollment.endDate).toLocaleDateString() : '...'}
                                                </p>
                                            ) : (
                                                <p className="font-medium text-slate-400">Dates non définies</p>
                                            )}
                                        </div>
                                    </div>

                                    <div className="flex items-start gap-3">
                                        <div className="h-8 w-8 rounded-lg bg-emerald-50 flex items-center justify-center mt-1">
                                            <CreditCard className="h-4 w-4 text-emerald-600" />
                                        </div>
                                        <div>
                                            <p className="text-[10px] uppercase font-bold text-slate-400 tracking-wider">Plan de formation</p>
                                            <p className="font-bold text-slate-900">{enrollment.language} {enrollment.level}</p>
                                            <p className="text-xs text-slate-500">Tarif standard: {enrollment.price.toLocaleString()} F</p>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        </CardContent>
                    </Card>

                    {/* Payment History Table */}
                    <Card className="border-slate-200 shadow-sm overflow-hidden">
                        <CardHeader className="flex flex-row items-center justify-between">
                            <div className="space-y-1">
                                <CardTitle className="text-lg flex items-center gap-2">
                                    <History className="h-5 w-5 text-slate-400" />
                                    Historique des Paiements
                                </CardTitle>
                                <CardDescription>Liste chronologique des versements effectués.</CardDescription>
                            </div>
                            <Badge variant="outline" className="bg-slate-50">{enrollment.payments.length} versement(s)</Badge>
                        </CardHeader>
                        <CardContent className="p-0">
                            <Table>
                                <TableHeader className="bg-slate-50/50">
                                    <TableRow>
                                        <TableHead className="w-[120px]">Date</TableHead>
                                        <TableHead>Motif</TableHead>
                                        <TableHead>Méthode</TableHead>
                                        <TableHead className="text-right">Montant</TableHead>
                                        <TableHead className="text-right"></TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {enrollment.payments.length === 0 ? (
                                        <TableRow>
                                            <TableCell colSpan={5} className="h-24 text-center text-slate-500">
                                                Aucun paiement enregistré pour le moment.
                                            </TableCell>
                                        </TableRow>
                                    ) : (
                                        enrollment.payments.map((payment) => (
                                            <TableRow key={payment.id} className="hover:bg-slate-50/50 transition-colors">
                                                <TableCell className="font-medium text-slate-600">
                                                    {new Date(payment.date).toLocaleDateString()}
                                                </TableCell>
                                                <TableCell>
                                                    <div>
                                                        <p className="font-bold text-slate-800">{payment.purpose}</p>
                                                        {payment.notes && <p className="text-[10px] text-slate-400 truncate max-w-[200px]">{payment.notes}</p>}
                                                    </div>
                                                </TableCell>
                                                <TableCell>
                                                    <Badge variant="outline" className="bg-white text-slate-600 text-[10px] font-medium border-slate-200">
                                                        {getMethodLabel(payment.method)}
                                                    </Badge>
                                                </TableCell>
                                                <TableCell className="text-right font-bold text-slate-900">
                                                    {payment.amount.toLocaleString()} F
                                                </TableCell>
                                                <TableCell className="text-right">
                                                    <DropdownMenu>
                                                        <DropdownMenuTrigger asChild>
                                                            <Button variant="ghost" size="icon" className="h-8 w-8">
                                                                <MoreHorizontal className="h-4 w-4 text-slate-400" />
                                                            </Button>
                                                        </DropdownMenuTrigger>
                                                        <DropdownMenuContent align="end">
                                                            <DropdownMenuItem className="flex items-center gap-2" onClick={() => openReceipt(payment)}>
                                                                <Printer className="h-4 w-4" /> Imprimer reçu
                                                            </DropdownMenuItem>
                                                        </DropdownMenuContent>
                                                    </DropdownMenu>
                                                </TableCell>
                                            </TableRow>
                                        ))
                                    )}
                                </TableBody>
                            </Table>
                        </CardContent>
                    </Card>
                </div>

                {/* Right Column: Financial Summary */}
                <div className="space-y-6">
                    <Card className="border-slate-200 shadow-lg border-t-4 border-t-indigo-600 overflow-hidden">
                        <CardHeader className="pb-4">
                            <CardTitle className="text-xl font-black text-slate-900 uppercase tracking-tight">Récapitulatif Financier</CardTitle>
                        </CardHeader>
                        <CardContent className="space-y-6">
                            <div className="space-y-2">
                                <div className="flex justify-between items-end">
                                    <p className="text-xs font-bold text-slate-400 uppercase tracking-wider">Progression du règlement</p>
                                    <span className={`text-sm font-black ${fullyPaid ? 'text-emerald-600' : 'text-indigo-600'}`}>
                                        {Math.round(paidPercent)}%
                                    </span>
                                </div>
                                <div className="relative">
                                    <Progress value={paidPercent} className={`h-3 ${fullyPaid ? 'bg-emerald-100' : 'bg-slate-100'}`} />
                                </div>
                            </div>

                            <div className="grid grid-cols-1 gap-4">
                                <div className="p-4 bg-slate-50 rounded-xl border border-slate-100">
                                    <p className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-1">Montant Total</p>
                                    <p className="text-2xl font-black text-slate-900">{enrollment.price.toLocaleString()} F</p>
                                </div>
                                
                                <div className="p-4 bg-emerald-50 rounded-xl border border-emerald-100">
                                    <div className="flex justify-between items-start">
                                        <div>
                                            <p className="text-xs font-bold text-emerald-600/70 uppercase tracking-wider mb-1">Total Versé</p>
                                            <p className="text-2xl font-black text-emerald-700">{enrollment.totalPaid.toLocaleString()} F</p>
                                        </div>
                                        <CheckCircle2 className={`h-5 w-5 ${fullyPaid ? 'text-emerald-600' : 'text-emerald-300'}`} />
                                    </div>
                                </div>

                                <div className={`p-4 rounded-xl border ${fullyPaid ? 'bg-slate-50 border-slate-100 opacity-50' : 'bg-red-50 border-red-100'}`}>
                                    <p className={`text-xs font-bold ${fullyPaid ? 'text-slate-400' : 'text-red-500'} uppercase tracking-wider mb-1`}>Reste à percevoir</p>
                                    <p className={`text-2xl font-black ${fullyPaid ? 'text-slate-400' : 'text-red-600'}`}>{enrollment.balance.toLocaleString()} F</p>
                                </div>
                            </div>

                            {fullyPaid ? (
                                <div className="p-3 bg-emerald-100 text-emerald-800 rounded-lg flex items-center gap-3 text-sm font-bold border border-emerald-200">
                                    <CheckCircle2 className="h-5 w-5 shrink-0" />
                                    Cette inscription est entièrement réglée.
                                </div>
                            ) : (
                                <div className="p-3 bg-amber-50 text-amber-800 rounded-lg flex flex-col gap-3 border border-amber-100">
                                    <div className="flex items-center gap-3 text-xs font-medium">
                                        <AlertCircle className="h-5 w-5 shrink-0 text-amber-400" />
                                        Un solde de {enrollment.balance.toLocaleString()} F reste à recouvrer auprès de l'élève.
                                    </div>
                                    <ReminderActions 
                                        studentName={enrollment.student.name}
                                        phone={enrollment.student.phone || undefined}
                                        email={enrollment.student.email || undefined}
                                        balance={enrollment.balance}
                                        course={`${enrollment.language} ${enrollment.level}`}
                                        variant="outline"
                                        size="sm"
                                        className="w-full bg-white border-amber-200 text-amber-800 hover:bg-amber-100"
                                    />
                                </div>
                            )}
                        </CardContent>
                    </Card>

                    {/* Quick Student Glance */}
                    <Card className="border-slate-200 shadow-sm overflow-hidden">
                        <CardHeader className="pb-3">
                            <CardTitle className="text-sm font-bold text-slate-500 uppercase tracking-wider">Aperçu de l'Élève</CardTitle>
                        </CardHeader>
                        <CardContent className="p-6 pt-0">
                            <div className="flex items-center gap-4 mb-4">
                                <div className="h-12 w-12 rounded-full bg-slate-100 border border-slate-200 flex items-center justify-center font-bold text-slate-400">
                                    {enrollment.student.name.substring(0, 2).toUpperCase()}
                                </div>
                                <div>
                                    <p className="font-bold text-slate-900 leading-tight">{enrollment.student.name}</p>
                                    <p className="text-xs text-slate-500">{enrollment.student.phone || "Non renseigné"}</p>
                                </div>
                            </div>
                            <Button variant="outline" className="w-full text-indigo-600 hover:text-indigo-700 hover:bg-indigo-50 border-indigo-200" asChild>
                                <Link href={`/dashboard/students/${enrollment.studentId}`}>
                                    Voir le profil complet
                                </Link>
                            </Button>
                        </CardContent>
                    </Card>
                </div>
            </div>

            <RecordPaymentDialog 
                open={isPaymentDialogOpen}
                onOpenChange={setIsPaymentDialogOpen}
                enrollmentId={enrollment.id}
                studentId={enrollment.studentId}
                studentName={enrollment.student.name}
                courseInfo={`${enrollment.language} ${enrollment.level}`}
                remainingBalance={enrollment.balance}
                onSuccess={fetchEnrollment}
            />

            {/* Receipt Modal */}
            <ShDialog open={isReceiptOpen} onOpenChange={setIsReceiptOpen}>
                <ShDialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto">
                    <ShDialogHeader className="print:hidden">
                        <div className="flex justify-between items-center pr-8">
                            <ShDialogTitle>Aperçu du Reçu</ShDialogTitle>
                            <Button onClick={handlePrint} className="bg-slate-900 hover:bg-slate-800">
                                <Printer className="mr-2 h-4 w-4" /> Imprimer maintenant
                            </Button>
                        </div>
                    </ShDialogHeader>
                    <div>
                        <ReceiptView 
                            enrollment={enrollment} 
                            payment={selectedPayment} 
                            schoolInfo={schoolInfo || { name: "Mon École de Langues" }} 
                        />
                    </div>
                </ShDialogContent>
            </ShDialog>
        </div>
    )
}
