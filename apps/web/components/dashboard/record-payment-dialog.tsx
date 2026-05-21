"use client"

import { useState } from "react"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import * as z from "zod"
import { toast } from "sonner"
import { 
    Dialog, 
    DialogContent, 
    DialogHeader, 
    DialogTitle, 
    DialogDescription,
    DialogFooter
} from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import {
    Form,
    FormControl,
    FormField,
    FormItem,
    FormLabel,
    FormMessage,
} from "@/components/ui/form"
import { Input } from "@/components/ui/input"
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"
import api from "@/lib/api"
import { Wallet, Loader2 } from "lucide-react"

const formSchema = z.object({
    amount: z.coerce.number().min(1, "Le montant doit être supérieur à 0"),
    method: z.enum(["CASH", "ORANGE_MONEY", "MTN_MOMO", "TRANSFER", "CARD"]),
    purpose: z.string().min(3, "Veuillez préciser le motif"),
    notes: z.string().optional(),
    date: z.string().optional(),
})

interface RecordPaymentDialogProps {
    open: boolean
    onOpenChange: (open: boolean) => void
    enrollmentId: string
    studentId: string
    studentName: string
    courseInfo: string
    remainingBalance: number
    onSuccess: () => void
}

export function RecordPaymentDialog({
    open,
    onOpenChange,
    enrollmentId,
    studentId,
    studentName,
    courseInfo,
    remainingBalance,
    onSuccess
}: RecordPaymentDialogProps) {
    const [loading, setLoading] = useState(false)

    const form = useForm<z.infer<typeof formSchema>>({
        resolver: zodResolver(formSchema as any),
        defaultValues: {
            amount: 0,
            method: "CASH",
            purpose: "Paiement de scolarité",
            date: new Date().toISOString().split('T')[0],
            notes: "",
        },
    });
    const onSubmit = async (values: z.infer<typeof formSchema>) => {
        try {
            setLoading(true)
            await api.post("/payments", {
                ...values,
                enrollmentId,
                studentId,
                status: "COMPLETED"
            })
            
            toast.success("Paiement enregistré avec succès")
            onSuccess()
            onOpenChange(false)
            form.reset()
        } catch (error: any) {
            console.error("Erreur paiement:", error)
            toast.error(error.response?.data?.message || "Erreur lors de l'enregistrement du paiement")
        } finally {
            setLoading(false)
        }
    }

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="sm:max-w-[450px]">
                <DialogHeader>
                    <div className="h-12 w-12 bg-emerald-50 rounded-full flex items-center justify-center mb-4 border border-emerald-100">
                        <Wallet className="h-6 w-6 text-emerald-600" />
                    </div>
                    <DialogTitle className="text-xl font-bold text-slate-900">Enregistrer un paiement</DialogTitle>
                    <DialogDescription className="text-slate-500">
                        Enregistrez un nouveau versement pour <strong>{studentName}</strong> ({courseInfo}).
                    </DialogDescription>
                </DialogHeader>

                <div className="bg-slate-50 p-4 rounded-xl border border-slate-100 flex justify-between items-center mb-4">
                    <div>
                        <p className="text-[10px] uppercase font-bold text-slate-400 tracking-wider">Reste à payer</p>
                        <p className="text-lg font-bold text-slate-900">{remainingBalance.toLocaleString()} F</p>
                    </div>
                    <div className="text-right">
                        <p className="text-[10px] uppercase font-bold text-slate-400 tracking-wider">Statut</p>
                        <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${remainingBalance <= 0 ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-700'}`}>
                            {remainingBalance <= 0 ? 'SOLDÉ' : 'PARTIEL'}
                        </span>
                    </div>
                </div>

                <Form {...form}>
                    <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
                        <div className="grid grid-cols-1 gap-4">
                            <FormField
                                control={form.control}
                                name="amount"
                                render={({ field }: { field: any }) => (
                                    <FormItem>
                                        <FormLabel className="text-xs font-bold uppercase text-slate-500">Montant versé (F)</FormLabel>
                                        <FormControl>
                                            <Input 
                                                type="number" 
                                                placeholder="0" 
                                                className="h-11 font-bold text-lg"
                                                {...field} 
                                            />
                                        </FormControl>
                                        <FormMessage className="text-[10px]" />
                                    </FormItem>
                                )}
                            />

                            <div className="grid grid-cols-2 gap-4">
                                <FormField
                                    control={form.control}
                                    name="method"
                                    render={({ field }: { field: any }) => (
                                        <FormItem>
                                            <FormLabel className="text-xs font-bold uppercase text-slate-500">Moyen de paiement</FormLabel>
                                            <Select onValueChange={field.onChange} defaultValue={field.value}>
                                                <FormControl>
                                                    <SelectTrigger className="h-11">
                                                        <SelectValue placeholder="Sélectionner" />
                                                    </SelectTrigger>
                                                </FormControl>
                                                <SelectContent>
                                                    <SelectItem value="CASH">Espèces</SelectItem>
                                                    <SelectItem value="ORANGE_MONEY">Orange Money</SelectItem>
                                                    <SelectItem value="MTN_MOMO">MTN MoMo</SelectItem>
                                                    <SelectItem value="TRANSFER">Virement</SelectItem>
                                                    <SelectItem value="CARD">Carte bancaire</SelectItem>
                                                </SelectContent>
                                            </Select>
                                            <FormMessage className="text-[10px]" />
                                        </FormItem>
                                    )}
                                />

                                <FormField
                                    control={form.control}
                                    name="date"
                                    render={({ field }: { field: any }) => (
                                        <FormItem>
                                            <FormLabel className="text-xs font-bold uppercase text-slate-500">Date du paiement</FormLabel>
                                            <FormControl>
                                                <Input type="date" className="h-11" {...field} />
                                            </FormControl>
                                            <FormMessage className="text-[10px]" />
                                        </FormItem>
                                    )}
                                />
                            </div>

                            <FormField
                                control={form.control}
                                name="purpose"
                                render={({ field }: { field: any }) => (
                                    <FormItem>
                                        <FormLabel className="text-xs font-bold uppercase text-slate-500">Motif du paiement</FormLabel>
                                        <FormControl>
                                            <Input placeholder="Ex: Tranche 2" className="h-11" {...field} />
                                        </FormControl>
                                        <FormMessage className="text-[10px]" />
                                    </FormItem>
                                )}
                            />

                            <FormField
                                control={form.control}
                                name="notes"
                                render={({ field }: { field: any }) => (
                                    <FormItem>
                                        <FormLabel className="text-xs font-bold uppercase text-slate-500">Notes additionnelles (Optionnel)</FormLabel>
                                        <FormControl>
                                            <Textarea 
                                                placeholder="Référence transaction, numéro chèque..." 
                                                className="resize-none"
                                                {...field} 
                                            />
                                        </FormControl>
                                        <FormMessage className="text-[10px]" />
                                    </FormItem>
                                )}
                            />
                        </div>

                        <DialogFooter className="pt-4 border-t border-slate-100 flex-col sm:flex-row gap-2">
                            <Button 
                                type="button" 
                                variant="outline" 
                                onClick={() => onOpenChange(false)}
                                disabled={loading}
                                className="w-full sm:w-auto"
                            >
                                Annuler
                            </Button>
                            <Button 
                                type="submit" 
                                className="bg-emerald-600 hover:bg-emerald-700 w-full sm:w-auto"
                                disabled={loading}
                            >
                                {loading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                                Valider le paiement
                            </Button>
                        </DialogFooter>
                    </form>
                </Form>
            </DialogContent>
        </Dialog>
    )
}
