"use client";

import { useState, useEffect } from "react";
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle,
    DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select";
import api from "@/lib/api";
import { toast } from "sonner";
import { Wallet, Loader2, Landmark, Coins, CreditCard } from "lucide-react";

interface Enrollment {
    id: string;
    language: string;
    level: string;
    balance: number;
}

interface PaymentDialogProps {
    studentId: string;
    studentName: string;
    enrollments: Enrollment[];
    open: boolean;
    onOpenChange: (open: boolean) => void;
    onSuccess?: () => void;
}

const PAYMENT_METHODS = [
    { id: "CASH", label: "Espèces", icon: Coins },
    { id: "TRANSFER", label: "Virement", icon: Landmark },
    { id: "ORANGE_MONEY", label: "Orange Money", icon: CreditCard },
    { id: "MTN_MOMO", label: "MTN MoMo", icon: CreditCard },
    { id: "CARD", label: "Carte Bancaire", icon: CreditCard }
];

export function PaymentDialog({
    studentId,
    studentName,
    enrollments,
    open,
    onOpenChange,
    onSuccess
}: PaymentDialogProps) {
    const [loading, setLoading] = useState(false);
    const [formData, setFormData] = useState({
        amount: 0,
        method: "CASH",
        enrollmentId: "",
        purpose: "Frais de scolarité",
    });

    const selectedEnrollment = enrollments.find(e => e.id === formData.enrollmentId);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!formData.enrollmentId || formData.amount <= 0) {
            return toast.error("Veuillez sélectionner une inscription et un montant valide.");
        }

        try {
            setLoading(true);
            await api.post("/payments", {
                ...formData,
                studentId,
                date: new Date().toISOString(),
                status: "COMPLETED",
            });
            toast.success("Paiement enregistré avec succès !");
            onOpenChange(false);
            if (onSuccess) onSuccess();
        } catch (error: any) {
            toast.error(error.response?.data?.message || "Erreur lors de l'enregistrement du paiement.");
        } finally {
            setLoading(false);
        }
    };

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="sm:max-w-[500px] border-slate-100 shadow-2xl p-0 overflow-hidden rounded-2xl">
                <div className="bg-emerald-600 p-6 text-white relative flex items-center gap-4">
                    <div className="h-12 w-12 rounded-xl bg-white/20 backdrop-blur-md flex items-center justify-center border border-white/30 shrink-0">
                        <Wallet size={24} />
                    </div>
                    <div>
                        <DialogTitle className="text-xl font-bold text-white">Encaisser un Paiement</DialogTitle>
                        <DialogDescription className="text-emerald-100/80 text-xs">Paiement pour <span className="text-white font-bold">{studentName}</span>.</DialogDescription>
                    </div>
                </div>

                <form onSubmit={handleSubmit} className="p-6 space-y-5">
                    <div className="space-y-4">
                        <div className="space-y-2">
                            <Label className="text-xs font-bold text-slate-500 uppercase tracking-wider">Inscription liée</Label>
                            <Select 
                                value={formData.enrollmentId} 
                                onValueChange={(v) => setFormData({...formData, enrollmentId: v})}
                            >
                                <SelectTrigger className="h-11 border-slate-200">
                                    <SelectValue placeholder="Choisir l'inscription" />
                                </SelectTrigger>
                                <SelectContent>
                                    {enrollments.map(e => (
                                        <SelectItem key={e.id} value={e.id}>
                                            {e.language} - {e.level} (Reste: {e.balance.toLocaleString()} F)
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </div>

                        <div className="space-y-2">
                            <Label className="text-xs font-bold text-slate-500 uppercase tracking-wider">Montant Perçu (FCFA)</Label>
                            <Input 
                                type="number" 
                                className="h-11 border-slate-200 font-bold text-xl text-emerald-600 bg-emerald-50/30" 
                                placeholder="Montant"
                                value={formData.amount}
                                onChange={(e) => setFormData({...formData, amount: Number(e.target.value)})}
                                max={selectedEnrollment?.balance}
                            />
                        </div>

                        <div className="space-y-2">
                            <Label className="text-xs font-bold text-slate-500 uppercase tracking-wider">Mode de Paiement</Label>
                            <div className="grid grid-cols-2 gap-2">
                                {PAYMENT_METHODS.map(m => (
                                    <button
                                        key={m.id}
                                        type="button"
                                        onClick={() => setFormData({...formData, method: m.id})}
                                        className={`flex items-center gap-3 p-3 rounded-xl border text-left transition-all ${
                                            formData.method === m.id 
                                            ? 'border-emerald-600 bg-emerald-50 text-emerald-700 ring-2 ring-emerald-100' 
                                            : 'border-slate-100 hover:border-slate-200 text-slate-600'
                                        }`}
                                    >
                                        <m.icon size={18} className={formData.method === m.id ? 'text-emerald-600' : 'text-slate-400'} />
                                        <span className="text-xs font-bold">{m.label}</span>
                                    </button>
                                ))}
                            </div>
                        </div>
                    </div>

                    <DialogFooter className="pt-4 border-t border-slate-50 mt-4">
                        <Button 
                            type="button" 
                            variant="ghost" 
                            className="h-11 font-bold text-slate-500" 
                            onClick={() => onOpenChange(false)}
                            disabled={loading}
                        >
                            Annuler
                        </Button>
                        <Button 
                            type="submit" 
                            className="h-11 px-8 bg-emerald-600 hover:bg-emerald-700 font-bold shadow-lg shadow-emerald-100 text-white"
                            disabled={loading}
                        >
                            {loading ? <Loader2 className="animate-spin mr-2" size={18} /> : null}
                            Confirmer l'encaissement
                        </Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}
