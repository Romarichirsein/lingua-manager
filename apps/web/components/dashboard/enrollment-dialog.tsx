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
import { GraduationCap, Loader2, Sparkles } from "lucide-react";

interface Session {
    id: string;
    name: string;
}

interface EnrollmentDialogProps {
    studentId: string;
    studentName: string;
    open: boolean;
    onOpenChange: (open: boolean) => void;
    onSuccess?: () => void;
}

const LANGUAGES = ["Anglais", "Français", "Espagnol", "Allemand", "Italien", "Arabe", "Chinois", "Japonais"];
const LEVELS = ["A1", "A2", "B1", "B2", "C1", "C2"];

export function EnrollmentDialog({
    studentId,
    studentName,
    open,
    onOpenChange,
    onSuccess
}: EnrollmentDialogProps) {
    const [loading, setLoading] = useState(false);
    const [sessions, setSessions] = useState<Session[]>([]);
    const [formData, setFormData] = useState({
        sessionId: "",
        language: "",
        level: "",
        price: 0,
    });

    useEffect(() => {
        if (open) {
            fetchSessions();
        }
    }, [open]);

    const fetchSessions = async () => {
        try {
            const response = await api.get("/sessions");
            setSessions(response.data);
        } catch (error) {
            console.error(error);
        }
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!formData.sessionId || !formData.language || !formData.level) {
            return toast.error("Veuillez remplir tous les champs obligatoires.");
        }

        try {
            setLoading(true);
            await api.post("/enrollments", {
                ...formData,
                studentId,
                startDate: new Date().toISOString(),
                endDate: new Date(new Date().setMonth(new Date().getMonth() + 3)).toISOString(), // Default 3 months
            });
            toast.success("Inscription réussie !");
            onOpenChange(false);
            if (onSuccess) onSuccess();
        } catch (error: any) {
            toast.error(error.response?.data?.message || "Erreur lors de l'inscription.");
        } finally {
            setLoading(false);
        }
    };

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="sm:max-w-[500px] border-slate-100 shadow-2xl p-0 overflow-hidden rounded-2xl">
                <div className="bg-indigo-600 p-6 text-white relative flex items-center gap-4">
                    <div className="h-12 w-12 rounded-xl bg-white/20 backdrop-blur-md flex items-center justify-center border border-white/30 shrink-0">
                        <GraduationCap size={24} />
                    </div>
                    <div>
                        <DialogTitle className="text-xl font-bold text-white">Nouvelle Inscription</DialogTitle>
                        <DialogDescription className="text-indigo-100/80 text-xs">Inscrire <span className="text-white font-bold">{studentName}</span> à une nouvelle session.</DialogDescription>
                    </div>
                    <Sparkles className="absolute top-6 right-6 opacity-20" size={40} />
                </div>

                <form onSubmit={handleSubmit} className="p-6 space-y-5">
                    <div className="space-y-4">
                        <div className="space-y-2">
                            <Label className="text-xs font-bold text-slate-500 uppercase tracking-wider">Session Académique</Label>
                            <Select 
                                value={formData.sessionId} 
                                onValueChange={(v) => setFormData({...formData, sessionId: v})}
                            >
                                <SelectTrigger className="h-11 border-slate-200">
                                    <SelectValue placeholder="Sélectionner une session" />
                                </SelectTrigger>
                                <SelectContent>
                                    {sessions.map(s => (
                                        <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </div>

                        <div className="grid grid-cols-2 gap-4">
                            <div className="space-y-2">
                                <Label className="text-xs font-bold text-slate-500 uppercase tracking-wider">Langue</Label>
                                <Select 
                                    value={formData.language} 
                                    onValueChange={(v) => setFormData({...formData, language: v})}
                                >
                                    <SelectTrigger className="h-11 border-slate-200">
                                        <SelectValue placeholder="Choisir" />
                                    </SelectTrigger>
                                    <SelectContent>
                                        {LANGUAGES.map(l => (
                                            <SelectItem key={l} value={l}>{l}</SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                            </div>
                            <div className="space-y-2">
                                <Label className="text-xs font-bold text-slate-500 uppercase tracking-wider">Niveau</Label>
                                <Select 
                                    value={formData.level} 
                                    onValueChange={(v) => setFormData({...formData, level: v})}
                                >
                                    <SelectTrigger className="h-11 border-slate-200">
                                        <SelectValue placeholder="Niveau" />
                                    </SelectTrigger>
                                    <SelectContent>
                                        {LEVELS.map(lv => (
                                            <SelectItem key={lv} value={lv}>{lv}</SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                            </div>
                        </div>

                        <div className="space-y-2">
                            <Label className="text-xs font-bold text-slate-500 uppercase tracking-wider">Frais de Scolarité (FCFA)</Label>
                            <Input 
                                type="number" 
                                className="h-11 border-slate-200 font-bold text-lg" 
                                placeholder="80000"
                                value={formData.price}
                                onChange={(e) => setFormData({...formData, price: Number(e.target.value)})}
                            />
                            <p className="text-[10px] text-slate-400 italic">Ces frais seront ajoutés au solde de l'étudiant.</p>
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
                            className="h-11 px-8 bg-indigo-600 hover:bg-indigo-700 font-bold shadow-lg shadow-indigo-100"
                            disabled={loading}
                        >
                            {loading ? <Loader2 className="animate-spin mr-2" size={18} /> : null}
                            Confirmer l'inscription
                        </Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}
